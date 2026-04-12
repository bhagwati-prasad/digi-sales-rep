import { hslToRgb } from "../../../robot/js/core/color.js";
import { cloneValue, DEFAULT_OVERLAYS, DEFAULT_REFLECTION } from "../../../robot/js/core/state.js";
import { WebGLRenderer } from "../../../robot/js/rendering/renderer.js";
import { DomeModel } from "../../../robot/js/simulation/dome.js";
import { ParticleSystem } from "../../../robot/js/simulation/particles.js";
import { EmotionControllerLite } from "./emotion-controller-lite.js";

const STYLE_ID = "robot-widget-inline-style";
const DEFAULT_SIZE = 75;
const MIN_SIZE = 48;
const MAX_SIZE = 220;

function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
}

function isObject(value) {
    return !!value && typeof value === "object" && !Array.isArray(value);
}

function deepMerge(baseValue, patchValue) {
    if (!isObject(baseValue) || !isObject(patchValue)) {
        if (patchValue === undefined) {
            return baseValue;
        }
        return patchValue;
    }

    const merged = { ...baseValue };
    for (const [key, patchEntry] of Object.entries(patchValue)) {
        const baseEntry = merged[key];
        if (isObject(baseEntry) && isObject(patchEntry)) {
            merged[key] = deepMerge(baseEntry, patchEntry);
            continue;
        }
        merged[key] = patchEntry;
    }

    return merged;
}

function sanitizeSize(value) {
    const rounded = Number.isFinite(value) ? Math.round(value) : DEFAULT_SIZE;
    return clamp(rounded, MIN_SIZE, MAX_SIZE);
}

function ensureStyle() {
    if (document.getElementById(STYLE_ID)) {
        return;
    }

    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = `
        .robot-widget {
            position: relative;
            display: inline-block;
            overflow: hidden;
            border-radius: 50%;
            contain: layout style paint;
            box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);
            background: radial-gradient(circle at 36% 28%, rgba(90, 140, 220, 0.22), rgba(2, 6, 12, 0.95));
            user-select: none;
        }

        .robot-widget-canvas {
            width: 100%;
            height: 100%;
            display: block;
        }

        .robot-widget-ui {
            position: absolute;
            left: 50%;
            bottom: 5px;
            transform: translateX(-50%);
            display: inline-flex;
            gap: 4px;
            z-index: 2;
        }

        .robot-widget-dot {
            width: 9px;
            height: 9px;
            border: 1px solid rgba(255, 255, 255, 0.35);
            border-radius: 999px;
            background: var(--emotion-accent, #7bb2ff);
            opacity: 0.62;
            padding: 0;
            cursor: pointer;
            transition: transform 120ms ease, opacity 120ms ease, box-shadow 120ms ease;
        }

        .robot-widget-dot:hover {
            opacity: 0.9;
            transform: translateY(-1px) scale(1.08);
        }

        .robot-widget-dot.is-active {
            opacity: 1;
            box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.45);
            transform: scale(1.12);
        }
    `;
    document.head.appendChild(style);
}

function normalizeEmotionList(emotions) {
    if (!Array.isArray(emotions) || emotions.length === 0) {
        throw new Error("Robot widget needs at least one emotion preset.");
    }

    const byId = new Map();
    for (const emotion of emotions) {
        if (!emotion || typeof emotion.id !== "string" || !emotion.controls) {
            continue;
        }
        byId.set(emotion.id, {
            id: emotion.id,
            label: emotion.label || emotion.id,
            accent: emotion.accent || "#7bb2ff",
            controls: cloneValue(emotion.controls),
        });
    }

    if (byId.size === 0) {
        throw new Error("No valid emotion presets were provided to the robot widget.");
    }

    return [...byId.values()];
}

function tuneControlsForWidget(controls, densityScale) {
    const tuned = cloneValue(controls);
    const stars = Math.max(120, Math.round(tuned.star.count * densityScale));
    const blobs = Math.max(2, Math.round(tuned.blob.count * (0.3 + densityScale * 0.8)));

    tuned.star.count = stars;
    tuned.blob.count = blobs;
    tuned.star.size = Math.max(2.6, tuned.star.size * 0.58);
    tuned.blob.size = Math.max(16, tuned.blob.size * 0.52);
    tuned.blob.softness = Math.max(1.8, tuned.blob.softness * 0.9);
    tuned.movement.depthLayers = Math.max(2, Math.min(3, Math.round(tuned.movement.depthLayers)));
    tuned.movement.parallaxIntensity = Math.min(1.4, tuned.movement.parallaxIntensity);
    tuned.bloom.intensity = Math.min(1.05, tuned.bloom.intensity);
    tuned.bloom.radius = Math.min(1.2, tuned.bloom.radius);

    return tuned;
}

