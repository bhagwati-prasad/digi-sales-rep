export const fullscreenVert = `#version 300 es
precision highp float;

out vec2 v_uv;

void main() {
    vec2 position;
    if (gl_VertexID == 0) {
        position = vec2(-1.0, -1.0);
    } else if (gl_VertexID == 1) {
        position = vec2(3.0, -1.0);
    } else {
        position = vec2(-1.0, 3.0);
    }

    v_uv = position * 0.5 + 0.5;
    gl_Position = vec4(position, 0.0, 1.0);
}
`;

export const blobVert = `#version 300 es
precision highp float;

layout(location = 0) in vec2 a_quad;
layout(location = 1) in vec2 a_center;
layout(location = 2) in float a_size;
layout(location = 3) in vec3 a_color;
layout(location = 4) in float a_opacity;
layout(location = 5) in float a_softness;

uniform vec2 u_pixelScale;
uniform float u_sizeScale;

out vec2 v_local;
out vec3 v_color;
out float v_opacity;
out float v_softness;

void main() {
    vec2 offset = a_quad * a_size * u_sizeScale * u_pixelScale;
    vec2 position = vec2(a_center.x + offset.x, -(a_center.y + offset.y));
    gl_Position = vec4(position, 0.0, 1.0);
    v_local = a_quad;
    v_color = a_color;
    v_opacity = a_opacity;
    v_softness = a_softness;
}
`;

export const blobFrag = `#version 300 es
precision highp float;

in vec2 v_local;
in vec3 v_color;
in float v_opacity;
in float v_softness;

uniform float u_bloomSpread;

out vec4 outColor;

void main() {
    float distanceSquared = dot(v_local, v_local);
    float softness = max(0.35, v_softness * mix(1.35, 0.55, clamp(u_bloomSpread, 0.0, 1.0)));
    float falloff = exp(-distanceSquared * softness * 2.8);
    float edge = smoothstep(1.0, 0.0, distanceSquared);
    float alpha = falloff * edge * v_opacity;
    float emissiveGain = 0.9 + clamp(u_bloomSpread, 0.0, 1.0) * 0.25;
    outColor = vec4(v_color * alpha * emissiveGain, alpha);
}
`;

export const starVert = `#version 300 es
precision highp float;

layout(location = 0) in vec2 a_position;
layout(location = 1) in float a_size;
layout(location = 2) in vec3 a_color;
layout(location = 3) in float a_opacity;

uniform float u_sizeScale;

out vec3 v_color;
out float v_opacity;

void main() {
    gl_Position = vec4(a_position.x, -a_position.y, 0.0, 1.0);
    gl_PointSize = max(1.0, a_size * u_sizeScale);
    v_color = a_color;
    v_opacity = a_opacity;
}
`;

export const starFrag = `#version 300 es
precision highp float;

in vec3 v_color;
in float v_opacity;

uniform float u_haloFalloff;
uniform float u_glowGain;

out vec4 outColor;

void main() {
    vec2 point = gl_PointCoord * 2.0 - 1.0;
    float distanceSquared = dot(point, point);
    if (distanceSquared > 1.0) {
        discard;
    }

    float core = exp(-distanceSquared * 10.0);
    float halo = exp(-distanceSquared * u_haloFalloff);
    float alpha = (core * 0.68 + halo * 0.32 * u_glowGain) * v_opacity;
    outColor = vec4(v_color * alpha, alpha);
}
`;

export const brightFrag = `#version 300 es
precision highp float;

in vec2 v_uv;

uniform sampler2D u_texture;
uniform float u_threshold;

out vec4 outColor;

void main() {
    vec4 color = texture(u_texture, v_uv);
    float luminance = dot(color.rgb, vec3(0.2126, 0.7152, 0.0722));
    float gate = smoothstep(u_threshold, u_threshold + 0.18, luminance);
    outColor = vec4(color.rgb * gate, gate);
}
`;

export const blurFrag = `#version 300 es
precision highp float;

in vec2 v_uv;

uniform sampler2D u_texture;
uniform vec2 u_direction;
uniform vec2 u_texelSize;
uniform float u_radius;

out vec4 outColor;

void main() {
    vec2 stepVector = u_direction * u_texelSize * max(0.5, u_radius);
    vec4 color = texture(u_texture, v_uv) * 0.227027;
    color += texture(u_texture, v_uv + stepVector * 1.384615) * 0.316216;
    color += texture(u_texture, v_uv - stepVector * 1.384615) * 0.316216;
    color += texture(u_texture, v_uv + stepVector * 3.230769) * 0.070270;
    color += texture(u_texture, v_uv - stepVector * 3.230769) * 0.070270;
    outColor = color;
}
`;

