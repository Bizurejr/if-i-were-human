#version 300 es
precision highp float;

in vec3 vColor;
in float vEnergy;

uniform float uCoherence;

out vec4 fragColor;

void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d2 = dot(c, c);
    if (d2 > 0.25) discard;

    // Soft optical bokeh splat
    float core = exp(-d2 * (14.0 + uCoherence * 10.0));
    float halo = exp(-d2 * 5.2) * (0.45 + 0.35 * vEnergy);
    float alpha = clamp((core * 0.85 + halo * 0.45) * (0.58 + uCoherence * 0.36), 0.0, 1.0);

    vec3 glow = vColor + vec3(0.95, 0.82, 0.62) * vEnergy * 0.32;
    fragColor = vec4(glow * alpha, alpha);
}