function createOverlays(overrides) {
    const overlays = cloneValue(DEFAULT_OVERLAYS);
    overlays.scanline.enabled = false;
    overlays.grain.enabled = false;
    overlays.crt.enabled = false;
    overlays.galaxy.enabled = false;

    if (!isObject(overrides)) {
        return overlays;
    }

    return deepMerge(overlays, overrides);
}

function createReflection(overrides) {
    const reflection = cloneValue(DEFAULT_REFLECTION);
    reflection.specular.size = 0.18;
    reflection.specular.intensity = 0.4;
    reflection.fresnel.width = 0.14;
    reflection.fresnel.intensity = 0.34;

    if (!isObject(overrides)) {
        return reflection;
    }

    return deepMerge(reflection, overrides);
}

export class RobotWidget {
    constructor(options) {
        if (!options || !options.container || options.container.nodeType !== 1) {
            throw new Error("RobotWidget requires a target container element.");
        }

        ensureStyle();

        this.container = options.container;
        this.size = sanitizeSize(options.size ?? DEFAULT_SIZE);
        this.pixelRatioCap = clamp(options.pixelRatioCap ?? 1.5, 1, 2);
        this.transitionDuration = clamp(options.transitionDuration ?? 0.9, 0.1, 3);
        this.densityScale = clamp(options.densityScale ?? 0.24, 0.08, 0.7);
        this.layerEmotions = options.layerEmotions === true;
        this.explicitStarDensityNormalization = options.explicitStarDensityNormalization !== false;
        this.onEmotionChange = typeof options.onEmotionChange === "function" ? options.onEmotionChange : null;

        const normalized = normalizeEmotionList(options.emotions);
        this.emotions = normalized.map((emotion) => ({
            ...emotion,
            controls: tuneControlsForWidget(emotion.controls, this.densityScale),
        }));
        this.emotionById = new Map(this.emotions.map((emotion) => [emotion.id, emotion]));

        const preferredEmotionId = options.defaultEmotionId;
        this.currentEmotionId = this.emotionById.has(preferredEmotionId)
            ? preferredEmotionId
            : this.emotions[0].id;

        this.root = document.createElement("div");
        this.root.className = "robot-widget";

        this.canvas = document.createElement("canvas");
        this.canvas.className = "robot-widget-canvas";
        this.root.appendChild(this.canvas);

        this.uiButtons = [];
        if (options.showUi === true) {
            this.mountUi();
        }

        this.container.textContent = "";
        this.container.appendChild(this.root);

        this.renderer = new WebGLRenderer(this.canvas);
        this.dome = new DomeModel();
        this.particles = new ParticleSystem({ enableStatsLog: false });

        const initialPreset = this.emotionById.get(this.currentEmotionId);
        this.emotionController = new EmotionControllerLite(initialPreset.controls, this.currentEmotionId);
        this.emotionController.snapTo(initialPreset.controls, this.currentEmotionId);

        this.overlays = createOverlays(options.overlays);
        this.reflection = createReflection(options.reflection);
        this.renderReflection = {
            specular: this.reflection.specular,
            fresnel: {
                ...this.reflection.fresnel,
                rgb: hslToRgb(
                    this.reflection.fresnel.color.h,
                    this.reflection.fresnel.color.s,
                    this.reflection.fresnel.color.l,
                ),
            },
        };

        this.pixelRatio = 0;
        this.frameHandle = 0;
        this.autoplayHandle = 0;
        this.running = true;
        this.lastTime = performance.now();

        this.frame = this.frame.bind(this);

        this.applySize(this.size);
        this.updateUiSelection();

        const autoplayMs = Number(options.autoplayMs);
        if (Number.isFinite(autoplayMs) && autoplayMs > 0) {
            this.enableAutoplay(autoplayMs);
        }

        this.frameHandle = requestAnimationFrame(this.frame);
    }

