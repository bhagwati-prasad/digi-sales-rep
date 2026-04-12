import { hexToHsl, hslToHex } from "../core/color.js";
import { DOME_SHAPES } from "../core/state.js";

function getPathValue(target, path) {
    return path.split(".").reduce((value, key) => value[key], target);
}

function setPathValue(target, path, nextValue) {
    const segments = path.split(".");
    let cursor = target;
    for (let index = 0; index < segments.length - 1; index += 1) {
        cursor = cursor[segments[index]];
    }
    cursor[segments[segments.length - 1]] = nextValue;
}

function withUnit(value, unit = "") {
    return `${value}${unit}`;
}

export class ControlPanel {
    constructor({ root, container, overlayToggle, store, emotions, onEmotionSelect }) {
        this.root = root;
        this.container = container;
        this.overlayToggle = overlayToggle;
        this.store = store;
        this.emotions = emotions;
        this.onEmotionSelect = onEmotionSelect;
        this.rangeBindings = [];
        this.toggleBindings = [];
        this.selectBindings = [];
        this.colorBindings = [];
        this.unsubscribe = null;
    }

    mount() {
        this.container.innerHTML = this.render();
        this.bindLayoutControls();
        this.bindEmotionButtons();
        this.bindOverlayToggle();
        this.bindInputs();
        this.unsubscribe = this.store.subscribe((state) => this.sync(state));
    }

    destroy() {
        if (this.unsubscribe) {
            this.unsubscribe();
        }
    }

