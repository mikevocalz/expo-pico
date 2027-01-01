// ShaderSources.h — GLSL embedded as C++ raw string literals.
//
// Mirrors the four files in shaders/ verbatim. A later codegen step
// (CMake-driven xxd / file-embed) can replace this with auto-generated
// content; for now editing both the .glsl file and this header in sync
// is acceptable since the surface is small and reviewable.
//
// Compile-time workgroup-size overrides are applied by VROSplatRenderPass
// via simple string replace before compileShader() runs.
//
// Source of truth: shaders/splat.vert, shaders/splat.frag,
//                  shaders/splat_sort.comp, shaders/splat_decode.comp.

#pragma once

namespace viroexternal {
namespace splat {

inline constexpr const char *SPLAT_VERT_GLSL = R"GLSL(#version 310 es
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
)GLSL";

inline constexpr const char *SPLAT_FRAG_GLSL = R"GLSL(#version 310 es
precision mediump float;

flat in vec4 v_color;
in vec2 v_uv;  // offset from the splat's centre, in standard deviations

layout(location = 0) out vec4 fragColor;

void main() {
    float alpha = v_color.a * exp(-0.5 * dot(v_uv, v_uv));
    // One 8-bit step: below it a pixel cannot change.
    if (alpha < 0.0039) {
        discard;
    }
    // Premultiplied, to match blendFunc(ONE, ONE_MINUS_SRC_ALPHA).
    fragColor = vec4(v_color.rgb * alpha, alpha);
}
)GLSL";

inline constexpr const char *SPLAT_SORT_COMP_GLSL = R"GLSL(#version 310 es
precision highp float;

#ifndef SPLAT_SORT_LOCAL_SIZE
#define SPLAT_SORT_LOCAL_SIZE 64
#endif

layout(local_size_x = SPLAT_SORT_LOCAL_SIZE) in;

layout(std430, binding = 0) readonly buffer DepthKeys {
    uint depthKey[];
};

layout(std430, binding = 1) buffer SortedIndices {
    uint sortedIndex[];
};

uniform uint u_count;
uniform uint u_stageK;
uniform uint u_stageJ;

void main() {
    uint i = gl_GlobalInvocationID.x;
    if (i >= u_count) return;

    uint ixj = i ^ u_stageJ;
    if (ixj <= i) return;

    uint ai = sortedIndex[i];
    uint aj = sortedIndex[ixj];
    uint ki = depthKey[ai];
    uint kj = depthKey[aj];

    bool ascending = (i & u_stageK) == 0u;
    bool swap = ascending ? (ki < kj) : (ki > kj);
    if (swap) {
        sortedIndex[i]   = aj;
        sortedIndex[ixj] = ai;
    }
}
)GLSL";

inline constexpr const char *SPLAT_DECODE_COMP_GLSL = R"GLSL(#version 310 es
precision highp float;

#ifndef SPLAT_DECODE_LOCAL_SIZE
#define SPLAT_DECODE_LOCAL_SIZE 64
#endif

layout(local_size_x = SPLAT_DECODE_LOCAL_SIZE) in;

struct SrcSplat {
    uvec4 packed0;
    uvec4 packed1;
    uvec2 packed2;
};

struct DstSplat {
    vec4 position;
    vec4 scale;
    vec4 rotation;
    vec4 color;
};

layout(std430, binding = 0) readonly buffer BaseBlock {
    SrcSplat base[];
};

layout(std430, binding = 1) readonly buffer DeltaBlock {
    SrcSplat delta[];
};

layout(std430, binding = 2) writeonly buffer DecodedSplats {
    DstSplat decoded[];
};

uniform uint  u_count;
uniform float u_timeNorm;
uniform uint  u_has4D;

void readSrc(SrcSplat s, out vec3 pos, out vec3 scale, out vec4 rot, out vec4 col) {
    vec2 p0 = unpackHalf2x16(s.packed0.x);
    vec2 p1 = unpackHalf2x16(s.packed0.y);
    vec2 p2 = unpackHalf2x16(s.packed0.z);
    vec2 p3 = unpackHalf2x16(s.packed0.w);
    vec2 p4 = unpackHalf2x16(s.packed1.x);
    vec2 p5 = unpackHalf2x16(s.packed1.y);
    vec2 p6 = unpackHalf2x16(s.packed1.z);
    pos   = vec3(p0.x, p0.y, p1.x);
    scale = vec3(p1.y, p2.x, p2.y);
    rot   = vec4(p3.x, p3.y, p4.x, p4.y);
    col   = vec4(p5.x, p5.y, p6.x, p6.y);
}

void main() {
    uint i = gl_GlobalInvocationID.x;
    if (i >= u_count) return;

    vec3 posB, scaleB, posD, scaleD;
    vec4 rotB, colB, rotD, colD;
    readSrc(base[i], posB, scaleB, rotB, colB);

    if (u_has4D != 0u) {
        readSrc(delta[i], posD, scaleD, rotD, colD);
        posB   += posD   * u_timeNorm;
        scaleB += scaleD * u_timeNorm;
        rotB    = normalize(mix(rotB, rotB + rotD, u_timeNorm));
        colB   += colD   * u_timeNorm;
    }

    DstSplat d;
    d.position = vec4(posB, 0.0);
    d.scale    = vec4(scaleB, colB.a);
    d.rotation = rotB;
    d.color    = vec4(colB.rgb * colB.a, colB.a);
    decoded[i] = d;
}
)GLSL";

}  // namespace splat
}  // namespace viroexternal