export const compositeFrag = `#version 300 es
precision highp float;

in vec2 v_uv;

uniform sampler2D u_scene;
uniform sampler2D u_bloom;
uniform sampler2D u_mask;
uniform float u_useAnalyticCircle;
uniform vec2 u_resolution;
uniform float u_time;
uniform float u_bloomIntensity;
uniform vec2 u_domeCenter;
uniform float u_domeRadius;
uniform vec2 u_specularPos;
uniform float u_specularSize;
uniform float u_specularIntensity;
uniform float u_fresnelWidth;
uniform float u_fresnelIntensity;
uniform vec3 u_fresnelColor;
uniform float u_scanlineIntensity;
uniform float u_scanlineSpeed;
uniform float u_grainIntensity;
uniform float u_grainSize;
uniform float u_crtIntensity;
uniform float u_crtLineWidth;
uniform float u_galaxyEnabled;
uniform float u_galaxyAngle;
uniform float u_galaxyTilt;
uniform float u_galaxyDensity;
uniform float u_galaxyGlow;
uniform float u_galaxyArms;
uniform float u_galaxySpeed;
uniform float u_galaxyRadius;

out vec4 outColor;

float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
}

mat2 rotate2d(float angle) {
    float c = cos(angle);
    float s = sin(angle);
    return mat2(c, -s, s, c);
}

vec3 galaxyOverlay(vec2 uv, float maskValue) {
    if (u_galaxyEnabled < 0.5) {
        return vec3(0.0);
    }

    vec2 local = (uv - u_domeCenter) / max(u_domeRadius * u_galaxyRadius, 0.0001);
    local = rotate2d(u_galaxyAngle + u_time * u_galaxySpeed) * local;
    local.y /= mix(1.4, 0.32, clamp(u_galaxyTilt, 0.0, 1.0));

    float radius = length(local);
    if (radius > 1.2) {
        return vec3(0.0);
    }

    float theta = atan(local.y, local.x);
    float armWave = cos(theta * max(1.0, u_galaxyArms) - log(radius + 0.08) * 7.0 + u_time * u_galaxySpeed * 6.0);
    float armMask = pow(max(0.0, armWave * 0.5 + 0.5), 3.5);
    float core = exp(-radius * 6.0) * (0.35 + u_galaxyGlow * 0.9);
    float dust = exp(-radius * 2.8) * armMask * u_galaxyDensity * 0.18;

    vec2 grid = floor(local * mix(48.0, 140.0, u_galaxyDensity));
    float starNoise = hash12(grid + floor(u_time * 8.0));
    float starGate = step(0.992 - u_galaxyDensity * 0.04, starNoise);
    float star = starGate * armMask * smoothstep(1.05, 0.15, radius);

    vec3 base = vec3(0.38, 0.66, 1.0) * dust;
    vec3 coreColor = vec3(0.72, 0.82, 1.0) * core;
    vec3 sparkle = vec3(1.0) * star * (0.55 + u_galaxyGlow * 0.6);
    return (base + coreColor + sparkle) * maskValue;
}

void main() {
    vec4 sceneSample = texture(u_scene, v_uv);
    vec4 bloomSample = texture(u_bloom, v_uv);

    vec2 domeVector = (v_uv - u_domeCenter) / max(u_domeRadius, 0.0001);
    domeVector.x *= u_resolution.x / max(u_resolution.y, 1.0);
    float radial = length(domeVector);
    float textureMask = texture(u_mask, v_uv).r;
    float edgeNorm = (2.0 / max(u_resolution.y, 1.0)) / max(u_domeRadius, 0.0001);
    float analyticMask = 1.0 - smoothstep(1.0, 1.0 + edgeNorm, radial);
    float maskValue = mix(textureMask, analyticMask, step(0.5, u_useAnalyticCircle));

    vec3 color = sceneSample.rgb + bloomSample.rgb * u_bloomIntensity;
    vec2 fromSpecular = (v_uv - u_specularPos) / max(u_specularSize, 0.0001);
    float specular = exp(-dot(fromSpecular, fromSpecular) * 2.2) * u_specularIntensity;
    color += vec3(specular) * maskValue;

    float fresnel = smoothstep(1.0 - u_fresnelWidth, 1.0, radial) * maskValue;
    color += u_fresnelColor * fresnel * u_fresnelIntensity;

    float scanline = (0.5 + 0.5 * sin((v_uv.y + u_time * u_scanlineSpeed) * u_resolution.y * 0.35)) * u_scanlineIntensity;
    color += vec3(scanline * 0.08) * maskValue;

    float grain = hash12(floor(v_uv * (u_resolution / max(0.2, u_grainSize)) + u_time * 60.0)) - 0.5;
    color += grain * u_grainIntensity * 0.12 * maskValue;

    float crtStripe = (0.5 + 0.5 * sin(v_uv.y * u_resolution.y * (3.0 + u_crtLineWidth * 18.0))) * u_crtIntensity;
    color *= 1.0 - crtStripe * 0.08;
    color += vec3(crtStripe * 0.02, crtStripe * 0.03, crtStripe * 0.04) * maskValue;

    color += galaxyOverlay(v_uv, maskValue);
    color *= maskValue;

    outColor = vec4(color, maskValue);
}
`;