    render() {
        const emotionGrid = this.emotions.map((emotion) => `
            <button class="emotion-btn" type="button" data-emotion="${emotion.id}" style="--emotion-accent: ${emotion.accent}">
                <span>${emotion.label}</span>
            </button>
        `).join("");

        const domeOptions = DOME_SHAPES.map((shape) => `<option value="${shape.id}">${shape.label}</option>`).join("");

        return `
            <div class="panel-scroll">
                <section class="panel-section">
                    <div class="section-head">
                        <div class="section-title-block">
                            <h2 class="section-title">Emotion Matrix</h2>
                            <p class="section-note">Switch between forty presets and smooth them into the live field state.</p>
                        </div>
                        <span class="section-chip">40 presets</span>
                    </div>
                    <div class="emotion-grid">${emotionGrid}</div>
                    ${this.sliderMarkup("transition-duration", "Transition", "0.0s")}
                    ${this.toggleMarkup("layer-emotions", "Layer Emotions", "Keep old path assignments while new particles adopt the next emotion.")}
                    ${this.toggleMarkup("explicit-star-density-normalization", "Explicit Star Normalize", "On emotion change, first spread stars evenly, then flow into the next emotion.")}
                </section>

                <section class="panel-section">
                    <div class="section-head">
                        <div class="section-title-block">
                            <h2 class="section-title">Dome Shape</h2>
                            <p class="section-note">Swap base silhouettes, scale the mask, and edit control points directly on the stage.</p>
                        </div>
                        <span class="section-chip">Bezier</span>
                    </div>
                    <div class="field-group">
                        <div class="field-header">
                            <span class="field-label">Base Shape</span>
                        </div>
                        <select id="dome-shape">${domeOptions}</select>
                    </div>
                    ${this.sliderMarkup("dome-scale", "Scale", "100%")}
                    <button id="dome-edit-mode" class="ghost-btn" type="button">Edit Dome Shape</button>
                    ${this.toggleMarkup("aspect-lock", "Aspect Lock", "Keep the render square so circular domes stay circular.")}
                </section>

                <section class="panel-section">
                    <div class="section-head">
                        <div class="section-title-block">
                            <h2 class="section-title">Stars</h2>
                            <p class="section-note">Density, sparkle, and the visual swatch that drives the star HSL controls.</p>
                        </div>
                        <span class="section-chip">Points</span>
                    </div>
                    ${this.sliderMarkup("star-size", "Size", "0")}
                    ${this.sliderMarkup("star-count", "Density", "0")}
                    ${this.sliderMarkup("star-twinkle", "Twinkle", "0")}
                    ${this.sliderMarkup("star-opacity", "Opacity", "0")}
                    ${this.colorMarkup("star-color")}
                </section>

                <section class="panel-section">
                    <div class="section-head">
                        <div class="section-title-block">
                            <h2 class="section-title">Star Color</h2>
                            <p class="section-note">Hue, saturation, intensity, and bloom contribution for the star field.</p>
                        </div>
                        <span class="section-chip">HSL</span>
                    </div>
                    ${this.sliderMarkup("star-hue", "Hue", "0")}
                    ${this.sliderMarkup("star-saturation", "Saturation", "0")}
                    ${this.sliderMarkup("star-lightness", "Intensity", "0")}
                    ${this.sliderMarkup("star-bloom-radius", "Bloom", "0")}
                </section>

                <section class="panel-section">
                    <div class="section-head">
                        <div class="section-title-block">
                            <h2 class="section-title">Blobs</h2>
                            <p class="section-note">Soft Gaussian clouds that carry body color and emotional mass.</p>
                        </div>
                        <span class="section-chip">Instances</span>
                    </div>
                    ${this.sliderMarkup("blob-size", "Size", "0")}
                    ${this.sliderMarkup("blob-count", "Density", "0")}
                    ${this.sliderMarkup("blob-softness", "Softness", "0")}
                    ${this.sliderMarkup("blob-opacity", "Opacity", "0")}
                    ${this.colorMarkup("blob-color")}
                </section>

                <section class="panel-section">
                    <div class="section-head">
                        <div class="section-title-block">
                            <h2 class="section-title">Blob Color</h2>
                            <p class="section-note">Primary HSL and bloom contribution for the dome glow mass.</p>
                        </div>
                        <span class="section-chip">HSL</span>
                    </div>
                    ${this.sliderMarkup("blob-hue", "Hue", "0")}
                    ${this.sliderMarkup("blob-saturation", "Saturation", "0")}
                    ${this.sliderMarkup("blob-lightness", "Intensity", "0")}
                    ${this.sliderMarkup("blob-bloom-radius", "Bloom", "0")}
                </section>

                <section class="panel-section">
                    <div class="section-head">
                        <div class="section-title-block">
                            <h2 class="section-title">Movement</h2>
                            <p class="section-note">Global motion pacing and depth shaping, plus Mobius strip volume.</p>
                        </div>
                        <span class="section-chip">Field</span>
                    </div>
                    ${this.sliderMarkup("movement-speed", "Speed", "0")}
                    ${this.sliderMarkup("movement-center-bias", "Center Bias", "0")}
                    ${this.sliderMarkup("movement-depth-layers", "Depth Layers", "0")}
                    ${this.sliderMarkup("movement-parallax", "Parallax", "0")}
                    ${this.sliderMarkup("movement-mobius-volume", "Mobius Volume", "0")}
                </section>

                <section class="panel-section">
                    <div class="section-head">
                        <div class="section-title-block">
                            <h2 class="section-title">Bloom</h2>
                            <p class="section-note">Threshold extraction and blur strength for the final composite.</p>
                        </div>
                        <span class="section-chip">Pass</span>
                    </div>
                    ${this.sliderMarkup("bloom-threshold", "Threshold", "0")}
                    ${this.sliderMarkup("bloom-intensity", "Intensity", "0")}
                    ${this.sliderMarkup("bloom-radius", "Radius", "0")}
                </section>

                <section class="panel-section">
                    <div class="section-head">
                        <div class="section-title-block">
                            <h2 class="section-title">Overlays</h2>
                            <p class="section-note">Shader-driven scanlines, grain, CRT phosphor bands, and a spiral galaxy layer.</p>
                        </div>
                        <span class="section-chip">Composite</span>
                    </div>
                    <div class="group-stack">
                        <div class="subgroup">
                            <h3 class="subgroup-title">Scanline Sweep</h3>
                            ${this.toggleMarkup("overlay-scanline", "Enabled", "Animated scanline sweep across the dome.")}
                            ${this.sliderMarkup("overlay-scanline-intensity", "Intensity", "0")}
                            ${this.sliderMarkup("overlay-scanline-speed", "Speed", "0")}
                        </div>
                        <div class="subgroup">
                            <h3 class="subgroup-title">Film Grain</h3>
                            ${this.toggleMarkup("overlay-grain", "Enabled", "Temporal grain layered over the mask.")}
                            ${this.sliderMarkup("overlay-grain-intensity", "Intensity", "0")}
                            ${this.sliderMarkup("overlay-grain-size", "Size", "0")}
                        </div>
                        <div class="subgroup">
                            <h3 class="subgroup-title">CRT Phosphor</h3>
                            ${this.toggleMarkup("overlay-crt", "Enabled", "Thin phosphor bands and channel bias.")}
                            ${this.sliderMarkup("overlay-crt-intensity", "Intensity", "0")}
                            ${this.sliderMarkup("overlay-crt-width", "Line Width", "0")}
                        </div>
                        <div class="subgroup">
                            <h3 class="subgroup-title">Spiral Galaxy</h3>
                            ${this.toggleMarkup("overlay-galaxy", "Enabled", "Procedural galaxy rendered directly in the composite shader.")}
                            ${this.sliderMarkup("overlay-galaxy-angle", "Angle", "0")}
                            ${this.sliderMarkup("overlay-galaxy-tilt", "Tilt", "0")}
                            ${this.sliderMarkup("overlay-galaxy-density", "Density", "0")}
                            ${this.sliderMarkup("overlay-galaxy-glow", "Glow", "0")}
                            ${this.sliderMarkup("overlay-galaxy-arms", "Arms", "0")}
                            ${this.sliderMarkup("overlay-galaxy-speed", "Speed", "0")}
                            ${this.sliderMarkup("overlay-galaxy-radius", "Radius", "0")}
                        </div>
                    </div>
                </section>

                <section class="panel-section">
                    <div class="section-head">
                        <div class="section-title-block">
                            <h2 class="section-title">Reflection</h2>
                            <p class="section-note">Specular highlight placement and Fresnel rim color around the dome edge.</p>
                        </div>
                        <span class="section-chip">Glass</span>
                    </div>
                    <div class="subgroup">
                        <h3 class="subgroup-title">Specular</h3>
                        ${this.sliderMarkup("reflection-specular-x", "X", "0")}
                        ${this.sliderMarkup("reflection-specular-y", "Y", "0")}
                        ${this.sliderMarkup("reflection-specular-size", "Size", "0")}
                        ${this.sliderMarkup("reflection-specular-intensity", "Intensity", "0")}
                    </div>
                    <div class="subgroup">
                        <h3 class="subgroup-title">Fresnel</h3>
                        ${this.sliderMarkup("reflection-fresnel-width", "Width", "0")}
                        ${this.sliderMarkup("reflection-fresnel-intensity", "Intensity", "0")}
                        ${this.colorMarkup("fresnel-color")}
                    </div>
                </section>
            </div>
        `;
    }