    mountUi() {
        const ui = document.createElement("div");
        ui.className = "robot-widget-ui";

        for (const emotion of this.emotions) {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "robot-widget-dot";
            button.style.setProperty("--emotion-accent", emotion.accent);
            button.title = emotion.label;
            button.setAttribute("aria-label", `Set emotion to ${emotion.label}`);
            button.addEventListener("click", () => {
                this.setEmotion(emotion.id);
            });
            ui.appendChild(button);
            this.uiButtons.push({ id: emotion.id, element: button });
        }

        this.root.appendChild(ui);
    }

    updateUiSelection() {
        for (const button of this.uiButtons) {
            button.element.classList.toggle("is-active", button.id === this.currentEmotionId);
        }
    }

    applySize(nextSize) {
        this.size = sanitizeSize(nextSize);
        this.root.style.width = `${this.size}px`;
        this.root.style.height = `${this.size}px`;

        const pixelRatio = Math.min(window.devicePixelRatio || 1, this.pixelRatioCap);
        this.pixelRatio = pixelRatio;

        const sizing = this.renderer.resize(this.size, this.size, pixelRatio, true);
        this.dome.resize(sizing.frameWidth, sizing.frameHeight);
    }

    setEmotion(emotionId, options = {}) {
        const preset = this.emotionById.get(emotionId);
        if (!preset) {
            return false;
        }

        this.currentEmotionId = emotionId;
        const duration = clamp(options.duration ?? this.transitionDuration, 0.05, 4);

        if (options.immediate) {
            this.emotionController.snapTo(preset.controls, emotionId);
        } else {
            this.emotionController.setTargetControls(preset.controls, emotionId, duration);
        }

        this.updateUiSelection();

        if (this.onEmotionChange) {
            this.onEmotionChange({ id: preset.id, label: preset.label, accent: preset.accent });
        }

        return true;
    }

    nextEmotion() {
        const index = this.emotions.findIndex((emotion) => emotion.id === this.currentEmotionId);
        const nextIndex = (index + 1) % this.emotions.length;
        this.setEmotion(this.emotions[nextIndex].id);
    }

    previousEmotion() {
        const index = this.emotions.findIndex((emotion) => emotion.id === this.currentEmotionId);
        const previousIndex = (index - 1 + this.emotions.length) % this.emotions.length;
        this.setEmotion(this.emotions[previousIndex].id);
    }

    enableAutoplay(intervalMs) {
        this.disableAutoplay();
        const safeMs = Math.max(800, Math.round(intervalMs));
        this.autoplayHandle = window.setInterval(() => {
            this.nextEmotion();
        }, safeMs);
    }

    disableAutoplay() {
        if (!this.autoplayHandle) {
            return;
        }
        clearInterval(this.autoplayHandle);
        this.autoplayHandle = 0;
    }

    getEmotionList() {
        return this.emotions.map((emotion) => ({
            id: emotion.id,
            label: emotion.label,
            accent: emotion.accent,
        }));
    }

    frame(now) {
        if (!this.running) {
            return;
        }

        const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
        this.lastTime = now;

        const currentPixelRatio = Math.min(window.devicePixelRatio || 1, this.pixelRatioCap);
        if (Math.abs(currentPixelRatio - this.pixelRatio) > 0.01) {
            this.applySize(this.size);
        }

        const dirtyMask = this.dome.getMaskIfDirty();
        if (dirtyMask) {
            this.renderer.uploadMask(dirtyMask);
        }

        const liveControls = this.emotionController.update(dt);
        const payload = this.particles.update(dt, liveControls, {
            dome: this.dome,
            emotionId: this.currentEmotionId,
            transitionDuration: this.transitionDuration,
            layerEmotions: this.layerEmotions,
            explicitStarDensityNormalization: this.explicitStarDensityNormalization,
        });
        this.renderer.uploadParticles(payload);

        this.renderer.render({
            time: now / 1000,
            controls: liveControls,
            dome: this.dome.getCompositeInfo(),
            reflection: this.renderReflection,
            overlays: this.overlays,
        });

        this.frameHandle = requestAnimationFrame(this.frame);
    }

    destroy() {
        this.running = false;

        if (this.frameHandle) {
            cancelAnimationFrame(this.frameHandle);
            this.frameHandle = 0;
        }

        this.disableAutoplay();

        this.dome.destroy();
        this.renderer.dispose();

        if (this.root.parentNode) {
            this.root.parentNode.removeChild(this.root);
        }

        this.uiButtons.length = 0;
    }
}
