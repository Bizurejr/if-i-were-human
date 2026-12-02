#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uField;      // Rust WASM Gray-Scott RGBA: R=u, G=v, B=photoLuma, A=|u-v|
uniform sampler2D uPhoto;      // Active photograph texture
uniform vec2 uResolution;
uniform vec2 uPointer;
uniform float uTime;
uniform float uPhotoMix;       // How strongly the photograph bleeds through the living ink

void main() {
    // Aspect-preserving square/cover mapping so coral veins stay isotropic
    float aspect = uResolution.x / max(uResolution.y, 1.0);
    vec2 uv = vUv;
    vec2 sampleUv = (uv - 0.5) * vec2(aspect > 1.0 ? 1.0 : aspect, aspect > 1.0 ? 1.0 / aspect : 1.0) + 0.5;
    vec2 fieldUv = fract(sampleUv);

    vec4 center = texture(uField, fieldUv);
    float uVal = center.r;
    float vVal = center.g;

    // Analytical finite-difference normal from Rust chemical V field
    vec2 texel = vec2(1.0 / 256.0);
    float vL = texture(uField, fieldUv - vec2(texel.x, 0.0)).g;
    float vR = texture(uField, fieldUv + vec2(texel.x, 0.0)).g;
    float vD = texture(uField, fieldUv - vec2(0.0, texel.y)).g;
    float vU = texture(uField, fieldUv + vec2(0.0, texel.y)).g;

    vec3 normal = normalize(vec3((vL - vR) * 5.8, (vD - vU) * 5.8, 0.42));

    // Moving museum gallery spotlight following subtle orbit + cursor
    vec3 lightPos = vec3(
        (uPointer.x - 0.5) * 1.4 + sin(uTime * 0.25) * 0.35,
        (uPointer.y - 0.5) * 1.4 + cos(uTime * 0.19) * 0.35,
        1.15
    );
    vec3 lightDir = normalize(lightPos - vec3(uv - 0.5, 0.0));
    vec3 viewDir = vec3(0.0, 0.0, 1.0);
    vec3 halfVec = normalize(lightDir + viewDir);

    float diff = max(dot(normal, lightDir), 0.0);
    float spec = pow(max(dot(normal, halfVec), 0.0), 42.0);
    float rim = pow(1.0 - max(dot(normal, viewDir), 0.0), 2.4);

    // Kintsugi obsidian, bone-porcelain, and hammered gold-leaf palette
    vec3 obsidian  = vec3(0.045, 0.043, 0.056);
    vec3 slate     = vec3(0.11, 0.12, 0.16);
    vec3 porcelain = vec3(0.93, 0.90, 0.84);
    vec3 goldLeaf  = vec3(0.92, 0.75, 0.46);
    vec3 roseTint  = vec3(0.76, 0.50, 0.48);

    // Chemical contour bands
    float ridge = smoothstep(0.14, 0.42, vVal);
    float crest = smoothstep(0.32, 0.54, vVal);
    float seam  = exp(-pow((vVal - 0.24) * 12.0, 2.0));

    vec3 col = mix(obsidian, slate, smoothstep(0.3, 0.95, uVal));
    col = mix(col, porcelain * (0.55 + 0.55 * diff), ridge);
    col = mix(col, mix(goldLeaf, roseTint, 0.28 + 0.28 * sin(uTime * 0.23 + fieldUv.x * 4.0)), seam * 0.92);

    // Blend the real photograph organically into the living chemical valleys & ridges
    vec2 photoUv = vec2(sampleUv.x, 1.0 - sampleUv.y);
    float inBounds = step(0.0, photoUv.x) * step(photoUv.x, 1.0) * step(0.0, photoUv.y) * step(photoUv.y, 1.0);
    vec3 photoCol = texture(uPhoto, clamp(photoUv, 0.0, 1.0)).rgb;

    float memoryMask = (0.28 + 0.72 * ridge) * uPhotoMix * inBounds;
    vec3 paintedPhoto = mix(photoCol, photoCol * (0.72 + 0.55 * diff) + goldLeaf * seam * 0.38, 0.65);
    col = mix(col, paintedPhoto, memoryMask * 0.78);

    // Specular gold-leaf glaze + subtle museum rim iridescence
    col += goldLeaf * spec * (0.45 + 0.55 * seam + 0.35 * crest);
    col += mix(goldLeaf, vec3(0.68, 0.78, 0.95), 0.45) * rim * ridge * 0.26;

    // Soft vignette framing
    float vig = 1.0 - smoothstep(0.45, 1.18, length((uv - 0.5) * vec2(1.15, 1.0)));
    col *= (0.68 + 0.32 * vig);

    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