    sliderMarkup(id, label, initialValue) {
        return `
            <label class="field-group" for="${id}">
                <div class="field-header">
                    <span class="field-label">${label}</span>
                    <span class="field-value" data-value-for="${id}">${initialValue}</span>
                </div>
                <input id="${id}" type="range">
            </label>
        `;
    }

    toggleMarkup(id, title, detail) {
        return `
            <div class="toggle-row">
                <div class="toggle-copy">
                    <span class="toggle-title">${title}</span>
                    <span class="toggle-detail">${detail}</span>
                </div>
                <button id="${id}" class="toggle-pill" type="button">Off</button>
            </div>
        `;
    }

    colorMarkup(id) {
        return `
            <div class="field-group">
                <div class="field-header">
                    <span class="field-label">Color Picker</span>
                </div>
                <div class="color-row">
                    <input id="${id}-picker" type="color">
                    <input id="${id}-hex" type="text" spellcheck="false" placeholder="#88bbff">
                </div>
            </div>
        `;
    }

    bindLayoutControls() {
        this.root.querySelectorAll(".layout-btn").forEach((button) => {
            button.addEventListener("click", () => {
                const layout = button.dataset.layout;
                this.store.mutate((state) => {
                    state.ui.layoutMode = layout;
                    if (layout !== "overlay") {
                        state.ui.overlayOpen = false;
                    }
                }, "layout");
            });
        });
    }

    bindEmotionButtons() {
        this.container.querySelectorAll("[data-emotion]").forEach((button) => {
            button.addEventListener("click", () => {
                this.onEmotionSelect(button.dataset.emotion);
            });
        });
    }

    bindOverlayToggle() {
        this.overlayToggle.addEventListener("click", () => {
            this.store.mutate((state) => {
                state.ui.overlayOpen = !state.ui.overlayOpen;
            }, "overlay-toggle");
        });
    }

