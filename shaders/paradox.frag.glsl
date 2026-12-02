#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform vec2 uResolution;
uniform vec2 uPointer;
uniform vec4 uState0; // ang_xw, ang_yw, ang_zw, time
uniform vec4 uState1; // immersion, breath_a, breath_b, breath_c
uniform vec4 uState2; // fold_23, cos_xw, sin_xw, cos_yw
uniform vec4 uState3; // sin_yw, cos_zw, sin_zw, 23.0

// Rotate a 4D point through the XW, YW, and ZW hyperplanes using Rust WASM state
vec4 rotate4D(vec4 p) {
    float cx = uState2.y, sx = uState2.z;
    float cy = uState2.w, sy = uState3.x;
    float cz = uState3.y, sz = uState3.z;

    p.xw = mat2(cx, -sx, sx, cx) * p.xw;
    p.yw = mat2(cy, -sy, sy, cy) * p.yw;
    p.zw = mat2(cz, -sz, sz, cz) * p.zw;
    return p;
}

float sdSegment3(vec3 p, vec3 a, vec3 b) {
    vec3 pa = p - a;
    vec3 ba = b - a;
    float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-5), 0.0, 1.0);
    return length(pa - ba * h);
}

// Smooth minimum for impossible architectural organic joins
float smin(float a, float b, float k) {
    float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
    return mix(b, a, h) - k * h * (1.0 - h);
}

// Signed Distance Field of a 4D-projected Hyper-Sculpture (Tesseract Core + 23-fold Impossible Ring)
float mapScene(vec3 p, out float matId) {
    float time = uState0.w;

    // Lift 3D point into 4D along a curved stereographic slice
    vec4 q = vec4(p, 0.55 * sin(length(p) * 1.35 - time * 0.42));
    q = rotate4D(q);

    // 1. Hollow 4D Hypercube Frame (Box-frame SDF lifted into 4D)
    vec4 a = abs(q) - vec4(0.68);
    vec4 b = abs(a + 0.085) - 0.085;
    float dEdge1 = length(max(vec4(a.x, b.y, b.z, b.w), 0.0)) + min(max(a.x, max(b.y, max(b.z, b.w))), 0.0);
    float dEdge2 = length(max(vec4(b.x, a.y, b.z, b.w), 0.0)) + min(max(b.x, max(a.y, max(b.z, b.w))), 0.0);
    float dEdge3 = length(max(vec4(b.x, b.y, a.z, b.w), 0.0)) + min(max(b.x, max(b.y, max(a.z, b.w))), 0.0);
    float dEdge4 = length(max(vec4(b.x, b.y, b.z, a.w), 0.0)) + min(max(b.x, max(b.y, max(b.z, a.w))), 0.0);
    float dTesseract = min(min(dEdge1, dEdge2), min(dEdge3, dEdge4)) - 0.024;

    // 2. Central 23-harmonic Impossible Clifford Torus (turns inside-out smoothly)
    float r1 = length(q.xy) - 0.54;
    float r2 = length(q.zw) - 0.54;
    float theta = atan(q.y, q.x);
    float phi = atan(q.w, q.z);
    // Subtle 23-lobe crystalline interference ripple along the 4D torus
    float ripple23 = 0.018 * sin(theta * 23.0 + phi * 2.0 + time * 0.6);
    float dClifford = length(vec2(r1, r2)) - (0.115 + ripple23);

    // 3. Inner suspended obsidian pearl (calm center of the paradox)
    float dCore = length(p) - (0.24 + 0.025 * sin(time * 0.9));

    float dGlass = smin(dTesseract, dClifford, 0.09);

    if (dCore < dGlass) {
        matId = 1.0; // Dark mirror core
        return dCore;
    } else {
        matId = 2.0; // Dispersive hyper-glass
        return dGlass;
    }
}

vec3 calcNormal(vec3 p) {
    float dummy;
    const vec2 e = vec2(0.0018, -0.0018);
    return normalize(
        e.xyy * mapScene(p + e.xyy, dummy) +
        e.yyx * mapScene(p + e.yyx, dummy) +
        e.yxy * mapScene(p + e.yxy, dummy) +
        e.xxx * mapScene(p + e.xxx, dummy)
    );
}

