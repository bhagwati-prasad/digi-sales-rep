// WebGL2 renderer: context init, shader programs, FBOs, multi-pass pipeline

import { SHADERS } from './shaders.js';

function compileShader(gl, type, source) {
    const s = gl.createShader(type);
    gl.shaderSource(s, source);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        console.error('Shader compile error:', gl.getShaderInfoLog(s));
        gl.deleteShader(s);
        return null;
    }
    return s;
}

function createProgram(gl, vSrc, fSrc) {
    const vs = compileShader(gl, gl.VERTEX_SHADER, vSrc);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, fSrc);
    if (!vs || !fs) return null;
    const p = gl.createProgram();
    gl.attachShader(p, vs);
    gl.attachShader(p, fs);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
        console.error('Program link error:', gl.getProgramInfoLog(p));
        return null;
    }
    return p;
}

function createFBO(gl, w, h, useFloat) {
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    if (useFloat) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.FLOAT, null);
    } else {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    }
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    if (status !== gl.FRAMEBUFFER_COMPLETE) {
        console.error('FBO incomplete, status:', status, 'size:', w, 'x', h);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { fbo, texture: tex, width: w, height: h };
}

const MAX_BLOBS = 200;
const MAX_STARS = 5000;

export class Renderer {
    constructor(canvas) {
        this.canvas = canvas;
        const gl = canvas.getContext('webgl2', { alpha: false, antialias: false });
        if (!gl) throw new Error('WebGL2 not supported');
        this.gl = gl;

        // When true, canvas stays square (uses min dimension) to preserve dome shape
        this.maintainAspectRatio = true;

        // Enable float textures (prefer RGBA16F, fallback to RGBA8)
        this.hasFloatFBO = !!gl.getExtension('EXT_color_buffer_float');
        if (!this.hasFloatFBO) console.warn('Float FBOs unavailable, using RGBA8 (reduced bloom quality)');

        this._initPrograms();
        this._initBuffers();
        this._initFBOs();
        this._initDomeMask();
    }

    _initPrograms() {
        const gl = this.gl;
        this.blobProg = createProgram(gl, SHADERS.blobVert, SHADERS.blobFrag);
        this.starProg = createProgram(gl, SHADERS.starVert, SHADERS.starFrag);
        this.brightProg = createProgram(gl, SHADERS.fullscreenVert, SHADERS.brightPassFrag);
        this.blurProg = createProgram(gl, SHADERS.fullscreenVert, SHADERS.blurFrag);
        this.compositeProg = createProgram(gl, SHADERS.fullscreenVert, SHADERS.compositeFrag);

        // Cache uniform locations
        this.u = {};

        // Blob uniforms
        this.u.blobRes = gl.getUniformLocation(this.blobProg, 'u_resolution');

        // Star uniforms
        this.u.starRes = gl.getUniformLocation(this.starProg, 'u_resolution');

        // Bright pass
        this.u.brightTex = gl.getUniformLocation(this.brightProg, 'u_texture');
        this.u.brightThreshold = gl.getUniformLocation(this.brightProg, 'u_threshold');

        // Blur
        this.u.blurTex = gl.getUniformLocation(this.blurProg, 'u_texture');
        this.u.blurDir = gl.getUniformLocation(this.blurProg, 'u_direction');

        // Composite
        const cp = this.compositeProg;
        this.cu = {};
        for (const name of [
            'u_scene', 'u_bloom', 'u_domeMask',
            'u_bloomIntensity', 'u_time', 'u_resolution',
            'u_specularEnabled', 'u_specularPos', 'u_specularSize', 'u_specularIntensity',
            'u_fresnelEnabled', 'u_fresnelWidth', 'u_fresnelIntensity', 'u_fresnelColor',
            'u_domeCenter', 'u_domeRadius',
            'u_scanlineEnabled', 'u_scanlineIntensity', 'u_scanlineSpeed', 'u_scanlineCount',
            'u_grainEnabled', 'u_grainIntensity', 'u_grainSize',
            'u_crtEnabled', 'u_crtIntensity', 'u_crtLineWidth',
            'u_spiralEnabled', 'u_spiralAngle', 'u_spiralDensity', 'u_spiralGlow', 'u_spiralArms', 'u_spiralSpeed', 'u_spiralRadius'
        ]) {
            this.cu[name] = gl.getUniformLocation(cp, name);
        }
    }

    _initBuffers() {
        const gl = this.gl;

        // ─── Blob VAO (instanced quads) ───
        this.blobVAO = gl.createVertexArray();
        gl.bindVertexArray(this.blobVAO);

        // Shared quad vertices
        const quadVerts = new Float32Array([-1,-1, 1,-1, -1,1, 1,1]);
        const quadVBO = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, quadVBO);
        gl.bufferData(gl.ARRAY_BUFFER, quadVerts, gl.STATIC_DRAW);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