    bindInputs() {
        this.bindRange("transition-duration", "transition.duration", {
            min: 0.1,
            max: 3,
            step: 0.1,
            toInput: (value) => value,
            fromInput: Number,
            format: (value) => withUnit(value.toFixed(1), "s"),
        });
        this.bindToggle("layer-emotions", "transition.layerEmotions");
        this.bindToggle("explicit-star-density-normalization", "transition.explicitStarDensityNormalization");

        this.bindSelect("dome-shape", "controls.dome.shapeId");
        this.bindRange("dome-scale", "controls.dome.scale", {
            min: 50,
            max: 150,
            step: 1,
            toInput: (value) => value * 100,
            fromInput: (value) => Number(value) / 100,
            format: (value) => withUnit(Math.round(value * 100), "%"),
        });
        this.bindButtonToggle("dome-edit-mode", "controls.dome.editMode", "Edit Dome Shape", "Editing Dome Shape");
        this.bindToggle("aspect-lock", "runtime.maintainAspectRatio");

        this.bindRange("star-size", "controls.star.size", { min: 1, max: 15, step: 0.1, format: (value) => value.toFixed(1) });
        this.bindRange("star-count", "controls.star.count", { min: 0, max: 5000, step: 1, format: (value) => Math.round(value) });
        this.bindRange("star-twinkle", "controls.star.twinkleRate", { min: 0, max: 5, step: 0.1, format: (value) => value.toFixed(1) });
        this.bindRange("star-opacity", "controls.star.opacity", {
            min: 0,
            max: 100,
            step: 1,
            toInput: (value) => value * 100,
            fromInput: (value) => Number(value) / 100,
            format: (value) => Math.round(value * 100),
        });
        this.bindColor("star-color", "controls.star.color");
        this.bindRange("star-hue", "controls.star.color.h", { min: 0, max: 360, step: 1, format: (value) => Math.round(value), className: "hue-slider" });
        this.bindRange("star-saturation", "controls.star.color.s", { min: 0, max: 100, step: 1, format: (value) => Math.round(value) });
        this.bindRange("star-lightness", "controls.star.color.l", { min: 0, max: 100, step: 1, format: (value) => Math.round(value) });
        this.bindRange("star-bloom-radius", "controls.star.bloomRadius", { min: 0, max: 30, step: 0.5, format: (value) => value.toFixed(1) });

        this.bindRange("blob-size", "controls.blob.size", { min: 10, max: 150, step: 1, format: (value) => Math.round(value) });
        this.bindRange("blob-count", "controls.blob.count", { min: 0, max: 20, step: 1, format: (value) => Math.round(value) });
        this.bindRange("blob-softness", "controls.blob.softness", { min: 1, max: 15, step: 0.1, format: (value) => value.toFixed(1) });
        this.bindRange("blob-opacity", "controls.blob.opacity", {
            min: 0,
            max: 100,
            step: 1,
            toInput: (value) => value * 100,
            fromInput: (value) => Number(value) / 100,
            format: (value) => Math.round(value * 100),
        });
        this.bindColor("blob-color", "controls.blob.color");
        this.bindRange("blob-hue", "controls.blob.color.h", { min: 0, max: 360, step: 1, format: (value) => Math.round(value), className: "hue-slider" });
        this.bindRange("blob-saturation", "controls.blob.color.s", { min: 0, max: 100, step: 1, format: (value) => Math.round(value) });
        this.bindRange("blob-lightness", "controls.blob.color.l", { min: 0, max: 100, step: 1, format: (value) => Math.round(value) });
        this.bindRange("blob-bloom-radius", "controls.blob.bloomRadius", { min: 0, max: 60, step: 0.5, format: (value) => value.toFixed(1) });

        this.bindRange("movement-speed", "controls.movement.speed", { min: 0.1, max: 1.5, step: 0.01, format: (value) => value.toFixed(2) });
        this.bindRange("movement-center-bias", "controls.movement.centerBias", { min: 0, max: 100, step: 1, toInput: (value) => value * 100, fromInput: (value) => Number(value) / 100, format: (value) => Math.round(value * 100) });
        this.bindRange("movement-depth-layers", "controls.movement.depthLayers", { min: 1, max: 5, step: 1, format: (value) => Math.round(value) });
        this.bindRange("movement-parallax", "controls.movement.parallaxIntensity", { min: 0, max: 100, step: 1, toInput: (value) => value * 100, fromInput: (value) => Number(value) / 100, format: (value) => Math.round(value * 100) });
        this.bindRange("movement-mobius-volume", "controls.movement.mobiusVolume", { min: 0.4, max: 3, step: 0.01, format: (value) => value.toFixed(2) });

        this.bindRange("bloom-threshold", "controls.bloom.threshold", { min: 0, max: 1, step: 0.01, format: (value) => value.toFixed(2) });
        this.bindRange("bloom-intensity", "controls.bloom.intensity", { min: 0, max: 2, step: 0.01, format: (value) => value.toFixed(2) });
        this.bindRange("bloom-radius", "controls.bloom.radius", { min: 0.2, max: 2.5, step: 0.01, format: (value) => value.toFixed(2) });

        this.bindToggle("overlay-scanline", "controls.overlays.scanline.enabled");
        this.bindRange("overlay-scanline-intensity", "controls.overlays.scanline.intensity", { min: 0, max: 1, step: 0.01, format: (value) => value.toFixed(2) });
        this.bindRange("overlay-scanline-speed", "controls.overlays.scanline.speed", { min: 0, max: 1.5, step: 0.01, format: (value) => value.toFixed(2) });

        this.bindToggle("overlay-grain", "controls.overlays.grain.enabled");
        this.bindRange("overlay-grain-intensity", "controls.overlays.grain.intensity", { min: 0, max: 1, step: 0.01, format: (value) => value.toFixed(2) });
        this.bindRange("overlay-grain-size", "controls.overlays.grain.size", { min: 0.2, max: 3, step: 0.01, format: (value) => value.toFixed(2) });

        this.bindToggle("overlay-crt", "controls.overlays.crt.enabled");
        this.bindRange("overlay-crt-intensity", "controls.overlays.crt.intensity", { min: 0, max: 1, step: 0.01, format: (value) => value.toFixed(2) });
        this.bindRange("overlay-crt-width", "controls.overlays.crt.lineWidth", { min: 0.1, max: 1, step: 0.01, format: (value) => value.toFixed(2) });

        this.bindToggle("overlay-galaxy", "controls.overlays.galaxy.enabled");
        this.bindRange("overlay-galaxy-angle", "controls.overlays.galaxy.angle", { min: -3.14, max: 3.14, step: 0.01, format: (value) => value.toFixed(2) });
        this.bindRange("overlay-galaxy-tilt", "controls.overlays.galaxy.tilt", { min: 0, max: 1, step: 0.01, format: (value) => value.toFixed(2) });
        this.bindRange("overlay-galaxy-density", "controls.overlays.galaxy.density", { min: 0, max: 1, step: 0.01, format: (value) => value.toFixed(2) });
        this.bindRange("overlay-galaxy-glow", "controls.overlays.galaxy.glow", { min: 0, max: 1, step: 0.01, format: (value) => value.toFixed(2) });
        this.bindRange("overlay-galaxy-arms", "controls.overlays.galaxy.arms", { min: 1, max: 12, step: 1, format: (value) => Math.round(value) });
        this.bindRange("overlay-galaxy-speed", "controls.overlays.galaxy.speed", { min: 0, max: 1, step: 0.01, format: (value) => value.toFixed(2) });
        this.bindRange("overlay-galaxy-radius", "controls.overlays.galaxy.radius", { min: 0.2, max: 1, step: 0.01, format: (value) => value.toFixed(2) });

        this.bindRange("reflection-specular-x", "controls.reflection.specular.x", { min: 0, max: 1, step: 0.01, format: (value) => value.toFixed(2) });
        this.bindRange("reflection-specular-y", "controls.reflection.specular.y", { min: 0, max: 1, step: 0.01, format: (value) => value.toFixed(2) });
        this.bindRange("reflection-specular-size", "controls.reflection.specular.size", { min: 0.05, max: 0.6, step: 0.01, format: (value) => value.toFixed(2) });
        this.bindRange("reflection-specular-intensity", "controls.reflection.specular.intensity", { min: 0, max: 1, step: 0.01, format: (value) => value.toFixed(2) });
        this.bindRange("reflection-fresnel-width", "controls.reflection.fresnel.width", { min: 0.02, max: 0.4, step: 0.01, format: (value) => value.toFixed(2) });
        this.bindRange("reflection-fresnel-intensity", "controls.reflection.fresnel.intensity", { min: 0, max: 1, step: 0.01, format: (value) => value.toFixed(2) });
        this.bindColor("fresnel-color", "controls.reflection.fresnel.color");
    }

