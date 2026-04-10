// Overlay state: scanline, film grain, CRT phosphor params

export class OverlayState {
    constructor() {
        this.scanlineEnabled = false;
        this.scanlineIntensity = 0.3;
        this.scanlineSpeed = 2.0;
        this.scanlineCount = 200;

        this.grainEnabled = false;
        this.grainIntensity = 0.3;
        this.grainSize = 1.0;

        this.crtEnabled = false;
        this.crtIntensity = 0.3;
        this.crtLineWidth = 3.0;

        this.spiralEnabled = false;
        this.spiralAngle = 0.0;
        this.spiralDensity = 50;
        this.spiralGlow = 0.5;
        this.spiralArms = 4;
        this.spiralSpeed = 0.3;
        this.spiralRadius = 0.5;
    }
}
