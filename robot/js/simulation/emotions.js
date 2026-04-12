import { hslToHex } from "../core/color.js";
import { cloneValue } from "../core/state.js";
import { damp } from "../core/math.js";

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

export const BASE_CONTROLS = {
    star: {
        count: 4200,
        size: 10,
        opacity: 0.84,
        twinkleRate: 1.5,
        speed: 0.85,
        bloomRadius: 6,
        color: {
            h: 220,
            s: 42,
            l: 84,
        },
    },
    blob: {
        count: 8,
        size: 46,
        opacity: 0.68,
        softness: 4,
        speed: 0.52,
        bloomRadius: 9,
        color: {
            h: 220,
            s: 52,
            l: 58,
        },
    },
    bloom: {
        threshold: 0.56,
        intensity: 0.88,
        radius: 1.05,
    },
    movement: {
        speed: 0.38,
        centerBias: 0.65,
        depthLayers: 3,
        parallaxIntensity: 2.6,
        jitter: 0.18,
        pulseFrequency: 1,
        convergeStrength: 0.54,
        convergeTargetY: -0.08,
        lissajousA: 3,
        lissajousB: 2,
        lissajousDelta: 1.57,
        orbitalRadius: 0.56,
        scanAngle: 0,
        infinityThickness: 0.12,
        toroidRadius: 0.48,
        toroidTubeRadius: 0.18,
        toroidSphereRadius: 0.18,
        springRadius: 0.32,
        springPitch: 1.4,
        springSpeed: 0.72,
        cylindricalRadius: 0.32,
        cylindricalPitch: 1.4,
        cylindricalSpeed: 0.72,
        helixRadius: 0.32,
        helixPitch: 1.72,
        helixSpeed: 0.86,
        helixWave: 0.16,
        vortexTightness: 0.56,
        vortexSpeed: 0.72,
        rosePetals: 5,
        lorenzScale: 0.22,
        atomOrbits: 4,
        fibonacciTurns: 1.6,
        cascadeStreams: 5,
        mobiusTwist: 0.5,
        mobiusVolume: 10,
        rippleFreq: 0.8,
        rippleRings: 4,
        pendulumDrift: 0.24,
        trefoilScale: 0.22,
        focusPull: 0.7,
        pulsarJetWidth: 0.1,
        pulsarRotation: 0.26,
        pulsarJetSpeed: 1,
        flicker: 0.04,
        pathWeights: {
            brownian: 1,
            lissajous: 0,
            orbital: 0,
            scan: 0,
            erratic: 0,
            downward: 0,
            pulse: 0,
            converge: 0,
            infinity: 0,
            toroid: 0,
            spring: 0,
            cylindrical: 0,
            helix: 0,
            vortex: 0,
            rose: 0,
            lorenz: 0,
            atom: 0,
            fibonacci: 0,
            cascade: 0,
            mobius: 0,
            ripple: 0,
            pendulum: 0,
            trefoil: 0,
            intenseFocus: 0,
            standby: 0,
        },
    },
};

function mergeDeep(base, patch) {
    const output = Array.isArray(base) ? [...base] : { ...base };
    for (const [key, value] of Object.entries(patch)) {
        if (value && typeof value === "object" && !Array.isArray(value)) {
            output[key] = mergeDeep(base[key] ?? {}, value);
        } else {
            output[key] = value;
        }
    }
    return output;
}

function createPreset(id, label, accent, patch) {
    return {
        id,
        label,
        accent,
        controls: mergeDeep(BASE_CONTROLS, patch),
    };
}

