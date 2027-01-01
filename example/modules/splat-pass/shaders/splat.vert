#version 310 es
precision highp float;

// Instanced draw: count=4, instanceCount=splatCount
//   gl_VertexID  ∈ [0, 4) → quad corner
//   gl_InstanceID ∈ [0, N) → splat index into decodedSplats[]

struct Splat {
    vec4 position;
    vec4 scale;
    vec4 rotation;
    vec4 color;
};

layout(std430, binding = 0) readonly buffer DecodedSplats {
    Splat splats[];
};

// CPU bucket-sort emits one uint per splat, back-to-front order.
// gl_InstanceID indexes into this array; the value is the splat id
// to read from DecodedSplats.
layout(std430, binding = 1) readonly buffer SortedIndices {
    uint sortedIndex[];
};

// Expression deform basis (SPD1). Per-splat CSR:
//   basisRows[splatId .. splatId+1] ranges into basisEntries;
//   each entry = uvec2 { x = channel | dx<<16, y = dy | dz<<16 }
//   with deltas in metres / 4e-6 (i16). expr[] is channelCount floats.
layout(std430, binding = 2) readonly buffer Expressions {
    float expr[];
};
layout(std430, binding = 3) readonly buffer BasisRows {
    uint basisRows[];
};
layout(std430, binding = 4) readonly buffer BasisEntries {
    uvec2 basisEntries[];
};

uniform mat4 u_view;
uniform mat4 u_proj;
uniform uint u_hasBasis;
// Fed personas move in steps; u_blend carries each splat from the previous
// step to the newest, so they move on every headset frame. 1 = newest.
uniform float u_blend;

layout(std430, binding = 5) readonly buffer PreviousSplats {
    Splat previous[];
};

vec3 deformDelta(uint splatId) {
    vec3 d = vec3(0.0);
    uint lo = basisRows[splatId];
    uint hi = basisRows[splatId + 1u];
    for (uint j = lo; j < hi; ++j) {
        uvec2 e = basisEntries[j];
        float k = expr[int(e.x & 0xffffu)];
        d += k * vec3(float(int(e.x) >> 16),
                      float(int(e.y << 16) >> 16),
                      float(int(e.y) >> 16));
    }
    return d * 4e-6;
}

flat out vec4 v_color;
out vec2 v_uv;

uniform uint u_decodeSrgb;

// Quad half-width in standard deviations.
const float EXTENT = 2.6;

// sRGB EOTF (IEC 61966-2-1). Here, once per corner, not once per pixel.
vec3 decodeSrgb(vec3 c) {
    vec3 lower = c / 12.92;
    vec3 higher = pow((c + 0.055) / 1.055, vec3(2.4));
    return mix(higher, lower, vec3(lessThanEqual(c, vec3(0.04045))));
}

mat3 quatToMat3(vec4 q) {
    float xx = q.x * q.x, yy = q.y * q.y, zz = q.z * q.z;
    float xy = q.x * q.y, xz = q.x * q.z, yz = q.y * q.z;
    float wx = q.w * q.x, wy = q.w * q.y, wz = q.w * q.z;
    return mat3(
        1.0 - 2.0 * (yy + zz), 2.0 * (xy + wz),       2.0 * (xz - wy),
        2.0 * (xy - wz),       1.0 - 2.0 * (xx + zz), 2.0 * (yz + wx),
        2.0 * (xz + wy),       2.0 * (yz - wx),       1.0 - 2.0 * (xx + yy)
    );
}

mat3 projectionJacobian(vec3 viewPos, mat4 proj) {
    float fx = proj[0][0];
    float fy = proj[1][1];
    float z = viewPos.z;
    // Off-axis slope, held to just past the frustum edge so a splat that
    // leaves the view cannot stretch without bound.
    float limX = 1.3 * (1.0 + abs(proj[2][0])) / fx;
    float limY = 1.3 * (1.0 + abs(proj[2][1])) / fy;
    float tx = clamp(viewPos.x / z, -limX, limX);
    float ty = clamp(viewPos.y / z, -limY, limY);
    // GLSL fills a mat3 by column. The off-axis terms are the third column:
    // written as rows they fall out of the 2x2 footprint, and splats away
    // from the view centre come out too small to cover their neighbours.
    return mat3(
        fx / z,       0.0,          0.0,
        0.0,          fy / z,       0.0,
        -fx * tx / z, -fy * ty / z, 0.0
    );
}

