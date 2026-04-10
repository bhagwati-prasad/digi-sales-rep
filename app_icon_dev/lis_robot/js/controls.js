// UI controls: bind sliders/buttons to systems, layout mode switching

import { EMOTIONS } from './emotions.js';


export class Controls {
    constructor(emotionEngine, particleSystem, domeEditor, reflection, overlays) {
        this.emotion = emotionEngine;
        this.particles = particleSystem;
        this.dome = domeEditor;
        this.reflection = reflection;
        this.overlays = overlays;
        this.overrides = {};

        this._bindLayoutSwitcher();
        this._bindEmotionGrid();
        this._bindDomeControls();
        this._bindStarControls();
        this._bindBlobControls();
        this._bindStarColor();
        this._bindBlobColor();
        this._bindMovementControls();
        this._bindOverlayControls();
        this._bindReflectionControls();
    }

    // ─── Layout ───

    _bindLayoutSwitcher() {
        const app = document.getElementById('app');
        const btns = document.querySelectorAll('.layout-btn');
        const overlayToggle = document.getElementById('overlay-toggle');
        const panel = document.querySelector('.controls-panel');

        btns.forEach(btn => {
            btn.addEventListener('click', () => {
                const mode = btn.dataset.layout;
                app.className = `layout-${mode}`;
                btns.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                if (mode === 'overlay') {
                    overlayToggle.style.display = 'block';
                    panel.classList.remove('open');
                } else {
                    overlayToggle.style.display = 'none';
                    panel.classList.remove('open');
                }
            });
        });

        if (overlayToggle) {
            overlayToggle.addEventListener('click', () => {
                panel.classList.toggle('open');
            });
        }
    }

    // ─── Emotions ───

    _bindEmotionGrid() {
        const grid = document.getElementById('emotion-grid');
        if (!grid) return;
        const btns = grid.querySelectorAll('button');
        const transSlider = document.getElementById('transition-speed');
        const transVal = document.getElementById('transition-speed-val');

        btns.forEach(btn => {
            btn.addEventListener('click', () => {
                const name = btn.dataset.emotion;
                const dur = transSlider ? parseFloat(transSlider.value) : 1.5;
                this.emotion.transitionTo(name, dur);
                btns.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                // Clear overrides on emotion change
                this.overrides = {};
                // Update sliders to match new emotion
                this._syncSlidersToEmotion(name);
            });
        });

        if (transSlider) {
            transSlider.addEventListener('input', () => {
                if (transVal) transVal.textContent = parseFloat(transSlider.value).toFixed(1) + 's';
            });
        }
    }

    _syncSlidersToEmotion(name) {
        const p = EMOTIONS[name];
        if (!p) return;
        this._setSlider('star-size', p.star.size);
        this._setSlider('star-density', p.star.count);
        this._setSlider('star-twinkle', p.star.twinkleRate);
        this._setSlider('star-opacity', p.star.opacity * 100);
        this._setSlider('blob-size', p.blob.size);
        this._setSlider('blob-density', p.blob.count);
        this._setSlider('blob-softness', p.blob.softness);
        this._setSlider('blob-opacity', p.blob.opacity * 100);
        this._setSlider('star-hue', p.color.star.h);
        this._setSlider('star-sat', p.color.star.s * 100);
        this._setSlider('star-intensity', p.color.star.l * 100);
        this._setSlider('blob-hue', p.color.blob.h);
        this._setSlider('blob-sat', p.color.blob.s * 100);
        this._setSlider('blob-intensity', p.color.blob.l * 100);
        this._setSlider('center-bias', p.centerBias * 100);
        this._setSlider('bloom-radius-star', (p.bloom.radius || 5));
        this._setSlider('bloom-radius-blob', (p.bloom.radius || 5));
    }

    _setSlider(id, val) {
        const el = document.getElementById(id);
        if (el) {
            el.value = val;
            const valEl = document.getElementById(id + '-val');
            if (valEl) valEl.textContent = typeof val === 'number' ? (Number.isInteger(val) ? val : val.toFixed(1)) : val;
        }
    }

    // ─── Dome ───

    _bindDomeControls() {
        const shapeSelect = document.getElementById('dome-shape');
        const editToggle = document.getElementById('dome-edit-toggle');
        const scaleSlider = document.getElementById('dome-scale');

        if (shapeSelect) {
            shapeSelect.addEventListener('change', () => {
                this.dome.setShape(shapeSelect.value);
            });
        }
        if (editToggle) {
            editToggle.addEventListener('click', () => {
                const active = !editToggle.classList.contains('active');
                editToggle.classList.toggle('active', active);
                editToggle.textContent = active ? '✓ Editing' : '✎ Edit Shape';
                this.dome.setEditMode(active);
            });
        }
        if (scaleSlider) {
            this._bindSlider(scaleSlider, v => this.dome.setScale(v / 100));
        }
    }

    // ─── Star Controls ───

    _bindStarControls() {
        this._bindOverrideSlider('star-size', 'star', 'size');
        this._bindOverrideSlider('star-density', 'star', 'count', true);
        this._bindOverrideSlider('star-twinkle', 'star', 'twinkleRate');
        this._bindOverrideSlider('star-opacity', 'star', 'opacity', false, 0.01);
    }

    // ─── Blob Controls ───