export const EMOTION_PRESETS = [
    createPreset("calm", "Calm", "#7bb2ff", {
        movement: { speed: 0.28, pathWeights: { brownian: 1 }, flicker: 0.02 },
    }),
    createPreset("thinking", "Thinking", "#8b78ef", {
        star: { count: 4380, color: { h: 238, s: 48, l: 82 } },
        blob: { count: 10, color: { h: 212, s: 56, l: 58 } },
        movement: { speed: 0.46, pathWeights: { orbital: 0.8, brownian: 0.2 }, orbitalRadius: 0.52 },
    }),
    createPreset("curious", "Curious", "#5dccff", {
        star: { count: 4450, twinkleRate: 1.8, color: { h: 205, s: 68, l: 82 } },
        blob: { count: 9, size: 42, color: { h: 200, s: 60, l: 61 } },
        movement: { speed: 0.42, pathWeights: { brownian: 0.75, orbital: 0.25 } },
    }),
    createPreset("speak", "Speak", "#8dbfff", {
        star: { count: 4520, opacity: 0.9 },
        blob: { count: 11, opacity: 0.73 },
        movement: { speed: 0.52, pulseFrequency: 2.5, pathWeights: { pulse: 0.88, brownian: 0.12 } },
    }),
    createPreset("scan", "Scan", "#4fe8af", {
        star: { count: 4580, color: { h: 162, s: 58, l: 78 } },
        blob: { color: { h: 172, s: 58, l: 56 } },
        movement: { speed: 0.5, scanAngle: 0.16, pathWeights: { scan: 0.85, brownian: 0.15 } },
    }),
    createPreset("confusion", "Confusion", "#f6bd58", {
        star: { count: 4620, twinkleRate: 2.3, color: { h: 42, s: 78, l: 72 } },
        blob: { count: 10, color: { h: 36, s: 70, l: 54 } },
        movement: { speed: 0.72, jitter: 0.4, pathWeights: { erratic: 0.8, brownian: 0.2 } },
    }),
    createPreset("sad", "Sad", "#6d7cc7", {
        star: { count: 3800, opacity: 0.58, color: { h: 229, s: 36, l: 62 } },
        blob: { count: 6, opacity: 0.48, size: 52, color: { h: 246, s: 28, l: 42 } },
        bloom: { intensity: 0.62, radius: 0.88 },
        movement: { speed: 0.18, pathWeights: { downward: 0.76, brownian: 0.24 } },
    }),
    createPreset("charge", "Charge", "#90b3cf", {
        star: { count: 3920, opacity: 0.66, color: { h: 212, s: 32, l: 70 } },
        blob: { count: 7, opacity: 0.6, color: { h: 28, s: 64, l: 52 } },
        movement: { speed: 0.22, pulseFrequency: 0.38, pathWeights: { pulse: 0.75, brownian: 0.25 } },
    }),
    createPreset("sleep", "Sleep", "#566c8b", {
        star: { count: 3500, opacity: 0.34, twinkleRate: 0.5, size: 8, color: { h: 216, s: 24, l: 52 } },
        blob: { count: 4, size: 56, opacity: 0.3, color: { h: 220, s: 20, l: 36 } },
        bloom: { intensity: 0.45, radius: 0.72 },
        movement: { speed: 0.12, pulseFrequency: 0.22, pathWeights: { pulse: 0.7, downward: 0.3 } },
    }),
    createPreset("angry", "Angry", "#ff724f", {
        star: { count: 4760, twinkleRate: 2.4, opacity: 0.94, color: { h: 12, s: 92, l: 72 } },
        blob: { count: 14, size: 54, softness: 3.2, opacity: 0.76, color: { h: 18, s: 84, l: 58 } },
        bloom: { threshold: 0.5, intensity: 1.08, radius: 1.26 },
        movement: { speed: 0.92, jitter: 0.32, lissajousA: 5, lissajousB: 4, pathWeights: { lissajous: 1 } },
    }),
    createPreset("threat", "Threat", "#d73f30", {
        star: { count: 4680, opacity: 0.9, color: { h: 3, s: 74, l: 62 } },
        blob: { count: 12, opacity: 0.7, color: { h: 6, s: 72, l: 46 } },
        movement: { speed: 0.84, convergeStrength: 0.92, convergeTargetY: -0.26, pathWeights: { converge: 0.82, erratic: 0.18 } },
    }),
    createPreset("bonding", "Bonding", "#86bcff", {
        star: { count: 4420, color: { h: 220, s: 58, l: 84 } },
        blob: { count: 10, color: { h: 330, s: 44, l: 68 } },
        movement: { speed: 0.34, pulseFrequency: 0.92, pathWeights: { pulse: 0.72, brownian: 0.28 } },
    }),
    createPreset("pain", "Pain", "#ff7f59", {
        star: { count: 4700, twinkleRate: 2.9, color: { h: 14, s: 88, l: 70 } },
        blob: { count: 15, opacity: 0.78, color: { h: 26, s: 92, l: 54 } },
        bloom: { intensity: 1.12, radius: 1.32 },
        movement: { speed: 0.88, jitter: 0.45, flicker: 0.16, pathWeights: { erratic: 0.78, pulse: 0.22 } },
    }),
    createPreset("fear", "Fear", "#f9c16c", {
        star: { count: 4580, twinkleRate: 3.2, color: { h: 38, s: 88, l: 76 } },
        blob: { count: 9, opacity: 0.54, color: { h: 28, s: 72, l: 50 } },
        movement: { speed: 0.8, jitter: 0.5, pathWeights: { erratic: 0.92, brownian: 0.08 } },
    }),
    createPreset("playfulness", "Playful", "#7de8c9", {
        star: { count: 4860, twinkleRate: 2.2, color: { h: 172, s: 72, l: 80 } },
        blob: { count: 13, color: { h: 312, s: 58, l: 62 } },
        movement: { speed: 0.76, jitter: 0.3, pathWeights: { brownian: 0.35, ripple: 0.25, erratic: 0.2, orbital: 0.2 } },
    }),
    createPreset("wonder", "Wonder", "#8af1ff", {
        star: { count: 4700, size: 11.5, color: { h: 189, s: 86, l: 86 } },
        blob: { count: 11, size: 50, color: { h: 198, s: 74, l: 64 } },
        bloom: { intensity: 1.05, radius: 1.22 },
        movement: { speed: 0.5, rippleFreq: 0.72, pathWeights: { ripple: 0.74, brownian: 0.26 } },
    }),
    createPreset("nostalgia", "Nostalgia", "#b893df", {
        star: { count: 3980, color: { h: 274, s: 38, l: 74 } },
        blob: { count: 8, color: { h: 18, s: 38, l: 62 } },
        movement: { speed: 0.26, pathWeights: { ripple: 0.55, brownian: 0.45 } },
    }),
    createPreset("determination", "Determined", "#9ee7ff", {
        star: { count: 4600, color: { h: 198, s: 92, l: 88 } },
        blob: { count: 10, color: { h: 210, s: 72, l: 62 } },
        movement: { speed: 0.58, pulseFrequency: 1.1, convergeStrength: 0.66, convergeTargetY: -0.06, pathWeights: { pulse: 0.62, converge: 0.38 } },
    }),
    createPreset("exhaustion", "Exhausted", "#617594", {
        star: { count: 3600, opacity: 0.38, size: 8.2, color: { h: 215, s: 24, l: 54 } },
        blob: { count: 5, opacity: 0.34, size: 58, color: { h: 214, s: 20, l: 34 } },
        bloom: { intensity: 0.42, radius: 0.7 },
        movement: { speed: 0.14, pathWeights: { downward: 0.52, brownian: 0.48 } },
    }),
    createPreset("focus", "Focus", "#7be0bb", {
        star: { count: 4680, color: { h: 172, s: 58, l: 80 } },
        blob: { count: 9, color: { h: 192, s: 58, l: 56 } },
        movement: { speed: 0.56, focusPull: 0.82, convergeStrength: 0.78, convergeTargetY: 0, pathWeights: { converge: 0.65, brownian: 0.35 } },
    }),
    createPreset("acceptance", "Acceptance", "#a1c8f0", {
        star: { count: 3920, color: { h: 208, s: 42, l: 80 } },
        blob: { count: 7, color: { h: 208, s: 32, l: 56 } },
        movement: { speed: 0.24, pathWeights: { downward: 0.62, brownian: 0.38 } },
    }),
    createPreset("pride", "Pride", "#ffd27a", {
        star: { count: 4880, color: { h: 44, s: 84, l: 80 } },
        blob: { count: 12, color: { h: 36, s: 70, l: 58 } },
        bloom: { intensity: 1.06, radius: 1.24 },
        movement: { speed: 0.64, pathWeights: { ripple: 0.4, orbital: 0.32, brownian: 0.28 } },
    }),
    createPreset("loneliness", "Lonely", "#516b96", {
        star: { count: 3500, opacity: 0.32, size: 7.6, color: { h: 215, s: 30, l: 48 } },
        blob: { count: 1, size: 34, opacity: 0.16, color: { h: 220, s: 18, l: 26 } },
        bloom: { intensity: 0.34, radius: 0.65 },
        movement: { speed: 0.08, pathWeights: { brownian: 1 } },
    }),
    createPreset("protective", "Protective", "#73aaf8", {
        star: { count: 4500, color: { h: 210, s: 76, l: 82 } },
        blob: { count: 11, color: { h: 205, s: 54, l: 58 } },
        movement: { speed: 0.54, pathWeights: { orbital: 0.46, ripple: 0.32, brownian: 0.22 } },
    }),
    createPreset("betrayal", "Betrayal", "#f0677f", {
        star: { count: 4760, twinkleRate: 2.5, color: { h: 5, s: 78, l: 76 } },
        blob: { count: 12, color: { h: 214, s: 58, l: 48 } },
        movement: { speed: 0.88, jitter: 0.38, flicker: 0.12, pathWeights: { erratic: 0.7, lissajous: 0.3 } },
    }),
    createPreset("infinity", "Infinity", "#98abff", {
        star: { count: 5000, size: 10.5, color: { h: 228, s: 66, l: 82 } },
        blob: { count: 9, color: { h: 258, s: 48, l: 58 } },
        movement: { speed: 0.38, infinityThickness: 0.1, pathWeights: { infinity: 0.6, brownian: 0.4 } },
    }),
    createPreset("toroid", "Toroid", "#7fa7ff", {
        star: { count: 5000, color: { h: 205, s: 72, l: 84 } },
        blob: { count: 8, color: { h: 190, s: 54, l: 60 } },
        movement: { speed: 0.52, toroidRadius: 0.5, toroidTubeRadius: 0.15, toroidSphereRadius: 0.18, pathWeights: { toroid: 0.95, brownian: 0.05 } },
    }),
    createPreset("spring", "Spring", "#b3a2ff", {
        star: { count: 5000, color: { h: 250, s: 72, l: 84 } },
        blob: { count: 9, color: { h: 218, s: 52, l: 58 } },
        movement: { speed: 0.62, springRadius: 0.34, springPitch: 1.72, springSpeed: 0.88, pathWeights: { spring: 0.95, brownian: 0.05 } },
    }),
    createPreset("cylindrical", "Cylindrical", "#9ad3ff", {
        star: { count: 5000, color: { h: 204, s: 78, l: 86 } },
        blob: { count: 9, color: { h: 186, s: 56, l: 60 } },
        movement: { speed: 0.44, cylindricalRadius: 0.4, cylindricalPitch: 1.45, cylindricalSpeed: 0.52, pathWeights: { cylindrical: 0.96, brownian: 0.04 } },
    }),
    createPreset("helix", "Helix", "#8ce7ff", {
        star: { count: 5000, color: { h: 196, s: 82, l: 88 } },
        blob: { count: 9, color: { h: 188, s: 58, l: 62 } },
        movement: { speed: 0.5, helixRadius: 0.36, helixPitch: 1.2, helixSpeed: 0.72, helixWave: 0.42, pathWeights: { helix: 0.96, brownian: 0.04 } },
    }),
    createPreset("vortex", "Vortex", "#bf7fff", {
        star: { count: 5000, color: { h: 276, s: 82, l: 80 } },
        blob: { count: 8, color: { h: 292, s: 48, l: 54 } },
        bloom: { intensity: 1.1, radius: 1.22 },
        movement: { speed: 0.64, vortexTightness: 0.64, vortexSpeed: 0.96, pathWeights: { vortex: 0.95, brownian: 0.05 } },
    }),
    createPreset("rose", "Rose", "#ff94c7", {
        star: { count: 5000, color: { h: 332, s: 84, l: 82 } },
        blob: { count: 10, color: { h: 318, s: 64, l: 60 } },
        movement: { speed: 0.44, rosePetals: 6, pathWeights: { rose: 0.95, brownian: 0.05 } },
    }),
    createPreset("lorenz", "Lorenz", "#ff9a61", {
        star: { count: 5000, color: { h: 18, s: 88, l: 78 } },
        blob: { count: 10, color: { h: 10, s: 72, l: 56 } },
        movement: { speed: 0.72, lorenzScale: 0.22, pathWeights: { lorenz: 0.95, brownian: 0.05 } },
    }),
    createPreset("atom", "Atom", "#74eee5", {
        star: { count: 5000, color: { h: 182, s: 76, l: 84 } },
        blob: { count: 8, color: { h: 194, s: 56, l: 58 } },
        movement: { speed: 0.58, atomOrbits: 3, pathWeights: { atom: 0.95, brownian: 0.05 } },
    }),
    createPreset("fibonacci", "Fibonacci", "#c2db7a", {
        star: { count: 5000, color: { h: 84, s: 56, l: 78 } },
        blob: { count: 7, color: { h: 50, s: 48, l: 58 } },
        movement: { speed: 0.34, fibonacciTurns: 1.8, pathWeights: { fibonacci: 0.95, brownian: 0.05 } },
    }),
    createPreset("cascade", "Cascade", "#7a97cd", {
        star: { count: 5000, color: { h: 210, s: 54, l: 80 } },
        blob: { count: 7, color: { h: 208, s: 42, l: 54 } },
        movement: { speed: 0.56, cascadeStreams: 5, pathWeights: { cascade: 0.95, brownian: 0.05 } },
    }),
    createPreset("mobius", "Mobius", "#c191ff", {
        star: { count: 5000, color: { h: 264, s: 72, l: 84 } },
        blob: { count: 8, color: { h: 272, s: 54, l: 58 } },
        movement: { speed: 0.48, mobiusTwist: 0.52, mobiusVolume: 1.4, pathWeights: { mobius: 0.95, brownian: 0.05 } },
    }),
    createPreset("ripple", "Ripple", "#79e6ef", {
        star: { count: 5000, color: { h: 184, s: 72, l: 84 } },
        blob: { count: 8, color: { h: 190, s: 56, l: 60 } },
        movement: { speed: 0.56, rippleFreq: 1.15, rippleRings: 6, pathWeights: { ripple: 0.95, brownian: 0.05 } },
    }),
    createPreset("pendulum", "Pendulum", "#a2b0ed", {
        star: { count: 5000, color: { h: 230, s: 58, l: 82 } },
        blob: { count: 7, color: { h: 246, s: 42, l: 58 } },
        movement: { speed: 0.34, pendulumDrift: 0.34, pathWeights: { pendulum: 0.95, brownian: 0.05 } },
    }),
    createPreset("trefoil", "Trefoil", "#a68dff", {
        star: { count: 5000, color: { h: 252, s: 70, l: 84 } },
        blob: { count: 8, color: { h: 232, s: 48, l: 58 } },
        movement: { speed: 0.46, trefoilScale: 0.22, pathWeights: { trefoil: 0.95, brownian: 0.05 } },
    }),
    createPreset("intenseFocus", "Intense Focus", "#77efd3", {
        star: { count: 4960, size: 9.5, color: { h: 174, s: 74, l: 84 } },
        blob: { count: 6, color: { h: 188, s: 52, l: 56 } },
        bloom: { intensity: 1.02, radius: 1.12 },
        movement: { speed: 0.72, focusPull: 1, pathWeights: { intenseFocus: 1 } },
    }),
    createPreset("standby", "Standby", "#d7ebff", {
        star: { count: 5000, color: { h: 210, s: 42, l: 90 } },
        blob: { count: 5, color: { h: 206, s: 30, l: 60 } },
        bloom: { threshold: 0.48, intensity: 1.18, radius: 1.34 },
        movement: { speed: 0.54, pulsarJetWidth: 0.1, pulsarRotation: 0.22, pulsarJetSpeed: 1.12, flicker: 0.08, pathWeights: { standby: 1 } },
    }),
];

