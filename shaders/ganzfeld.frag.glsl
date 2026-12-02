#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform vec2 uResolution;
uniform vec2 uPointer;
uniform vec4 uState0; // ang_xw, ang_yw, ang_zw, time
uniform vec4 uState1; // immersion, breath_a, breath_b, breath_c
uniform vec4 uState2; // fold_23, cos_xw, sin_xw, cos_yw

// Fine perceptual dithering to eliminate 8-bit banding in smooth light fields
float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
}

float sdRoundedBox(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + r;
    return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}

vec3 palette(float t) {
    // Slow Turrell / Rothko perceptual twilight-to-apricot-to-periwinkle cycle
    vec3 a = vec3(0.46, 0.40, 0.50);
    vec3 b = vec3(0.38, 0.30, 0.34);
    vec3 c = vec3(1.0, 0.92, 0.88);
    vec3 d = vec3(0.08, 0.24, 0.44);
    return a + b * cos(6.2831853 * (c * t + d));
}

void main() {
    vec2 uv = vUv;
    float aspect = uResolution.x / max(uResolution.y, 1.0);
    vec2 p = (uv - 0.5) * vec2(aspect, 1.0);

    float time = uState0.w;
    float immersion = uState1.x; // 0 = architectural aperture, 1 = pure Ganzfeld zero-horizon
    float bA = uState1.y;
    float bB = uState1.z;
    float bC = uState1.w;

    // Subtle physical parallax as the viewer shifts their head/cursor
    vec2 parallax = (uPointer - 0.5) * vec2(aspect, 1.0) * 0.075 * (1.0 - immersion * 0.7);
    vec2 pInner = p - parallax * 1.4;
    vec2 pWall = p - parallax * 0.35;

    // Chromatic field inside the infinite light chamber
    float phase = time * 0.018 + bC * 0.18;
    vec3 skyCore = palette(phase);
    vec3 skyRim  = palette(phase + 0.27 + bA * 0.08);
    vec3 skyDeep = palette(phase + 0.56);

    // Seamless infinite Ganzfeld glow with imperceptible vertical/radial breathing
    float rad = length(pInner * vec2(0.85, 1.05));
    float breathWave = sin(rad * 2.2 - time * 0.32) * 0.06 + cos(pInner.y * 1.8 + time * 0.21) * 0.05;
    vec3 ganzfeld = mix(skyCore, skyRim, smoothstep(0.0, 0.85, rad + breathWave));
    ganzfeld = mix(ganzfeld, skyDeep, smoothstep(0.35, 1.35, -pInner.y + 0.5 + bB * 0.25) * 0.48);

    // Subtle soft atmospheric mist halo (causes eye accommodation to relax)
    float halo = exp(-rad * rad * (1.8 - immersion * 0.9));
    ganzfeld += skyCore * halo * (0.28 + 0.16 * bA);

    // Architectural James Turrell Skyspace aperture
    vec2 boxSize = mix(vec2(0.46, 0.31), vec2(1.4, 1.0), immersion * immersion);
    float corner = mix(0.012, 0.25, immersion);
    float dBox = sdRoundedBox(pWall, boxSize, corner);

    // Soft bevelled architectural wall catching bounced light from the aperture
    float edgeBlur = mix(0.022, 0.45, immersion);
    float insideMask = 1.0 - smoothstep(-edgeBlur, edgeBlur, dBox);

    // Wall tone: dark plaster washed smoothly by light spilling out of the aperture
    float spill = exp(-max(dBox, 0.0) * (4.2 - immersion * 2.6));
    float roomVignette = 1.0 - smoothstep(0.25, 1.25, length(p));
    vec3 wallBase = mix(vec3(0.025, 0.024, 0.030), skyRim * 0.34, spill * 0.85);
    wallBase += skyCore * pow(spill, 2.6) * 0.42;
    wallBase *= (0.62 + 0.38 * roomVignette);

    // Razor-thin recessed light lip right along the aperture edge
    float lip = exp(-abs(dBox) * 58.0) * (1.0 - immersion);
    vec3 col = mix(wallBase, ganzfeld, insideMask);
    col += mix(vec3(1.0, 0.96, 0.90), skyCore, 0.5) * lip * 0.22;

    // Gentle optical vignette and filmic tone mapping
    col = col / (col + vec3(0.42)) * 1.28;
    col = pow(max(col, 0.0), vec3(0.95));

    // Triangular dithering to keep ultra-smooth gradients artifact-free
    float dither = (hash12(gl_FragCoord.xy + fract(time) * 100.0) - 0.5) * (1.5 / 255.0);
    col += dither;

    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