void main() {
    uint quadVert = uint(gl_VertexID);
    uint sid = uint(gl_InstanceID);
    // sortedIndex maps from draw-order index (back-to-front) to splat id.
    uint splatId = sortedIndex[sid];
    Splat s = splats[splatId];

    v_color = u_decodeSrgb != 0u ? vec4(decodeSrgb(clamp(s.color.rgb, 0.0, 1.0)), s.color.a) : s.color;

    vec3 worldPos = u_hasBasis != 0u
        ? s.position.xyz + deformDelta(splatId)
        : s.position.xyz;
    if (u_blend < 1.0) {
        worldPos = mix(previous[splatId].position.xyz, worldPos, u_blend);
    }
    vec4 viewPos4 = u_view * vec4(worldPos, 1.0);
    vec3 viewPos  = viewPos4.xyz;

    // Cull behind-camera splats (OpenGL convention: in-view z < 0).
    if (viewPos.z >= 0.0) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        v_uv = vec2(0.0);
        return;
    }

    mat3 R = quatToMat3(normalize(s.rotation));
    vec3 sxyz = exp(s.scale.xyz);
    mat3 S = mat3(
        sxyz.x, 0.0,    0.0,
        0.0,    sxyz.y, 0.0,
        0.0,    0.0,    sxyz.z
    );
    mat3 M = R * S;
    mat3 cov3D = M * transpose(M);

    mat3 J = projectionJacobian(viewPos, u_proj);
    mat3 W = mat3(u_view);
    mat3 T = J * W;
    mat3 cov2D3 = T * cov3D * transpose(T);
    mat2 cov2D = mat2(cov2D3[0].xy, cov2D3[1].xy);
    cov2D[0][0] += 0.00000025;
    cov2D[1][1] += 0.00000025;

    float det = cov2D[0][0] * cov2D[1][1] - cov2D[0][1] * cov2D[1][0];
    if (det <= 0.0) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        v_uv = vec2(0.0);
        return;
    }
    // The splat's ellipse in NDC: a quad along its own axes, EXTENT standard
    // deviations each way. No floor belongs under this root: these are NDC
    // units, where even 1e-6 makes every splat a tenth of the view wide.
    float mid = 0.5 * (cov2D[0][0] + cov2D[1][1]);
    float halfDiff = 0.5 * (cov2D[0][0] - cov2D[1][1]);
    float spread = length(vec2(halfDiff, cov2D[0][1]));
    float major = mid + spread;
    float minor = det / major;
    vec2 axis = halfDiff >= 0.0 ? vec2(halfDiff + spread, cov2D[0][1])
                                : vec2(cov2D[0][1], spread - halfDiff);
    axis = spread > 0.0 ? normalize(axis) : vec2(1.0, 0.0);
    float radius = EXTENT * sqrt(major);

    // SAFETY CAP: discard pathologically oversized splats so a broken
    // quat/scale decode can't pin the GPU through full-screen overdraw.
    // Real splats from a well-encoded SPZ are ~0.001..0.05 NDC; the
    // synthetic grid uses radii up to ~0.5 NDC. Keep the cap loose
    // until the decoder matches the on-disk encoding precisely.
    if (radius > 0.5) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        v_uv = vec2(0.0);
        return;
    }

    vec4 clipCenter = u_proj * viewPos4;
    vec2 corner = vec2(((quadVert & 1u) != 0u) ? 1.0 : -1.0,
                       ((quadVert & 2u) != 0u) ? 1.0 : -1.0);
    vec2 ndcOffset = corner.x * radius * axis
                   + corner.y * EXTENT * sqrt(minor) * vec2(-axis.y, axis.x);

    // Multiply offset by w so the post-perspective-divide size is right.
    gl_Position = vec4(clipCenter.xy + ndcOffset * clipCenter.w,
                       clipCenter.zw);
    v_uv = corner * EXTENT;
}
