import { RobotWidget } from "./runtime.js";
import { DEFAULT_WIDGET_EMOTION_ID, WIDGET_EMOTIONS } from "../generated/emotions.generated.js";
import { WIDGET_BUILD_DEFAULTS } from "../generated/widget-config.generated.js";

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

function getGeneratedDefaults() {
    const widgetOptions = isObject(WIDGET_BUILD_DEFAULTS?.widgetOptions)
        ? WIDGET_BUILD_DEFAULTS.widgetOptions
        : {};
    const defaultEmotionId = typeof WIDGET_BUILD_DEFAULTS?.defaultEmotionId === "string"
        ? WIDGET_BUILD_DEFAULTS.defaultEmotionId
        : DEFAULT_WIDGET_EMOTION_ID;

    return {
        defaultEmotionId,
        widgetOptions,
    };
}

function resolveTarget(target) {
    if (target && target.nodeType === 1) {
        return target;
    }

    if (typeof target === "string") {
        const element = document.querySelector(target);
        if (element) {
            return element;
        }
    }

    throw new Error("RobotEmotionWidget target must be an existing element or selector.");
}

export function getEmotionList() {
    return WIDGET_EMOTIONS.map((emotion) => ({
        id: emotion.id,
        label: emotion.label,
        accent: emotion.accent,
    }));
}

function resolveEmotionSelection(inputEmotions) {
    if (!Array.isArray(inputEmotions) || inputEmotions.length === 0) {
        return WIDGET_EMOTIONS;
    }

    const byId = new Map(WIDGET_EMOTIONS.map((emotion) => [emotion.id, emotion]));
    const resolved = [];

    for (const emotion of inputEmotions) {
        if (typeof emotion === "string") {
            const preset = byId.get(emotion);
            if (preset) {
                resolved.push(preset);
            }
            continue;
        }

        if (!emotion || typeof emotion.id !== "string") {
            continue;
        }

        if (emotion.controls) {
            resolved.push(emotion);
            continue;
        }

        const preset = byId.get(emotion.id);
        if (preset) {
            resolved.push({
                ...preset,
                label: emotion.label || preset.label,
                accent: emotion.accent || preset.accent,
            });
        }
    }

    return resolved.length > 0 ? resolved : WIDGET_EMOTIONS;
}

export function create(options = {}) {
    const generatedDefaults = getGeneratedDefaults();
    const mergedOptions = deepMerge(generatedDefaults.widgetOptions, options);
    const container = resolveTarget(mergedOptions.target ?? mergedOptions.container);
    const emotions = resolveEmotionSelection(mergedOptions.emotions);
    const defaultEmotionId = mergedOptions.defaultEmotionId
        ?? generatedDefaults.defaultEmotionId
        ?? DEFAULT_WIDGET_EMOTION_ID;

    return new RobotWidget({
        ...mergedOptions,
        container,
        defaultEmotionId,
        emotions,
    });
}

export function mount(target, options = {}) {
    return create({ ...options, target });
}

const api = {
    version: "0.1.0",
    create,
    mount,
    getEmotionList,
};

if (typeof window !== "undefined") {
    window.RobotEmotionWidget = api;
}

export { RobotWidget, WIDGET_EMOTIONS };
export default api;