    _bindBlobControls() {
        this._bindOverrideSlider('blob-size', 'blob', 'size');
        this._bindOverrideSlider('blob-density', 'blob', 'count', true);
        this._bindOverrideSlider('blob-softness', 'blob', 'softness');
        this._bindOverrideSlider('blob-opacity', 'blob', 'opacity', false, 0.01);
    }

    // ─── Star Color ───

    _bindStarColor() {
        this._bindColorSlider('star-hue', 'star', 'h');
        this._bindColorSlider('star-sat', 'star', 's', 0.01);
        this._bindColorSlider('star-intensity', 'star', 'l', 0.01);
        this._bindSliderById('bloom-radius-star', v => {
            if (!this.overrides.bloom) this.overrides.bloom = {};
            this.overrides.bloom.radius = v;
        });
    }

    // ─── Blob Color ───

    _bindBlobColor() {
        this._bindColorSlider('blob-hue', 'blob', 'h');
        this._bindColorSlider('blob-sat', 'blob', 's', 0.01);
        this._bindColorSlider('blob-intensity', 'blob', 'l', 0.01);
        this._bindSliderById('bloom-radius-blob', v => {
            if (!this.overrides.bloom) this.overrides.bloom = {};
            this.overrides.bloom.intensity = v / 10;
        });
    }


    // ─── Movement ───

    _bindMovementControls() {
        this._bindSliderById('center-bias', v => {
            this.overrides.centerBias = v / 100;
        });
        this._bindSliderById('depth-layers', () => {}); // Visual hint only
        this._bindSliderById('parallax-intensity', () => {}); // Future
    }

    // ─── Overlays ───

    _bindOverlayControls() {
        this._bindToggle('scanline-toggle', v => this.overlays.scanlineEnabled = v);
        this._bindSliderById('scanline-intensity', v => this.overlays.scanlineIntensity = v / 100);
        this._bindSliderById('scanline-speed', v => this.overlays.scanlineSpeed = v / 10);

        this._bindToggle('grain-toggle', v => this.overlays.grainEnabled = v);
        this._bindSliderById('grain-intensity', v => this.overlays.grainIntensity = v / 100);
        this._bindSliderById('grain-size', v => this.overlays.grainSize = v / 50);

        this._bindToggle('crt-toggle', v => this.overlays.crtEnabled = v);
        this._bindSliderById('crt-intensity', v => this.overlays.crtIntensity = v / 100);
        this._bindSliderById('crt-width', v => this.overlays.crtLineWidth = v / 10);

        this._bindToggle('spiral-toggle', v => this.overlays.spiralEnabled = v);
        this._bindSliderById('spiral-angle', v => this.overlays.spiralAngle = v * Math.PI / 180);
        this._bindSliderById('spiral-density', v => this.overlays.spiralDensity = v);
        this._bindSliderById('spiral-glow', v => this.overlays.spiralGlow = v / 100);
        this._bindSliderById('spiral-arms', v => this.overlays.spiralArms = v);
        this._bindSliderById('spiral-speed', v => this.overlays.spiralSpeed = v / 100);
        this._bindSliderById('spiral-radius', v => this.overlays.spiralRadius = v / 100);
    }

    // ─── Reflection ───

    _bindReflectionControls() {
        this._bindToggle('specular-toggle', v => this.reflection.specularEnabled = v);
        this._bindSliderById('specular-x', v => this.reflection.specularX = v / 100);
        this._bindSliderById('specular-y', v => this.reflection.specularY = v / 100);
        this._bindSliderById('specular-size', v => this.reflection.specularSize = v / 100);
        this._bindSliderById('specular-intensity', v => this.reflection.specularIntensity = v / 100);

        this._bindToggle('fresnel-toggle', v => this.reflection.fresnelEnabled = v);
        this._bindSliderById('fresnel-width', v => this.reflection.fresnelWidth = v / 100);
        this._bindSliderById('fresnel-intensity', v => this.reflection.fresnelIntensity = v / 100);
        this._bindSliderById('fresnel-hue', v => this.reflection.setFresnelHue(v));
    }

    // ─── Helpers ───

    _bindSlider(el, cb) {
        el.addEventListener('input', () => {
            const v = parseFloat(el.value);
            const valEl = document.getElementById(el.id + '-val');
            if (valEl) valEl.textContent = Number.isInteger(v) ? v : v.toFixed(1);
            cb(v);
        });
    }

    _bindSliderById(id, cb) {
        const el = document.getElementById(id);
        if (el) this._bindSlider(el, cb);
    }

    _bindToggle(id, cb) {
        const el = document.getElementById(id);
        if (!el) return;
        el.addEventListener('change', () => cb(el.checked));
    }

    _bindOverrideSlider(id, section, key, isInt = false, scale = 1) {
        this._bindSliderById(id, v => {
            if (!this.overrides[section]) this.overrides[section] = {};
            this.overrides[section][key] = isInt ? Math.round(v) : v * scale;
        });
    }

    _bindColorSlider(id, target, key, scale = 1) {
        this._bindSliderById(id, v => {
            if (!this.overrides.color) this.overrides.color = {};
            if (!this.overrides.color[target]) this.overrides.color[target] = {};
            this.overrides.color[target][key] = v * scale;
        });
    }

    getOverrides() {
        return this.overrides;
    }
}
