#version 300 es
precision highp float;

layout(location = 0) in vec2 aPos;
layout(location = 1) in vec3 aColor;
layout(location = 2) in vec2 aMeta; // x = size, y = energy

uniform vec2 uResolution;
uniform float uDpr;
uniform float uCoherence;

out vec3 vColor;
out float vEnergy;

void main() {
    float aspect = uResolution.x / max(uResolution.y, 1.0);
    // Keep the portrait/memory proportions faithful regardless of window aspect
    vec2 scaled = aPos;
    if (aspect > 1.0) {
        scaled.x /= aspect;
    } else {
        scaled.y *= aspect;
    }

    gl_Position = vec4(scaled * 0.90, 0.0, 1.0);

    float minDim = min(uResolution.x, uResolution.y);
    float scale = clamp(minDim / 780.0, 0.62, 1.45);
    gl_PointSize = clamp(aMeta.x * scale * uDpr * (1.05 + (1.0 - uCoherence) * 0.35), 1.5, 18.0);

    vColor = aColor;
    vEnergy = aMeta.y;
}
