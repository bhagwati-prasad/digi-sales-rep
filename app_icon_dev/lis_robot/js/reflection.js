// Reflection state: specular highlight + Fresnel rim glow params

export class ReflectionState {
    constructor() {
        this.specularEnabled = true;
        this.specularX = 0.38;
        this.specularY = 0.32;
        this.specularSize = 0.5;
        this.specularIntensity = 0.35;

        this.fresnelEnabled = true;
        this.fresnelWidth = 0.15;
        this.fresnelIntensity = 0.4;
        this.fresnelHue = 210;
        this.fresnelR = 0.3;
        this.fresnelG = 0.5;
        this.fresnelB = 0.8;

        // These are computed from dome shape each frame
        this.domeCenterX = 0.5;
        this.domeCenterY = 0.5;
        this.domeRadius = 0.42;
    }

    setFresnelHue(h) {
        this.fresnelHue = h;
        // Convert hue to RGB at full saturation, mid lightness
        const s = 0.7, l = 0.6;
        const c = (1 - Math.abs(2 * l - 1)) * s;
        const x = c * (1 - Math.abs((h / 60) % 2 - 1));
        const m = l - c / 2;
        let r, g, b;
        if (h < 60)       { r = c; g = x; b = 0; }
        else if (h < 120) { r = x; g = c; b = 0; }
        else if (h < 180) { r = 0; g = c; b = x; }
        else if (h < 240) { r = 0; g = x; b = c; }
        else if (h < 300) { r = x; g = 0; b = c; }
        else               { r = c; g = 0; b = x; }
        this.fresnelR = r + m;
        this.fresnelG = g + m;
        this.fresnelB = b + m;
    }

    updateFromDome(domeEditor) {
        const c = domeEditor.getDomeCenter();
        this.domeCenterX = c.x;
        this.domeCenterY = c.y;
        this.domeRadius = domeEditor.getDomeRadius();
    }
}
