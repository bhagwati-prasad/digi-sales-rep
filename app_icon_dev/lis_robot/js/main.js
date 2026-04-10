// Bootstrap: init all systems, run render loop

import { Renderer } from './renderer.js';
import { ParticleSystem } from './particles.js';
import { EmotionEngine } from './emotions.js';
import { DomeEditor } from './dome.js';
import { ReflectionState } from './reflection.js';
import { OverlayState } from './overlays.js';
import { Controls } from './controls.js';

function init() {
    const glCanvas = document.getElementById('gl-canvas');
    const editorCanvas = document.getElementById('dome-editor-canvas');

    if (!glCanvas || !editorCanvas) {
        console.error('Canvas elements not found');
        return;
    }

    let renderer;
    try {
        renderer = new Renderer(glCanvas);
    } catch (e) {
        document.getElementById('app').innerHTML =
            '<div style="color:#f66;padding:40px;text-align:center;font-size:1.2em">' +
            '<h2>WebGL2 Required</h2><p>' + e.message + '</p>' +
            '<p>Please use a modern browser with WebGL2 support.</p></div>';
        return;
    }

    const particles = new ParticleSystem();
    const emotions = new EmotionEngine();
    const dome = new DomeEditor(editorCanvas);
    const reflection = new ReflectionState();
    const overlays = new OverlayState();
    const controls = new Controls(emotions, particles, dome, reflection, overlays);

    // Initial dome mask
    dome.forceUpdate();

    let lastTime = 0;

    function frame(time) {
        requestAnimationFrame(frame);

        const t = time * 0.001;
        const dt = Math.min(lastTime ? t - lastTime : 0.016, 0.05); // cap dt
        lastTime = t;

        // Resize
        const resized = renderer.resize();
        if (resized) {
            // Sync editor canvas to match gl-canvas actual display size
            const cssW = parseInt(glCanvas.style.width) || glCanvas.clientWidth;
            const cssH = parseInt(glCanvas.style.height) || glCanvas.clientHeight;
            const dpr = window.devicePixelRatio || 1;
            editorCanvas.width = cssW * dpr;
            editorCanvas.height = cssH * dpr;
            editorCanvas.style.width = cssW + 'px';
            editorCanvas.style.height = cssH + 'px';
            dome.forceUpdate();
        }

        // Update dome mask texture if changed
        const maskCanvas = dome.getMaskIfDirty();
        if (maskCanvas) {
            renderer.updateDomeMask(maskCanvas);
            reflection.updateFromDome(dome);
        }

        // Update emotion engine
        emotions.update(dt);

        // Update particles
        particles.setSize(glCanvas.width, glCanvas.height);
        particles.update(dt, emotions.currentParams, controls.getOverrides(), dome.scale, (x, y) => dome.isInside(x, y));

        // Upload and render
        renderer.uploadParticles(particles);
        renderer.render(particles, emotions.currentParams, reflection, overlays, t);
    }

    // Kick off
    requestAnimationFrame(frame);

    // Activate default emotion button
    const defaultBtn = document.querySelector('[data-emotion="calm"]');
    if (defaultBtn) defaultBtn.classList.add('active');
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}
