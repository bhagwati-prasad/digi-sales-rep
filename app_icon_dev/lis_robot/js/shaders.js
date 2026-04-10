// All GLSL shader source strings for the LIS Robot Face renderer

export const SHADERS = {

    // ─── Shared fullscreen quad vertex shader (post-processing passes) ───
    fullscreenVert: `#version 300 es
layout(location = 0) in vec2 a_position;
out vec2 v_uv;
void main() {
    v_uv = a_position * 0.5 + 0.5;
    gl_Position = vec4(a_position, 0.0, 1.0);
}`,

    // ─── Blob vertex shader (instanced quads) ───
    blobVert: `#version 300 es
layout(location = 0) in vec2 a_quadPos;
layout(location = 1) in vec2 a_instPos;
layout(location = 2) in float a_instSize;
layout(location = 3) in vec3 a_instColor;
layout(location = 4) in float a_instOpacity;
layout(location = 5) in float a_instSoftness;
uniform vec2 u_resolution;
out vec2 v_local;
out vec3 v_color;
out float v_opacity;
out float v_softness;
void main() {
    vec2 worldPos = a_instPos + a_quadPos * a_instSize;
    vec2 ndc = (worldPos / u_resolution) * 2.0 - 1.0;
    gl_Position = vec4(ndc, 0.0, 1.0);
    v_local = a_quadPos;
    v_color = a_instColor;
    v_opacity = a_instOpacity;
    v_softness = a_instSoftness;
}`,

    // ─── Blob fragment shader ───
    blobFrag: `#version 300 es
precision highp float;
in vec2 v_local;
in vec3 v_color;
in float v_opacity;
in float v_softness;
out vec4 fragColor;
void main() {
    float dist = length(v_local);
    if (dist > 1.0) discard;
    float alpha = exp(-dist * dist * v_softness) * v_opacity;
    fragColor = vec4(v_color * alpha, alpha);
}`,

    // ─── Star vertex shader (GL_POINTS) ───
    starVert: `#version 300 es
layout(location = 0) in vec2 a_position;
layout(location = 1) in float a_size;
layout(location = 2) in vec3 a_color;
layout(location = 3) in float a_opacity;
uniform vec2 u_resolution;
out vec3 v_color;
out float v_opacity;
void main() {
    vec2 ndc = (a_position / u_resolution) * 2.0 - 1.0;
    gl_Position = vec4(ndc, 0.0, 1.0);
    gl_PointSize = a_size;
    v_color = a_color;
    v_opacity = a_opacity;
}`,

    // ─── Star fragment shader ───
    starFrag: `#version 300 es
precision highp float;
in vec3 v_color;
in float v_opacity;
out vec4 fragColor;
void main() {
    vec2 pc = gl_PointCoord * 2.0 - 1.0;
    float dist = length(pc);
    if (dist > 1.0) discard;
    float core = exp(-dist * dist * 10.0);
    float glow = exp(-dist * dist * 2.0);
    float alpha = (core * 0.6 + glow * 0.4) * v_opacity;
    fragColor = vec4(v_color * alpha, alpha);
}`,

    // ─── Bloom bright-pass extraction ───
    brightPassFrag: `#version 300 es
precision highp float;
in vec2 v_uv;
uniform sampler2D u_texture;
uniform float u_threshold;
out vec4 fragColor;
void main() {
    vec4 c = texture(u_texture, v_uv);
    float brightness = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
    fragColor = (brightness > u_threshold) ? c : vec4(0.0);
}`,

    // ─── Gaussian blur (shared H and V via u_direction uniform) ───
    blurFrag: `#version 300 es
precision highp float;
in vec2 v_uv;
uniform sampler2D u_texture;
uniform vec2 u_direction;
out vec4 fragColor;
void main() {
    vec4 sum = vec4(0.0);
    float w[5] = float[](0.227027, 0.1945946, 0.1216216, 0.054054, 0.016216);
    sum += texture(u_texture, v_uv) * w[0];
    for (int i = 1; i < 5; i++) {
        vec2 off = u_direction * float(i);
        sum += texture(u_texture, v_uv + off) * w[i];
        sum += texture(u_texture, v_uv - off) * w[i];
    }
    fragColor = sum;
}`,

    // ─── Final composite (dome mask + reflection + overlays) ───
    compositeFrag: `#version 300 es
precision highp float;
in vec2 v_uv;
uniform sampler2D u_scene;
uniform sampler2D u_bloom;
uniform sampler2D u_domeMask;
uniform float u_bloomIntensity;
uniform float u_time;
uniform vec2 u_resolution;

// Reflection
uniform int u_specularEnabled;
uniform vec2 u_specularPos;
uniform float u_specularSize;
uniform float u_specularIntensity;
uniform int u_fresnelEnabled;
uniform float u_fresnelWidth;
uniform float u_fresnelIntensity;
uniform vec3 u_fresnelColor;
uniform vec2 u_domeCenter;
uniform float u_domeRadius;

// Overlays
uniform int u_scanlineEnabled;
uniform float u_scanlineIntensity;
uniform float u_scanlineSpeed;
uniform float u_scanlineCount;
uniform int u_grainEnabled;
uniform float u_grainIntensity;
uniform float u_grainSize;
uniform int u_crtEnabled;
uniform float u_crtIntensity;
uniform float u_crtLineWidth;

// Spiral galaxy
uniform int u_spiralEnabled;
uniform float u_spiralAngle;
uniform float u_spiralDensity;
uniform float u_spiralGlow;
uniform float u_spiralArms;
uniform float u_spiralSpeed;
uniform float u_spiralRadius;

out vec4 fragColor;

float hash(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
}

float hash2(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float spiralStars(vec2 uv, float arms, float angle, float density, float glow, float time, float radius, vec2 domeCenter, float domeRadius) {
    // Scale UV so spiral lives inside the dome
    vec2 d = (uv - domeCenter) / max(domeRadius * radius, 0.001);
    // Tilt: angle is inclination from z-axis (0 = edge-on flat, PI/2 = face-on circular)
    // Compress Y axis by sin(angle) to simulate perspective tilt
    float tilt = clamp(sin(angle), 0.05, 1.0); // floor at 0.05 to avoid degenerate line
    d.y /= tilt;
    float r = length(d);
    float theta = atan(d.y, d.x);

    // Radial falloff — keep galaxy compact near center
    float falloff = exp(-r * r * 8.0);

    // Spiral arm pattern
    float armAngle = theta - log(max(r, 0.001)) * 3.0 + time;
    float armPattern = 0.0;
    for (float i = 0.0; i < 12.0; i++) {
        if (i >= arms) break;
        float offset = i * 6.28318 / arms;
        float a = cos((armAngle + offset) * 1.0) * 0.5 + 0.5;
        armPattern = max(armPattern, pow(a, 3.0 + density * 0.5));
    }

    // Star field along arms — grid-based pseudo-random stars
    float starField = 0.0;
    float cellSize = mix(0.015, 0.005, clamp(density / 100.0, 0.0, 1.0));
    // Work in dome-relative coords for star grid
    vec2 localUV = d * 0.5 + 0.5; // remap to 0..1 in spiral-local space
    vec2 cell = floor(localUV / cellSize);
    for (int dx = -1; dx <= 1; dx++) {
        for (int dy = -1; dy <= 1; dy++) {
            vec2 neighbor = cell + vec2(float(dx), float(dy));
            vec2 starPos = (neighbor + vec2(hash2(neighbor), hash2(neighbor + 100.0))) * cellSize;
            vec2 sd = localUV - starPos;
            float sr = length(sd);

            // Apply tilt to star position for arm proximity and radial falloff
            vec2 sp = starPos - vec2(0.5);
            sp.y /= tilt;
            float starR = length(sp);

            // Only place stars where arm pattern is strong and near center
            float armCheck = 0.0;
            float sTheta = atan(sp.y, sp.x);
            float sArmAngle = sTheta - log(max(starR, 0.001)) * 3.0 + time;
            for (float i = 0.0; i < 12.0; i++) {
                if (i >= arms) break;
                float offset = i * 6.28318 / arms;
                float a = cos((sArmAngle + offset) * 1.0) * 0.5 + 0.5;
                armCheck = max(armCheck, pow(a, 2.0));
            }
            // Sharpen arm proximity — cube it so density drops fast off-arm
            float armProximity = armCheck * armCheck * armCheck;

            float starFalloff = exp(-starR * starR * 8.0);
            float threshold = 1.0 - armProximity * starFalloff * clamp(density / 20.0, 0.0, 1.0);
            float rnd = hash2(neighbor + 42.0);
            if (rnd > threshold) {
                // Twinkle
                float twinkle = 0.7 + 0.3 * sin(time * 3.0 + rnd * 50.0);
                // Stars on arm core are brighter
                float brightness = rnd * twinkle * (0.4 + 0.6 * armProximity);
                // Point-like star with glow — tighter core on-arm
                float coreSharp = mix(0.02, 0.01, armProximity);
                float core = exp(-sr * sr / (cellSize * cellSize * coreSharp));
                float halo = exp(-sr * sr / (cellSize * cellSize * 0.15 * glow));
                starField += (core * 0.7 + halo * 0.3) * brightness * starFalloff;
            }
        }
    }

    // Diffuse glow along arms
    float armGlow = armPattern * falloff * glow * 0.3;

    return armGlow + starField;
}

void main() {
    float mask = texture(u_domeMask, v_uv).r;
    vec4 scene = texture(u_scene, v_uv);
    vec4 bloom = texture(u_bloom, v_uv);
    vec3 color = scene.rgb + bloom.rgb * u_bloomIntensity;

    // Specular highlight
    if (u_specularEnabled > 0) {
        float d = length(v_uv - u_specularPos);
        float s = max(u_specularSize * 0.1, 0.001);
        color += vec3(exp(-d * d / (s * s)) * u_specularIntensity);
    }

    // Fresnel rim glow
    if (u_fresnelEnabled > 0) {
        vec2 fc = v_uv - u_domeCenter;
        float dist = length(fc);
        float edge = smoothstep(u_domeRadius * (1.0 - u_fresnelWidth), u_domeRadius, dist);
        color += u_fresnelColor * edge * u_fresnelIntensity * mask;
    }

    // Scanline overlay
    if (u_scanlineEnabled > 0) {
        float y = v_uv.y * u_scanlineCount + u_time * u_scanlineSpeed;
        float scan = sin(y * 3.14159) * 0.5 + 0.5;
        color *= 1.0 - scan * u_scanlineIntensity * 0.4;
    }

    // Film grain
    if (u_grainEnabled > 0) {
        float n = hash(v_uv * u_grainSize * 100.0 + fract(u_time * 7.0)) * 2.0 - 1.0;
        color += vec3(n * u_grainIntensity * 0.15);
    }

    // CRT phosphor lines
    if (u_crtEnabled > 0) {
        float px = gl_FragCoord.x;
        float lw = max(u_crtLineWidth, 1.0);
        float cell = mod(px, lw * 3.0);
        vec3 crt = vec3(
            smoothstep(0.0, lw * 0.7, cell) * (1.0 - smoothstep(lw * 0.7, lw, cell)),
            smoothstep(lw, lw * 1.7, cell) * (1.0 - smoothstep(lw * 1.7, lw * 2.0, cell)),
            smoothstep(lw * 2.0, lw * 2.7, cell) * (1.0 - smoothstep(lw * 2.7, lw * 3.0, cell))
        );
        color = mix(color, color * crt * 2.5, u_crtIntensity * 0.6);
    }

    // Spiral galaxy overlay
    if (u_spiralEnabled > 0) {
        float spiralVal = spiralStars(v_uv, u_spiralArms, u_spiralAngle, u_spiralDensity, u_spiralGlow, u_time * u_spiralSpeed * 2.0, u_spiralRadius, u_domeCenter, u_domeRadius);
        color += vec3(spiralVal) * u_spiralGlow;
    }

    // Apply dome mask
    color *= mask;
    color = max(color, vec3(0.0));
    fragColor = vec4(color, 1.0);
}`
};