    bindRange(id, path, options) {
        const input = this.container.querySelector(`#${id}`);
        const valueNode = this.container.querySelector(`[data-value-for="${id}"]`);
        input.min = String(options.min);
        input.max = String(options.max);
        input.step = String(options.step);
        if (options.className) {
            input.classList.add(options.className);
        }
        input.addEventListener("input", () => {
            this.store.mutate((state) => {
                setPathValue(state, path, (options.fromInput ?? Number)(input.value));
            }, path);
        });
        this.rangeBindings.push({ id, input, valueNode, path, options });
    }

    bindToggle(id, path) {
        const button = this.container.querySelector(`#${id}`);
        button.addEventListener("click", () => {
            this.store.mutate((state) => {
                const nextValue = !getPathValue(state, path);
                setPathValue(state, path, nextValue);
            }, path);
        });
        this.toggleBindings.push({ button, path, onLabel: "On", offLabel: "Off" });
    }

    bindButtonToggle(id, path, offLabel, onLabel) {
        const button = this.container.querySelector(`#${id}`);
        button.addEventListener("click", () => {
            this.store.mutate((state) => {
                const nextValue = !getPathValue(state, path);
                setPathValue(state, path, nextValue);
            }, path);
        });
        this.toggleBindings.push({ button, path, onLabel, offLabel, activeClass: true });
    }

