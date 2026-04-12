import { damp } from "../../../robot/js/core/math.js";

const PATH_KEYS = [
    "brownian",
    "lissajous",
    "orbital",
    "scan",
    "erratic",
    "downward",
    "pulse",
    "converge",
    "infinity",
    "toroid",
    "spring",
    "cylindrical",
    "helix",
    "vortex",
    "rose",
    "lorenz",
    "atom",
    "fibonacci",
    "cascade",
    "mobius",
    "ripple",
    "pendulum",
    "trefoil",
    "intenseFocus",
    "standby",
];

function cloneValue(value) {
    if (typeof structuredClone === "function") {
        return structuredClone(value);
    }
    return JSON.parse(JSON.stringify(value));
}

function eachPathWeight(value = 0) {
    return Object.fromEntries(PATH_KEYS.map((pathKey) => [pathKey, value]));
}

function ensurePathWeights(weights) {
    return { ...eachPathWeight(0), ...weights };
}

function normalizeControls(controls) {
    const normalized = cloneValue(controls);
    normalized.movement.pathWeights = ensurePathWeights(normalized.movement.pathWeights);
    return normalized;
}

function deepDamp(target, source, smoothing, dt) {
    for (const key of Object.keys(source)) {
        const sourceValue = source[key];
        const targetValue = target[key];

        if (typeof sourceValue === "number") {
            target[key] = damp(targetValue ?? sourceValue, sourceValue, smoothing, dt);
            continue;
        }

        if (sourceValue && typeof sourceValue === "object" && !Array.isArray(sourceValue)) {
            if (!targetValue || typeof targetValue !== "object") {
                target[key] = cloneValue(sourceValue);
            } else {
                deepDamp(targetValue, sourceValue, smoothing, dt);
            }
            continue;
        }

        target[key] = sourceValue;
    }
}

export class EmotionControllerLite {
    constructor(initialControls, initialEmotionId) {
        this.liveControls = normalizeControls(initialControls);
        this.targetControls = normalizeControls(initialControls);
        this.currentEmotionId = initialEmotionId;
        this.time = 0;
        this.duration = 1;
    }

    setTargetControls(nextControls, emotionId, duration = 1) {
        this.targetControls = normalizeControls(nextControls);
        this.currentEmotionId = emotionId;
        this.duration = duration;
    }

    snapTo(nextControls, emotionId) {
        this.liveControls = normalizeControls(nextControls);
        this.targetControls = normalizeControls(nextControls);
        this.currentEmotionId = emotionId;
    }

    update(dt) {
        this.time += dt;
        const smoothing = Math.max(2.5, 7.5 / Math.max(0.08, this.duration));
        deepDamp(this.liveControls, this.targetControls, smoothing, dt);

        if (this.currentEmotionId === "betrayal") {
            const pulse = 0.5 + 0.5 * Math.sin(this.time * 5.4);
            this.liveControls.star.color.h = 4 + pulse * 208;
            this.liveControls.blob.color.h = 222 - pulse * 198;
        }

        if (this.currentEmotionId === "sleep") {
            const breath = 0.5 + 0.5 * Math.sin(this.time * 0.6);
            this.liveControls.blob.opacity *= 0.82 + breath * 0.18;
        }

        return this.liveControls;
    }

    getLiveControls() {
        return this.liveControls;
    }
}
