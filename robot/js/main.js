import { hslToRgb } from "./core/color.js";
import { createInitialSceneState, cloneValue } from "./core/state.js";
import { createStore } from "./core/store.js";
import { WebGLRenderer } from "./rendering/renderer.js";
import { DomeModel } from "./simulation/dome.js";
import {
    EmotionController,
    getDefaultEmotionId,
    getEmotionPreset,
    getEmotionSwatches,
} from "./simulation/emotions.js";
import { ParticleSystem } from "./simulation/particles.js";
import { ControlPanel } from "./ui/controls.js";

const root = document.getElementById("app");
const canvasShell = document.getElementById("canvas-shell");
const canvas = document.getElementById("robot-canvas");
const editorCanvas = document.getElementById("dome-editor");
const controlPanel = document.getElementById("control-panel");
const overlayToggle = document.getElementById("overlay-toggle");
const fatalError = document.getElementById("fatal-error");
const hudEmotion = document.getElementById("hud-emotion");
const hudFps = document.getElementById("hud-fps");
const hudCounts = document.getElementById("hud-counts");

function showFatal(message) {
    fatalError.hidden = false;
    fatalError.textContent = message;
}

function applyDisplaySize(canvasElement, width, height) {
    canvasElement.style.width = `${width}px`;
    canvasElement.style.height = `${height}px`;
}

function main() {
    const defaultEmotionId = getDefaultEmotionId();
    const defaultPreset = getEmotionPreset(defaultEmotionId);
    const store = createStore(createInitialSceneState(defaultPreset.controls, defaultEmotionId));
    const dome = new DomeModel();
    dome.attachEditorCanvas(editorCanvas);

    let renderer;
    try {
        renderer = new WebGLRenderer(canvas);
    } catch (error) {
        showFatal(`${error.message} Please open this page in a current version of Chrome, Edge, Firefox, or Safari with hardware acceleration enabled.`);
        return;
    }

    const particles = new ParticleSystem();
    const emotionController = new EmotionController(defaultPreset.controls, defaultEmotionId);
    const controls = new ControlPanel({
        root,
        container: controlPanel,
        overlayToggle,
        store,
        emotions: getEmotionSwatches(),
        onEmotionSelect: (emotionId) => {
            const preset = getEmotionPreset(emotionId);
            store.mutate((state) => {
                state.ui.selectedEmotionId = emotionId;
                state.controls.star = cloneValue(preset.controls.star);
                state.controls.blob = cloneValue(preset.controls.blob);
                state.controls.movement = cloneValue(preset.controls.movement);
                state.controls.bloom = cloneValue(preset.controls.bloom);
            }, "emotion");
        },
    });
    controls.mount();

    let lastTime = performance.now();
    let fpsClock = 0;
    let fpsFrames = 0;

    const syncDomeState = (state) => {
        if (dome.shapeId !== state.controls.dome.shapeId) {
            dome.setShape(state.controls.dome.shapeId);
        }
        if (Math.abs(dome.scale - state.controls.dome.scale) > 0.0001) {
            dome.setScale(state.controls.dome.scale);
        }
        dome.setEditMode(state.controls.dome.editMode);
        emotionController.setTargetControls({
            star: state.controls.star,
            blob: state.controls.blob,
            bloom: state.controls.bloom,
            movement: state.controls.movement,
        }, state.ui.selectedEmotionId, state.transition.duration);
    };

    store.subscribe((state) => {
        syncDomeState(state);
    });

    function frame(now) {
        const state = store.getState();
        const dt = Math.min(0.05, (now - lastTime) / 1000);
        lastTime = now;

        const shellBounds = canvasShell.getBoundingClientRect();
        const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
        const sizing = renderer.resize(shellBounds.width, shellBounds.height, pixelRatio, state.runtime.maintainAspectRatio);
        applyDisplaySize(editorCanvas, sizing.displayWidth, sizing.displayHeight);
        dome.resize(sizing.frameWidth, sizing.frameHeight);

        const dirtyMask = dome.getMaskIfDirty();
        if (dirtyMask) {
            renderer.uploadMask(dirtyMask);
        }

        const liveControls = emotionController.update(dt);
        const payload = particles.update(dt, liveControls, {
            dome,
            emotionId: state.ui.selectedEmotionId,
            transitionDuration: state.transition.duration,
            layerEmotions: state.transition.layerEmotions,
            explicitStarDensityNormalization: state.transition.explicitStarDensityNormalization,
        });
        renderer.uploadParticles(payload);

        renderer.render({
            time: now / 1000,
            controls: liveControls,
            dome: dome.getCompositeInfo(),
            reflection: {
                specular: state.controls.reflection.specular,
                fresnel: {
                    ...state.controls.reflection.fresnel,
                    rgb: hslToRgb(
                        state.controls.reflection.fresnel.color.h,
                        state.controls.reflection.fresnel.color.s,
                        state.controls.reflection.fresnel.color.l,
                    ),
                },
            },
            overlays: state.controls.overlays,
        });

        dome.renderEditor();

        fpsClock += dt;
        fpsFrames += 1;
        if (fpsClock >= 0.5) {
            const fps = Math.round(fpsFrames / fpsClock);
            fpsFrames = 0;
            fpsClock = 0;
            hudFps.textContent = `${fps} fps`;
            hudCounts.textContent = `${payload.starCount} stars / ${payload.blobCount} blobs`;
            hudEmotion.textContent = getEmotionPreset(state.ui.selectedEmotionId).label;
        }

        requestAnimationFrame(frame);
    }

    requestAnimationFrame(frame);
}

main();