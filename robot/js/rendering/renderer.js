import {
    blobFrag,
    blobVert,
    brightFrag,
    blurFrag,
    compositeFrag,
    fullscreenVert,
    starFrag,
    starVert,
} from "./shaders.js";

function createShader(gl, type, source, label) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);

    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        const info = gl.getShaderInfoLog(shader) || "Shader compilation failed.";
        gl.deleteShader(shader);
        throw new Error(`${label}: ${info}`);
    }

    return shader;
}

function createProgram(gl, vertexSource, fragmentSource, label) {
    const vertex = createShader(gl, gl.VERTEX_SHADER, vertexSource, `${label} vertex`);
    const fragment = createShader(gl, gl.FRAGMENT_SHADER, fragmentSource, `${label} fragment`);
    const program = gl.createProgram();
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        const info = gl.getProgramInfoLog(program) || "Program linking failed.";
        gl.deleteProgram(program);
        throw new Error(`${label}: ${info}`);
    }

    return program;
}

function createProgramInfo(gl, label, vertexSource, fragmentSource, uniformNames) {
    const program = createProgram(gl, vertexSource, fragmentSource, label);
    const uniforms = {};
    for (const name of uniformNames) {
        uniforms[name] = gl.getUniformLocation(program, name);
    }
    return { program, uniforms };
}

function createTexture(gl, width, height, internalFormat, format, type) {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, width, height, 0, format, type, null);
    return texture;
}

function createRenderTarget(gl, width, height, internalFormat, format, type) {
    const texture = createTexture(gl, width, height, internalFormat, format, type);
    const framebuffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);

    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
        gl.deleteFramebuffer(framebuffer);
        gl.deleteTexture(texture);
        throw new Error("Framebuffer setup failed.");
    }

    return { framebuffer, texture, width, height };
}

