export const MAX_PARTICLES = {
    stars: 5000,
    blobs: 200,
};

export const LAYOUT_OPTIONS = [
    { id: "sidebar", label: "Split" },
    { id: "bottom", label: "Stack" },
    { id: "overlay", label: "Overlay" },
];

export const DOME_SHAPES = [
    { id: "circle", label: "Circle" },
    { id: "oval", label: "Oval" },
    { id: "teardrop", label: "Teardrop" },
    { id: "egg", label: "Egg" },
    { id: "roundedRect", label: "Rounded Rectangle" },
];

export const DEFAULT_OVERLAYS = {
    scanline: { enabled: false, intensity: 0.3, speed: 0.2 },
    grain: { enabled: false, intensity: 0.28, size: 0.5 },
    crt: { enabled: false, intensity: 0.2, lineWidth: 0.35 },
    galaxy: {
        enabled: false,
        angle: 0.12,
        tilt: 0.8,
        density: 0.42,
        glow: 0.5,
        arms: 4,
        speed: 0.2,
        radius: 0.72,
    },
};

export const DEFAULT_REFLECTION = {
    specular: {
        x: 0.34,
        y: 0.27,
        size: 0.2,
        intensity: 0.46,
    },
    fresnel: {
        width: 0.16,
        intensity: 0.4,
        color: {
            h: 200,
            s: 60,
            l: 72,
        },
    },
};

export function cloneValue(value) {
    if (typeof structuredClone === "function") {
        return structuredClone(value);
    }
    return JSON.parse(JSON.stringify(value));
}

export function createInitialSceneState(baseControls, emotionId) {
    return {
        ui: {
            layoutMode: "sidebar",
            overlayOpen: false,
            selectedEmotionId: emotionId,
            fps: 0,
            counts: {
                stars: 0,
                blobs: 0,
            },
        },
        runtime: {
            maintainAspectRatio: true,
            pixelRatio: 1,
            lastError: "",
        },
        transition: {
            duration: 1.5,
            layerEmotions: false,
            explicitStarDensityNormalization: false,
        },
        controls: {
            dome: {
                shapeId: "circle",
                scale: 1,
                editMode: false,
            },
            star: cloneValue(baseControls.star),
            blob: cloneValue(baseControls.blob),
            movement: cloneValue(baseControls.movement),
            bloom: cloneValue(baseControls.bloom),
            overlays: cloneValue(DEFAULT_OVERLAYS),
            reflection: cloneValue(DEFAULT_REFLECTION),
        },
    };
}