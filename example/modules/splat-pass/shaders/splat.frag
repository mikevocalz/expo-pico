#version 310 es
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