export class WebGLRenderer {
    constructor(canvas) {
        const gl = canvas.getContext("webgl2", {
            alpha: true,
            antialias: false,
            depth: false,
            stencil: false,
            premultipliedAlpha: false,
        });

        if (!gl) {
            throw new Error("WebGL2 is required for this experience.");
        }

        this.canvas = canvas;
        this.gl = gl;
        this.maintainAspectRatio = true;
        this.pixelRatio = 1;
        this.displayWidth = 1;
        this.displayHeight = 1;
        this.frameWidth = 1;
        this.frameHeight = 1;
        this.frameWidthHalf = 1;
        this.frameHeightHalf = 1;
        this.floatFboEnabled = !!gl.getExtension("EXT_color_buffer_float");
        this.colorInternalFormat = this.floatFboEnabled ? gl.RGBA16F : gl.RGBA8;
        this.colorType = this.floatFboEnabled ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;
        this.targets = null;
        this.whiteMaskTexture = gl.createTexture();
        this.emptyVao = gl.createVertexArray();
        this.starCount = 0;
        this.blobCount = 0;

        gl.bindTexture(gl.TEXTURE_2D, this.whiteMaskTexture);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));

        this.programs = {
            blob: createProgramInfo(gl, "blob", blobVert, blobFrag, ["u_pixelScale", "u_sizeScale", "u_bloomSpread"]),
            star: createProgramInfo(gl, "star", starVert, starFrag, ["u_sizeScale", "u_haloFalloff", "u_glowGain"]),
            bright: createProgramInfo(gl, "bright", fullscreenVert, brightFrag, ["u_texture", "u_threshold"]),
            blur: createProgramInfo(gl, "blur", fullscreenVert, blurFrag, ["u_texture", "u_direction", "u_texelSize", "u_radius"]),
            composite: createProgramInfo(gl, "composite", fullscreenVert, compositeFrag, [
                "u_scene",
                "u_bloom",
                "u_mask",
                "u_useAnalyticCircle",
                "u_resolution",
                "u_time",
                "u_bloomIntensity",
                "u_domeCenter",
                "u_domeRadius",
                "u_specularPos",
                "u_specularSize",
                "u_specularIntensity",
                "u_fresnelWidth",
                "u_fresnelIntensity",
                "u_fresnelColor",
                "u_scanlineIntensity",
                "u_scanlineSpeed",
                "u_grainIntensity",
                "u_grainSize",
                "u_crtIntensity",
                "u_crtLineWidth",
                "u_galaxyEnabled",
                "u_galaxyAngle",
                "u_galaxyTilt",
                "u_galaxyDensity",
                "u_galaxyGlow",
                "u_galaxyArms",
                "u_galaxySpeed",
                "u_galaxyRadius",
            ]),
        };

        this.buffers = this.createGeometryBuffers();
        this.maskTexture = this.whiteMaskTexture;
    }

    createGeometryBuffers() {
        const gl = this.gl;
        const buffers = {};

        const blobQuad = new Float32Array([
            -1, -1,
            1, -1,
            -1, 1,
            1, 1,
        ]);

        buffers.blobVao = gl.createVertexArray();
        gl.bindVertexArray(buffers.blobVao);

        buffers.blobQuadBuffer = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buffers.blobQuadBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, blobQuad, gl.STATIC_DRAW);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

        buffers.blobInstanceBuffer = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buffers.blobInstanceBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, MAX_BLOB_BUFFER_BYTES, gl.DYNAMIC_DRAW);
        gl.enableVertexAttribArray(1);
        gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 32, 0);
        gl.vertexAttribDivisor(1, 1);
        gl.enableVertexAttribArray(2);
        gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 32, 8);
        gl.vertexAttribDivisor(2, 1);
        gl.enableVertexAttribArray(3);
        gl.vertexAttribPointer(3, 3, gl.FLOAT, false, 32, 12);
        gl.vertexAttribDivisor(3, 1);
        gl.enableVertexAttribArray(4);
        gl.vertexAttribPointer(4, 1, gl.FLOAT, false, 32, 24);
        gl.vertexAttribDivisor(4, 1);
        gl.enableVertexAttribArray(5);
        gl.vertexAttribPointer(5, 1, gl.FLOAT, false, 32, 28);
        gl.vertexAttribDivisor(5, 1);

        buffers.starVao = gl.createVertexArray();
        gl.bindVertexArray(buffers.starVao);
        buffers.starBuffer = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buffers.starBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, MAX_STAR_BUFFER_BYTES, gl.DYNAMIC_DRAW);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 28, 0);
        gl.enableVertexAttribArray(1);
        gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 28, 8);
        gl.enableVertexAttribArray(2);
        gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 28, 12);
        gl.enableVertexAttribArray(3);
        gl.vertexAttribPointer(3, 1, gl.FLOAT, false, 28, 24);

        gl.bindVertexArray(null);
        gl.bindBuffer(gl.ARRAY_BUFFER, null);

        return buffers;
    }

    resize(containerWidth, containerHeight, pixelRatio, maintainAspectRatio = true) {
        this.maintainAspectRatio = maintainAspectRatio;
        this.pixelRatio = pixelRatio;

        let displayWidth = Math.max(1, Math.floor(containerWidth));
        let displayHeight = Math.max(1, Math.floor(containerHeight));
        if (maintainAspectRatio) {
            const squareSize = Math.max(1, Math.floor(Math.min(displayWidth, displayHeight)));
            displayWidth = squareSize;
            displayHeight = squareSize;
        }

        const frameWidth = Math.max(1, Math.floor(displayWidth * pixelRatio));
        const frameHeight = Math.max(1, Math.floor(displayHeight * pixelRatio));
        if (frameWidth === this.frameWidth && frameHeight === this.frameHeight) {
            return {
                displayWidth,
                displayHeight,
                frameWidth,
                frameHeight,
            };
        }

        this.displayWidth = displayWidth;
        this.displayHeight = displayHeight;
        this.frameWidth = frameWidth;
        this.frameHeight = frameHeight;
        this.frameWidthHalf = Math.max(1, Math.floor(frameWidth * 0.5));
        this.frameHeightHalf = Math.max(1, Math.floor(frameHeight * 0.5));

        this.canvas.style.width = `${displayWidth}px`;
        this.canvas.style.height = `${displayHeight}px`;
        this.canvas.width = frameWidth;
        this.canvas.height = frameHeight;

        this.recreateTargets();
        return {
            displayWidth,
            displayHeight,
            frameWidth,
            frameHeight,
        };
    }

    recreateTargets() {
        const gl = this.gl;
        if (this.targets) {
            for (const target of Object.values(this.targets)) {
                gl.deleteFramebuffer(target.framebuffer);
                gl.deleteTexture(target.texture);
            }
        }

        this.targets = {
            scene: createRenderTarget(gl, this.frameWidth, this.frameHeight, this.colorInternalFormat, gl.RGBA, this.colorType),
            bright: createRenderTarget(gl, this.frameWidthHalf, this.frameHeightHalf, this.colorInternalFormat, gl.RGBA, this.colorType),
            blurA: createRenderTarget(gl, this.frameWidthHalf, this.frameHeightHalf, this.colorInternalFormat, gl.RGBA, this.colorType),
            blurB: createRenderTarget(gl, this.frameWidthHalf, this.frameHeightHalf, this.colorInternalFormat, gl.RGBA, this.colorType),
        };
    }

    uploadMask(maskCanvas) {
        const gl = this.gl;
        if (this.maskTexture === this.whiteMaskTexture) {
            this.maskTexture = gl.createTexture();
            gl.bindTexture(gl.TEXTURE_2D, this.maskTexture);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        }

        gl.bindTexture(gl.TEXTURE_2D, this.maskTexture);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, maskCanvas);
    }

    uploadParticles(payload) {
        const gl = this.gl;
        this.starCount = payload.starCount;
        this.blobCount = payload.blobCount;

        gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.starBuffer);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, payload.starData.subarray(0, this.starCount * 7));

        gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.blobInstanceBuffer);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, payload.blobData.subarray(0, this.blobCount * 8));
        gl.bindBuffer(gl.ARRAY_BUFFER, null);
    }

    render(frame) {
        if (!this.targets) {
            return;
        }

        const gl = this.gl;
        const pixelScaleX = 2 / this.frameWidth;
        const pixelScaleY = 2 / this.frameHeight;
        const sizeScale = this.pixelRatio;
        const starBloomNorm = Math.min(1, frame.controls.star.bloomRadius / 30);
        const blobBloomNorm = Math.min(1, frame.controls.blob.bloomRadius / 60);

        gl.disable(gl.DEPTH_TEST);
        gl.disable(gl.CULL_FACE);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE);

        gl.bindFramebuffer(gl.FRAMEBUFFER, this.targets.scene.framebuffer);
        gl.viewport(0, 0, this.frameWidth, this.frameHeight);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);

        if (this.blobCount > 0) {
            const blob = this.programs.blob;
            gl.useProgram(blob.program);
            gl.uniform2f(blob.uniforms.u_pixelScale, pixelScaleX, pixelScaleY);
            gl.uniform1f(blob.uniforms.u_sizeScale, sizeScale);
            gl.uniform1f(blob.uniforms.u_bloomSpread, blobBloomNorm);
            gl.bindVertexArray(this.buffers.blobVao);
            gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.blobCount);
        }

        if (this.starCount > 0) {
            const star = this.programs.star;
            gl.useProgram(star.program);
            gl.uniform1f(star.uniforms.u_sizeScale, sizeScale);
            gl.uniform1f(star.uniforms.u_haloFalloff, 5.2 - starBloomNorm * 3.4);
            gl.uniform1f(star.uniforms.u_glowGain, 0.65 + starBloomNorm * 1.05);
            gl.bindVertexArray(this.buffers.starVao);
            gl.drawArrays(gl.POINTS, 0, this.starCount);
        }

        gl.disable(gl.BLEND);

        const bright = this.programs.bright;
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.targets.bright.framebuffer);
        gl.viewport(0, 0, this.frameWidthHalf, this.frameHeightHalf);
        gl.useProgram(bright.program);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.targets.scene.texture);
        gl.uniform1i(bright.uniforms.u_texture, 0);
        gl.uniform1f(bright.uniforms.u_threshold, frame.controls.bloom.threshold);
        this.drawFullscreen();

        const blur = this.programs.blur;
        gl.useProgram(blur.program);
        gl.uniform1i(blur.uniforms.u_texture, 0);
        gl.uniform2f(blur.uniforms.u_texelSize, 1 / this.frameWidthHalf, 1 / this.frameHeightHalf);
        const effectiveBloomRadius = Math.max(
            0.2,
            frame.controls.bloom.radius * (0.82 + starBloomNorm * 0.28 + blobBloomNorm * 0.24),
        );
        gl.uniform1f(blur.uniforms.u_radius, effectiveBloomRadius);

        gl.bindFramebuffer(gl.FRAMEBUFFER, this.targets.blurA.framebuffer);
        gl.viewport(0, 0, this.frameWidthHalf, this.frameHeightHalf);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.targets.bright.texture);
        gl.uniform2f(blur.uniforms.u_direction, 1, 0);
        this.drawFullscreen();

        gl.bindFramebuffer(gl.FRAMEBUFFER, this.targets.blurB.framebuffer);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.targets.blurA.texture);
        gl.uniform2f(blur.uniforms.u_direction, 0, 1);
        this.drawFullscreen();

        const composite = this.programs.composite;
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, this.frameWidth, this.frameHeight);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.useProgram(composite.program);

        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.targets.scene.texture);
        gl.uniform1i(composite.uniforms.u_scene, 0);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, this.targets.blurB.texture);
        gl.uniform1i(composite.uniforms.u_bloom, 1);
        gl.activeTexture(gl.TEXTURE2);
        gl.bindTexture(gl.TEXTURE_2D, this.maskTexture);
        gl.uniform1i(composite.uniforms.u_mask, 2);

        gl.uniform2f(composite.uniforms.u_resolution, this.frameWidth, this.frameHeight);
        gl.uniform1f(composite.uniforms.u_time, frame.time);
        gl.uniform1f(composite.uniforms.u_bloomIntensity, frame.controls.bloom.intensity);
        gl.uniform1f(composite.uniforms.u_useAnalyticCircle, frame.dome.useAnalyticCircle ? 1 : 0);
        gl.uniform2f(composite.uniforms.u_domeCenter, frame.dome.center[0], frame.dome.center[1]);
        gl.uniform1f(composite.uniforms.u_domeRadius, frame.dome.radius);
        gl.uniform2f(composite.uniforms.u_specularPos, frame.reflection.specular.x, frame.reflection.specular.y);
        gl.uniform1f(composite.uniforms.u_specularSize, frame.reflection.specular.size);
        gl.uniform1f(composite.uniforms.u_specularIntensity, frame.reflection.specular.intensity);
        gl.uniform1f(composite.uniforms.u_fresnelWidth, frame.reflection.fresnel.width);
        gl.uniform1f(composite.uniforms.u_fresnelIntensity, frame.reflection.fresnel.intensity);
        gl.uniform3f(
            composite.uniforms.u_fresnelColor,
            frame.reflection.fresnel.rgb[0],
            frame.reflection.fresnel.rgb[1],
            frame.reflection.fresnel.rgb[2],
        );
        gl.uniform1f(composite.uniforms.u_scanlineIntensity, frame.overlays.scanline.enabled ? frame.overlays.scanline.intensity : 0);
        gl.uniform1f(composite.uniforms.u_scanlineSpeed, frame.overlays.scanline.speed);
        gl.uniform1f(composite.uniforms.u_grainIntensity, frame.overlays.grain.enabled ? frame.overlays.grain.intensity : 0);
        gl.uniform1f(composite.uniforms.u_grainSize, frame.overlays.grain.size);
        gl.uniform1f(composite.uniforms.u_crtIntensity, frame.overlays.crt.enabled ? frame.overlays.crt.intensity : 0);
        gl.uniform1f(composite.uniforms.u_crtLineWidth, frame.overlays.crt.lineWidth);
        gl.uniform1f(composite.uniforms.u_galaxyEnabled, frame.overlays.galaxy.enabled ? 1 : 0);
        gl.uniform1f(composite.uniforms.u_galaxyAngle, frame.overlays.galaxy.angle);
        gl.uniform1f(composite.uniforms.u_galaxyTilt, frame.overlays.galaxy.tilt);
        gl.uniform1f(composite.uniforms.u_galaxyDensity, frame.overlays.galaxy.density);
        gl.uniform1f(composite.uniforms.u_galaxyGlow, frame.overlays.galaxy.glow);
        gl.uniform1f(composite.uniforms.u_galaxyArms, frame.overlays.galaxy.arms);
        gl.uniform1f(composite.uniforms.u_galaxySpeed, frame.overlays.galaxy.speed);
        gl.uniform1f(composite.uniforms.u_galaxyRadius, frame.overlays.galaxy.radius);
        this.drawFullscreen();

        gl.bindVertexArray(null);
    }

    dispose() {
        const gl = this.gl;

        if (this.targets) {
            for (const target of Object.values(this.targets)) {
                gl.deleteFramebuffer(target.framebuffer);
                gl.deleteTexture(target.texture);
            }
            this.targets = null;
        }

        for (const programInfo of Object.values(this.programs)) {
            gl.deleteProgram(programInfo.program);
        }

        gl.deleteBuffer(this.buffers.blobQuadBuffer);
        gl.deleteBuffer(this.buffers.blobInstanceBuffer);
        gl.deleteBuffer(this.buffers.starBuffer);
        gl.deleteVertexArray(this.buffers.blobVao);
        gl.deleteVertexArray(this.buffers.starVao);
        gl.deleteVertexArray(this.emptyVao);

        if (this.maskTexture && this.maskTexture !== this.whiteMaskTexture) {
            gl.deleteTexture(this.maskTexture);
        }
        if (this.whiteMaskTexture) {
            gl.deleteTexture(this.whiteMaskTexture);
        }

        this.maskTexture = null;
        this.whiteMaskTexture = null;
    }

    drawFullscreen() {
        const gl = this.gl;
        gl.bindVertexArray(this.emptyVao);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
}

const MAX_STAR_BUFFER_BYTES = 5000 * 7 * 4;
const MAX_BLOB_BUFFER_BYTES = 200 * 8 * 4;