vec3 envLight(vec3 dir, float time) {
    // Minimal architectural studio light-boxes for sharp glass reflections
    float up = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);
    vec3 bg = mix(vec3(0.022, 0.022, 0.032), vec3(0.075, 0.072, 0.095), up);

    // Warm gallery softbox
    vec3 l1 = normalize(vec3(0.75, 0.62, 0.45));
    float s1 = smoothstep(0.86, 0.99, dot(dir, l1));
    bg += vec3(1.0, 0.88, 0.72) * s1 * 1.9;

    // Cool skylight strip
    vec3 l2 = normalize(vec3(-0.8, 0.42, -0.35));
    float s2 = smoothstep(0.82, 0.985, dot(dir, l2));
    bg += vec3(0.62, 0.76, 1.0) * s2 * 1.4;

    // Subtle rose-gold horizon glint
    float hor = exp(-abs(dir.y) * 9.0) * (0.5 + 0.5 * sin(dir.x * 3.0 + time * 0.2));
    bg += vec3(0.88, 0.62, 0.52) * hor * 0.25;
    return bg;
}

void main() {
    float aspect = uResolution.x / max(uResolution.y, 1.0);
    vec2 p = (vUv - 0.5) * vec2(aspect, 1.0);
    float time = uState0.w;

    // Gentle orbital camera responding slightly to cursor
    vec2 ptr = (uPointer - 0.5) * 0.6;
    vec3 ro = vec3(sin(ptr.x) * 2.95, ptr.y * 1.15, cos(ptr.x) * 2.95);
    vec3 ta = vec3(0.0);
    vec3 ww = normalize(ta - ro);
    vec3 uu = normalize(cross(ww, vec3(0.0, 1.0, 0.0)));
    vec3 vv = cross(uu, ww);
    vec3 rd = normalize(p.x * uu + p.y * vv + 1.65 * ww);

    vec3 col = envLight(rd, time) * 0.75;

    // Subtle concentric gallery floor reflection
    if (rd.y < -0.001) {
        float tFloor = (-1.18 - ro.y) / rd.y;
        if (tFloor > 0.0 && tFloor < 18.0) {
            vec3 fp = ro + rd * tFloor;
            float ring = exp(-abs(length(fp.xz) - 1.35) * 14.0) * 0.22;
            float radial = exp(-length(fp.xz) * 0.42);
            col += vec3(0.86, 0.72, 0.52) * ring * radial;
        }
    }

    // Raymarch the 4D hyper-sculpture
    float t = 0.0;
    float matId = 0.0;
    float glowAccum = 0.0;
    bool hit = false;

    for (int i = 0; i < 72; i++) {
        vec3 pos = ro + rd * t;
        float d = mapScene(pos, matId);
        glowAccum += exp(-abs(d) * 16.0) * 0.015;
        if (d < 0.0018) {
            hit = true;
            break;
        }
        t += max(d * 0.78, 0.004);
        if (t > 8.5) break;
    }

    if (hit) {
        vec3 pos = ro + rd * t;
        vec3 n = calcNormal(pos);
        vec3 refl = reflect(rd, n);
        float fresnel = pow(1.0 - max(dot(n, -rd), 0.0), 3.6);

        if (matId < 1.5) {
            // Obsidian mirror heart: reflects the impossible glass around it
            vec3 coreCol = vec3(0.03, 0.028, 0.04) + envLight(refl, time) * (0.35 + 0.85 * fresnel);
            coreCol += vec3(0.95, 0.76, 0.50) * fresnel * 0.65;
            col = coreCol;
        } else {
            // Chromatic dispersion optical glass (3 wavelengths R/G/B)
            vec3 refrR = refract(rd, n, 1.0 / 1.46);
            vec3 refrG = refract(rd, n, 1.0 / 1.50);
            vec3 refrB = refract(rd, n, 1.0 / 1.55);

            vec3 transmitted;
            transmitted.r = envLight(refrR, time).r;
            transmitted.g = envLight(refrG, time).g;
            transmitted.b = envLight(refrB, time).b;

            vec3 reflected = envLight(refl, time);

            // Spectral interference sheen along edges
            vec3 prism = 0.5 + 0.5 * cos(6.28318 * (fresnel * 0.8 + vec3(0.0, 0.28, 0.58) + time * 0.04));
            col = mix(transmitted * 1.25, reflected, 0.25 + 0.72 * fresnel);
            col += prism * fresnel * 0.42;
            col += vec3(0.95, 0.82, 0.62) * pow(fresnel, 2.0) * 0.35;
        }
    }

    // Ethereal internal caustic halo
    col += vec3(0.88, 0.72, 0.54) * glowAccum * 0.48;

    // Filmic ACES-like tone curve
    col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);
    col = pow(clamp(col, 0.0, 1.0), vec3(0.94));

    fragColor = vec4(col, 1.0);
}