export const EMOTION_BY_ID = Object.fromEntries(EMOTION_PRESETS.map((emotion) => [emotion.id, emotion]));

export function getEmotionPreset(id) {
    return EMOTION_BY_ID[id] ?? EMOTION_PRESETS[0];
}

export function getDefaultEmotionId() {
    return EMOTION_PRESETS[0].id;
}

export function getEmotionSwatches() {
    return EMOTION_PRESETS.map((emotion) => ({
        id: emotion.id,
        label: emotion.label,
        accent: emotion.accent,
        hex: hslToHex(
            emotion.controls.star.color.h,
            emotion.controls.star.color.s,
            emotion.controls.star.color.l,
        ),
    }));
}

function eachPathWeight(value = 0) {
    return Object.fromEntries(PATH_KEYS.map((pathKey) => [pathKey, value]));
}

function ensurePathWeights(weights) {
    return { ...eachPathWeight(0), ...weights };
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

function normalizePresetControls(controls) {
    const normalized = cloneValue(controls);
    normalized.movement.pathWeights = ensurePathWeights(normalized.movement.pathWeights);
    return normalized;
}

export class EmotionController {
    constructor(initialControls, initialEmotionId) {
        this.liveControls = normalizePresetControls(initialControls);
        this.targetControls = normalizePresetControls(initialControls);
        this.currentEmotionId = initialEmotionId;
        this.time = 0;
        this.duration = 1.5;
    }

    setTargetControls(nextControls, emotionId, duration) {
        this.targetControls = normalizePresetControls(nextControls);
        this.currentEmotionId = emotionId;
        this.duration = duration;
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