        // Instance buffer
        this.blobVBO = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, this.blobVBO);
        gl.bufferData(gl.ARRAY_BUFFER, MAX_BLOBS * 8 * 4, gl.DYNAMIC_DRAW);
        const stride = 32; // 8 floats × 4 bytes
        gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, stride, 0);  gl.vertexAttribDivisor(1, 1);
        gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 1, gl.FLOAT, false, stride, 8);  gl.vertexAttribDivisor(2, 1);
        gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 3, gl.FLOAT, false, stride, 12); gl.vertexAttribDivisor(3, 1);
        gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 1, gl.FLOAT, false, stride, 24); gl.vertexAttribDivisor(4, 1);
        gl.enableVertexAttribArray(5); gl.vertexAttribPointer(5, 1, gl.FLOAT, false, stride, 28); gl.vertexAttribDivisor(5, 1);
        gl.bindVertexArray(null);

        // ─── Star VAO (GL_POINTS) ───
        this.starVAO = gl.createVertexArray();
        gl.bindVertexArray(this.starVAO);
        this.starVBO = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, this.starVBO);
        gl.bufferData(gl.ARRAY_BUFFER, MAX_STARS * 7 * 4, gl.DYNAMIC_DRAW);
        const ss = 28; // 7 floats × 4 bytes
        gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, ss, 0);
        gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 1, gl.FLOAT, false, ss, 8);
        gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, ss, 12);
        gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 1, gl.FLOAT, false, ss, 24);
        gl.bindVertexArray(null);

        // ─── Fullscreen quad VAO ───
        this.fsQuadVAO = gl.createVertexArray();
        gl.bindVertexArray(this.fsQuadVAO);
        const fsVBO = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, fsVBO);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
        gl.bindVertexArray(null);
    }

    _initFBOs() {
        const w = this.canvas.width || 800;
        const h = this.canvas.height || 800;
        const f = this.hasFloatFBO;
        this.sceneFBO = createFBO(this.gl, w, h, f);
        this.brightFBO = createFBO(this.gl, w >> 1, h >> 1, f);
        this.blurHFBO = createFBO(this.gl, w >> 1, h >> 1, f);
        this.blurVFBO = createFBO(this.gl, w >> 1, h >> 1, f);
    }

    _initDomeMask() {
        const gl = this.gl;
        this.domeMaskTex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, this.domeMaskTex);
        // 1×1 white default
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255,255,255,255]));
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }

    resize() {
        const dpr = window.devicePixelRatio || 1;
        let cw = this.canvas.parentElement.clientWidth;
        let ch = this.canvas.parentElement.clientHeight;

        if (this.maintainAspectRatio) {
            // Use the smaller dimension to keep canvas square
            const side = Math.min(cw, ch);
            cw = side;
            ch = side;
            // Update CSS so the canvas is centered within the wrapper
            this.canvas.style.width = side + 'px';
            this.canvas.style.height = side + 'px';
        } else {
            this.canvas.style.width = cw + 'px';
            this.canvas.style.height = ch + 'px';
        }

        const w = Math.floor(cw * dpr);
        const h = Math.floor(ch * dpr);
        if (this.canvas.width !== w || this.canvas.height !== h) {
            this.canvas.width = w;
            this.canvas.height = h;
            // Recreate FBOs
            this._destroyFBOs();
            this._initFBOs();
            return true;
        }
        return false;
    }

    _destroyFBOs() {
        const gl = this.gl;
        for (const fbo of [this.sceneFBO, this.brightFBO, this.blurHFBO, this.blurVFBO]) {
            if (fbo) {
                gl.deleteFramebuffer(fbo.fbo);
                gl.deleteTexture(fbo.texture);
            }
        }
    }

    updateDomeMask(canvasEl) {
        const gl = this.gl;
        gl.bindTexture(gl.TEXTURE_2D, this.domeMaskTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvasEl);
    }

    uploadParticles(particleSystem) {
        const gl = this.gl;
        gl.bindBuffer(gl.ARRAY_BUFFER, this.blobVBO);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, particleSystem.blobGPU, 0, particleSystem.activeBlobCount * 8);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.starVBO);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, particleSystem.starGPU, 0, particleSystem.activeStarCount * 7);
    }

    render(particleSystem, params, reflection, overlays, time) {
        const gl = this.gl;
        const w = this.canvas.width;
        const h = this.canvas.height;

        // 1. Render particles to scene FBO
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.sceneFBO.fbo);
        gl.viewport(0, 0, w, h);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE);

        // Draw blobs
        if (particleSystem.activeBlobCount > 0) {
            gl.useProgram(this.blobProg);
            gl.uniform2f(this.u.blobRes, w, h);
            gl.bindVertexArray(this.blobVAO);
            gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, particleSystem.activeBlobCount);
        }

        // Draw stars
        if (particleSystem.activeStarCount > 0) {
            gl.useProgram(this.starProg);
            gl.uniform2f(this.u.starRes, w, h);
            gl.bindVertexArray(this.starVAO);
            gl.drawArrays(gl.POINTS, 0, particleSystem.activeStarCount);
        }

        // 2. Bloom passes
        gl.disable(gl.BLEND);
        const hw = w >> 1, hh = h >> 1;

        // Bright pass
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.brightFBO.fbo);
        gl.viewport(0, 0, hw, hh);
        gl.useProgram(this.brightProg);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.sceneFBO.texture);
        gl.uniform1i(this.u.brightTex, 0);
        gl.uniform1f(this.u.brightThreshold, params.bloom.threshold);
        gl.bindVertexArray(this.fsQuadVAO);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

        // Horizontal blur
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.blurHFBO.fbo);
        gl.useProgram(this.blurProg);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.brightFBO.texture);
        gl.uniform1i(this.u.blurTex, 0);
        gl.uniform2f(this.u.blurDir, params.bloom.radius / hw, 0);
        gl.bindVertexArray(this.fsQuadVAO);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

        // Vertical blur
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.blurVFBO.fbo);
        gl.useProgram(this.blurProg);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.blurHFBO.texture);
        gl.uniform1i(this.u.blurTex, 0);
        gl.uniform2f(this.u.blurDir, 0, params.bloom.radius / hh);
        gl.bindVertexArray(this.fsQuadVAO);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

        // 3. Final composite
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, w, h);
        gl.clearColor(0, 0, 0, 1);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.useProgram(this.compositeProg);

        // Bind textures
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.sceneFBO.texture);
        gl.uniform1i(this.cu.u_scene, 0);

        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, this.blurVFBO.texture);
        gl.uniform1i(this.cu.u_bloom, 1);

        gl.activeTexture(gl.TEXTURE2);
        gl.bindTexture(gl.TEXTURE_2D, this.domeMaskTex);
        gl.uniform1i(this.cu.u_domeMask, 2);

        // Bloom
        gl.uniform1f(this.cu.u_bloomIntensity, params.bloom.intensity);
        gl.uniform1f(this.cu.u_time, time);
        gl.uniform2f(this.cu.u_resolution, w, h);

        // Reflection
        gl.uniform1i(this.cu.u_specularEnabled, reflection.specularEnabled ? 1 : 0);
        gl.uniform2f(this.cu.u_specularPos, reflection.specularX, reflection.specularY);
        gl.uniform1f(this.cu.u_specularSize, reflection.specularSize);
        gl.uniform1f(this.cu.u_specularIntensity, reflection.specularIntensity);
        gl.uniform1i(this.cu.u_fresnelEnabled, reflection.fresnelEnabled ? 1 : 0);
        gl.uniform1f(this.cu.u_fresnelWidth, reflection.fresnelWidth);
        gl.uniform1f(this.cu.u_fresnelIntensity, reflection.fresnelIntensity);
        gl.uniform3f(this.cu.u_fresnelColor, reflection.fresnelR, reflection.fresnelG, reflection.fresnelB);
        gl.uniform2f(this.cu.u_domeCenter, reflection.domeCenterX, reflection.domeCenterY);
        gl.uniform1f(this.cu.u_domeRadius, reflection.domeRadius);

        // Overlays
        gl.uniform1i(this.cu.u_scanlineEnabled, overlays.scanlineEnabled ? 1 : 0);
        gl.uniform1f(this.cu.u_scanlineIntensity, overlays.scanlineIntensity);
        gl.uniform1f(this.cu.u_scanlineSpeed, overlays.scanlineSpeed);
        gl.uniform1f(this.cu.u_scanlineCount, overlays.scanlineCount);
        gl.uniform1i(this.cu.u_grainEnabled, overlays.grainEnabled ? 1 : 0);
        gl.uniform1f(this.cu.u_grainIntensity, overlays.grainIntensity);
        gl.uniform1f(this.cu.u_grainSize, overlays.grainSize);
        gl.uniform1i(this.cu.u_crtEnabled, overlays.crtEnabled ? 1 : 0);
        gl.uniform1f(this.cu.u_crtIntensity, overlays.crtIntensity);
        gl.uniform1f(this.cu.u_crtLineWidth, overlays.crtLineWidth);

        // Spiral galaxy
        gl.uniform1i(this.cu.u_spiralEnabled, overlays.spiralEnabled ? 1 : 0);
        gl.uniform1f(this.cu.u_spiralAngle, overlays.spiralAngle);
        gl.uniform1f(this.cu.u_spiralDensity, overlays.spiralDensity);
        gl.uniform1f(this.cu.u_spiralGlow, overlays.spiralGlow);
        gl.uniform1f(this.cu.u_spiralArms, overlays.spiralArms);
        gl.uniform1f(this.cu.u_spiralSpeed, overlays.spiralSpeed);
        gl.uniform1f(this.cu.u_spiralRadius, overlays.spiralRadius);

        gl.bindVertexArray(this.fsQuadVAO);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
}