    bindSelect(id, path) {
        const select = this.container.querySelector(`#${id}`);
        select.addEventListener("change", () => {
            this.store.mutate((state) => {
                setPathValue(state, path, select.value);
            }, path);
        });
        this.selectBindings.push({ select, path });
    }

    bindColor(id, path) {
        const picker = this.container.querySelector(`#${id}-picker`);
        const text = this.container.querySelector(`#${id}-hex`);
        const applyHex = (hex) => {
            const hsl = hexToHsl(hex);
            if (!hsl) {
                return;
            }
            this.store.mutate((state) => {
                setPathValue(state, `${path}.h`, hsl.h);
                setPathValue(state, `${path}.s`, hsl.s);
                setPathValue(state, `${path}.l`, hsl.l);
            }, path);
        };
        picker.addEventListener("input", () => applyHex(picker.value));
        text.addEventListener("change", () => applyHex(text.value));
        this.colorBindings.push({ picker, text, path });
    }

    sync(state) {
        this.root.className = `app layout-${state.ui.layoutMode}`;
        this.container.classList.toggle("open", state.ui.layoutMode === "overlay" && state.ui.overlayOpen);
        this.overlayToggle.textContent = state.ui.overlayOpen ? "Hide Controls" : "Controls";

        this.root.querySelectorAll(".layout-btn").forEach((button) => {
            button.classList.toggle("active", button.dataset.layout === state.ui.layoutMode);
        });

        this.container.querySelectorAll("[data-emotion]").forEach((button) => {
            button.classList.toggle("active", button.dataset.emotion === state.ui.selectedEmotionId);
        });

        for (const binding of this.rangeBindings) {
            const currentValue = getPathValue(state, binding.path);
            const inputValue = binding.options.toInput ? binding.options.toInput(currentValue) : currentValue;
            binding.input.value = String(inputValue);
            binding.valueNode.textContent = String(binding.options.format(currentValue));
        }

        for (const binding of this.toggleBindings) {
            const currentValue = !!getPathValue(state, binding.path);
            binding.button.classList.toggle("active", currentValue);
            binding.button.textContent = currentValue ? binding.onLabel : binding.offLabel;
        }

        for (const binding of this.selectBindings) {
            binding.select.value = getPathValue(state, binding.path);
        }

        for (const binding of this.colorBindings) {
            const color = getPathValue(state, binding.path);
            const hex = hslToHex(color.h, color.s, color.l).toUpperCase();
            binding.picker.value = hex;
            binding.text.value = hex;
        }
    }
}