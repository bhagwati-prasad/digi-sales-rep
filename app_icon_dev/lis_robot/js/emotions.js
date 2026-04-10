// 25 emotion presets + EmotionEngine for transitions

function preset(blob, star, colorBlob, colorStar, movement, bloom, centerBias = 0.6, flicker = 0) {
    return {
        blob: { count: blob[0], size: blob[1], speed: blob[2], opacity: blob[3], softness: blob[4] || 5 },
        star: { count: star[0], size: star[1], speed: star[2], twinkleRate: star[3], opacity: star[4] },
        color: {
            blob: { h: colorBlob[0], s: colorBlob[1], l: colorBlob[2] },
            star: { h: colorStar[0], s: colorStar[1], l: colorStar[2] }
        },
        movement: {
            paths: movement.paths,
            speedMult: movement.speedMult || 1,
            jitter: movement.jitter || 0.02,
            lissajousA: movement.lissajousA || 3,
            lissajousB: movement.lissajousB || 2,
            lissajousDelta: movement.lissajousDelta || Math.PI / 2,
            pulseFreq: movement.pulseFreq || 1,
            pulseAmp: movement.pulseAmp || 0.08,
            convergeFocusX: movement.convergeFocusX,
            convergeFocusY: movement.convergeFocusY,
            infinityScaleX: movement.infinityScaleX || 0.28,
            infinityScaleY: movement.infinityScaleY || 0.18,
            infinitySpread: movement.infinitySpread || 0.06,
            toroidRadius: movement.toroidRadius || 0.22,
            toroidTubeRadius: movement.toroidTubeRadius || 0.07,
            toroidSphereRadius: movement.toroidSphereRadius || 0.08,
            helixRadius: movement.helixRadius || 0.12,
            helixPitch: movement.helixPitch || 0.3,
            helixSpeed: movement.helixSpeed || 1.0,
            vortexTightness: movement.vortexTightness || 0.03,
            vortexSpeed: movement.vortexSpeed || 1.5,
            rosePetals: movement.rosePetals || 5,
            atomOrbits: movement.atomOrbits || 4,
            cascadeStreams: movement.cascadeStreams || 5,
            rippleFreq: movement.rippleFreq || 2.0,
            rippleRings: movement.rippleRings || 4,
            pendulumDrift: movement.pendulumDrift || 0.1,
            pulsarJetWidth: movement.pulsarJetWidth || 0.04,
            pulsarRotation: movement.pulsarRotation || 0.3,
            pulsarJetSpeed: movement.pulsarJetSpeed || 0.08,
            pulsarPrecession: movement.pulsarPrecession || 0.07
        },
        bloom: { threshold: bloom[0], intensity: bloom[1], radius: bloom[2] },
        centerBias,
        flicker
    };
}

function paths(brownian = 0, lissajous = 0, orbital = 0, scan = 0, erratic = 0, downward = 0, pulse = 0, converge = 0, infinity = 0, toroid = 0, helix = 0, vortex = 0, rose = 0, lorenz = 0, atom = 0, fibonacci = 0, cascade = 0, mobius = 0, ripple = 0, pendulum = 0, trefoil = 0, intenseFocus = 0, standby = 0) {
    return { brownian, lissajous, orbital, scan, erratic, downward, pulse, converge, infinity, toroid, helix, vortex, rose, lorenz, atom, fibonacci, cascade, mobius, ripple, pendulum, trefoil, intenseFocus, standby };
}

export const EMOTIONS = {
    // ─── #1 Calm ───
    calm: preset(
        [8, 45, 0.3, 0.7, 4],          // blob: count, size, speed, opacity, softness
        [4595, 10, 0.5, 1.5, 0.85],    // star: count, size, speed, twinkleRate, opacity
        [220, 0.55, 0.55],              // blob color HSL
        [220, 0.4, 0.8],               // star color HSL
        { paths: paths(0.8, 0, 0.1, 0, 0, 0, 0.1), speedMult: 0.4, jitter: 0.015 },
        [0.5, 0.9, 6],                 // bloom: threshold, intensity, radius
        0.65
    ),

    // ─── #2 Thinking ───
    thinking: preset(
        [5, 35, 0.6, 0.6, 5],
        [4392, 8.75, 0.8, 2.0, 0.8],
        [260, 0.5, 0.5],
        [200, 0.45, 0.75],
        { paths: paths(0.1, 0, 0.7, 0, 0, 0, 0.2), speedMult: 0.8 },
        [0.45, 0.85, 5],
        0.5
    ),

    // ─── #3 Curious ───
    curious: preset(
        [6, 38, 0.5, 0.65, 4.5],
        [4797, 10, 0.6, 2.2, 0.88],
        [200, 0.55, 0.55],
        [190, 0.5, 0.8],
        { paths: paths(0.6, 0, 0.2, 0.1, 0, 0, 0.1), speedMult: 0.65, jitter: 0.025 },
        [0.5, 0.9, 5],
        0.55
    ),

    // ─── #4 Speak ───
    speak: preset(
        [6, 42, 0.5, 0.7, 4],
        [4392, 10, 0.5, 1.8, 0.85],
        [215, 0.5, 0.55],
        [215, 0.4, 0.82],
        { paths: paths(0.2, 0, 0, 0, 0, 0, 0.8), speedMult: 0.7, pulseFreq: 2.5, pulseAmp: 0.12 },
        [0.5, 0.85, 5],
        0.6
    ),

    // ─── #5 Scan ───
    scan: preset(
        [3, 30, 0.4, 0.5, 6],
        [3986, 8.75, 0.8, 3.0, 0.9],
        [160, 0.6, 0.45],
        [170, 0.7, 0.7],
        { paths: paths(0, 0, 0, 0.7, 0, 0, 0.3), speedMult: 1.0 },
        [0.55, 0.7, 4],
        0.4
    ),

    // ─── #6 Confusion ───
    confusion: preset(
        [7, 35, 0.7, 0.55, 5],
        [4189, 7.5, 0.8, 3.5, 0.7],
        [50, 0.5, 0.5],
        [45, 0.55, 0.65],
        { paths: paths(0.1, 0, 0, 0, 0.8, 0, 0.1), speedMult: 1.1, jitter: 0.045 },
        [0.5, 0.75, 4],
        0.4, 0.3
    ),

    // ─── #7 Sad ───
    sad: preset(
        [5, 40, 0.2, 0.5, 3.5],
        [3865, 7.5, 0.3, 1.0, 0.6],
        [240, 0.45, 0.35],
        [250, 0.35, 0.55],
        { paths: paths(0.2, 0, 0, 0, 0, 0.7, 0.1), speedMult: 0.3 },
        [0.6, 0.6, 4],
        0.5
    ),

    // ─── #8 Charge ───
    charge: preset(
        [4, 50, 0.15, 0.45, 3],
        [3703, 7.5, 0.2, 0.8, 0.5],
        [220, 0.4, 0.35],
        [30, 0.5, 0.5],
        { paths: paths(0.1, 0, 0, 0, 0, 0, 0.9), speedMult: 0.2, pulseFreq: 0.4, pulseAmp: 0.06 },
        [0.65, 0.5, 3],
        0.7
    ),

    // ─── #9 Sleep ───
    sleep: preset(
        [3, 55, 0.08, 0.3, 3],
        [3581, 6.25, 0.1, 0.5, 0.35],
        [230, 0.35, 0.25],
        [230, 0.3, 0.45],
        { paths: paths(0.1, 0, 0, 0, 0, 0, 0.9), speedMult: 0.1, pulseFreq: 0.2, pulseAmp: 0.04 },
        [0.7, 0.4, 3],
        0.75
    ),

    // ─── #10 Angry ───
    angry: preset(
        [6, 38, 1.2, 0.75, 5],
        [4108, 12.5, 1.5, 3.5, 0.9],
        [10, 0.7, 0.5],
        [20, 0.8, 0.6],
        { paths: paths(0, 1.0, 0, 0, 0, 0, 0), speedMult: 1.8, lissajousA: 3, lissajousB: 2, lissajousDelta: Math.PI / 2 },
        [0.35, 1.0, 8],
        0.4
    ),

    // ─── #11 Threat/Glare ───
    threat: preset(
        [4, 32, 0.9, 0.7, 6],
        [3784, 11.25, 1.2, 4.0, 0.85],
        [0, 0.75, 0.35],
        [5, 0.8, 0.5],
        { paths: paths(0, 0.3, 0, 0, 0, 0, 0, 0.7), speedMult: 1.4, convergeFocusX: 0.5, convergeFocusY: 0.3 },
        [0.4, 0.9, 6],
        0.3
    ),

    // ─── #12 Bonding ───
    bonding: preset(
        [8, 45, 0.35, 0.75, 3.5],
        [4797, 10, 0.4, 1.5, 0.9],
        [215, 0.5, 0.55],
        [330, 0.45, 0.8],
        { paths: paths(0.3, 0, 0, 0, 0, 0, 0.7), speedMult: 0.5, pulseFreq: 1.2, pulseAmp: 0.07 },
        [0.45, 0.95, 7],
        0.65
    ),

    // ─── #13 Pain ───
    pain: preset(
        [6, 35, 1.0, 0.6, 5],
        [3986, 10, 1.3, 4.0, 0.7],
        [15, 0.7, 0.45],
        [25, 0.75, 0.55],
        { paths: paths(0, 0, 0, 0, 0.8, 0, 0.2), speedMult: 1.5, jitter: 0.05 },
        [0.4, 0.85, 5],
        0.4, 0.7
    ),

    // ─── #14 Fear ───
    fear: preset(
        [7, 28, 0.8, 0.55, 5.5],
        [4392, 7.5, 1.0, 4.5, 0.75],
        [45, 0.55, 0.48],
        [40, 0.6, 0.6],
        { paths: paths(0.1, 0, 0, 0, 0.8, 0, 0.1), speedMult: 1.3, jitter: 0.06 },
        [0.5, 0.8, 4],
        0.45, 0.2
    ),

    // ─── #15 Playfulness ───
    playfulness: preset(
        [7, 35, 0.7, 0.7, 4],
        [5000, 11.25, 0.8, 2.5, 0.9],
        [180, 0.6, 0.55],
        [300, 0.7, 0.75],
        { paths: paths(0.5, 0.1, 0.2, 0, 0.2, 0, 0), speedMult: 1.0, jitter: 0.03 },
        [0.4, 1.0, 7],
        0.5
    ),

    // ─── #16 Wonder ───
    wonder: preset(
        [6, 48, 0.5, 0.7, 3.5],
        [5000, 12.5, 0.6, 2.0, 0.92],
        [185, 0.6, 0.55],
        [190, 0.5, 0.85],
        { paths: paths(0.2, 0, 0, 0, 0, 0, 0.8), speedMult: 0.6, pulseFreq: 0.8, pulseAmp: 0.15 },
        [0.35, 1.0, 8],
        0.55
    ),

    // ─── #17 Nostalgia ───
    nostalgia: preset(
        [6, 42, 0.25, 0.6, 3.5],
        [4189, 8.75, 0.3, 1.2, 0.75],
        [275, 0.45, 0.45],
        [30, 0.35, 0.65],
        { paths: paths(0.5, 0, 0.1, 0, 0, 0.2, 0.2), speedMult: 0.35 },
        [0.55, 0.75, 5],
        0.6
    ),

    // ─── #18 Determination ───
    determination: preset(
        [5, 40, 0.6, 0.75, 4.5],
        [4270, 11.25, 0.7, 2.0, 0.9],
        [210, 0.55, 0.6],
        [220, 0.4, 0.85],
        { paths: paths(0.1, 0, 0.1, 0, 0, 0, 0.8), speedMult: 0.7, pulseFreq: 1.5, pulseAmp: 0.09 },
        [0.4, 0.95, 6],
        0.55
    ),

    // ─── #19 Exhaustion ───
    exhaustion: preset(
        [4, 45, 0.12, 0.35, 3],
        [3703, 6.25, 0.15, 0.6, 0.4],
        [225, 0.35, 0.3],
        [225, 0.3, 0.45],
        { paths: paths(0.4, 0, 0, 0, 0, 0.5, 0.1), speedMult: 0.2 },
        [0.65, 0.5, 3],
        0.6
    ),

    // ─── #20 Focus ───
    focus: preset(
        [4, 32, 0.5, 0.65, 5.5],
        [3986, 10, 0.7, 2.5, 0.85],
        [170, 0.55, 0.5],
        [200, 0.5, 0.8],
        { paths: paths(0, 0, 0.1, 0.1, 0, 0, 0, 0.8), speedMult: 0.8, convergeFocusX: 0.5, convergeFocusY: 0.5 },
        [0.5, 0.8, 5],
        0.45
    ),

    // ─── #21 Acceptance ───
    acceptance: preset(
        [5, 42, 0.2, 0.55, 3.5],
        [3986, 8.75, 0.2, 1.0, 0.7],
        [210, 0.4, 0.48],
        [215, 0.35, 0.7],
        { paths: paths(0.2, 0, 0, 0, 0, 0.6, 0.2), speedMult: 0.3 },
        [0.6, 0.65, 4],
        0.55
    ),

    // ─── #22 Pride ───
    pride: preset(
        [7, 42, 0.6, 0.75, 4],
        [4595, 12.5, 0.7, 2.0, 0.92],
        [45, 0.5, 0.6],
        [50, 0.4, 0.85],
        { paths: paths(0.1, 0, 0.1, 0, 0, 0, 0.8), speedMult: 0.7, pulseFreq: 1.0, pulseAmp: 0.14 },
        [0.35, 1.0, 7],
        0.55
    ),

    // ─── #23 Loneliness ───
    loneliness: preset(
        [2, 35, 0.08, 0.3, 3],
        [3500, 7.5, 0.05, 0.5, 0.5],
        [240, 0.4, 0.2],
        [220, 0.3, 0.65],
        { paths: paths(0.9, 0, 0, 0, 0, 0.1, 0), speedMult: 0.1, jitter: 0.005 },
        [0.7, 0.4, 3],
        0.8
    ),

    // ─── #24 Protective ───
    protective: preset(
        [6, 40, 0.5, 0.7, 4.5],
        [4392, 11.25, 0.6, 1.8, 0.88],
        [215, 0.55, 0.55],
        [210, 0.4, 0.85],
        { paths: paths(0.1, 0, 0.7, 0, 0, 0, 0.2), speedMult: 0.7 },
        [0.4, 0.9, 6],
        0.5
    ),

    // ─── #25 Betrayal ───
    betrayal: preset(
        [6, 36, 1.0, 0.6, 5],
        [4108, 10, 1.2, 3.5, 0.75],
        [0, 0.65, 0.45],   // shifts to blue dynamically
        [220, 0.6, 0.6],   // shifts to red dynamically
        { paths: paths(0.1, 0.2, 0, 0, 0.6, 0, 0.1), speedMult: 1.3, jitter: 0.04 },
        [0.4, 0.9, 6],
        0.4, 0.5
    ),

    // ─── #26 Infinity ───
    infinity: preset(
        [3, 30, 0.2, 0.4, 5],
        [5000, 9, 0.45, 1.8, 0.88],
        [270, 0.35, 0.4],
        [220, 0.5, 0.8],
        { paths: paths(0.4, 0, 0, 0, 0, 0, 0, 0, 0.6), speedMult: 0.5, infinityScaleX: 0.28, infinityScaleY: 0.18, infinitySpread: 0.02 },
        [0.4, 0.95, 7],
        0.5
    ),

    // ─── #27 Toroid ───
    toroid: preset(
        [3, 28, 0.2, 0.35, 5],
        [5000, 9, 0.5, 1.6, 0.9],
        [240, 0.35, 0.4],
        [210, 0.5, 0.82],
        { paths: paths(0.05, 0, 0, 0, 0, 0, 0, 0, 0, 0.95), speedMult: 0.55, toroidRadius: 0.22, toroidTubeRadius: 0.07, toroidSphereRadius: 0.08 },
        [0.4, 0.95, 7],
        0.5
    ),

    // ─── #28 Helix ───
    helix: preset(
        [3, 28, 0.25, 0.4, 5],
        [5000, 9, 0.5, 1.8, 0.9],
        [260, 0.4, 0.4],
        [200, 0.5, 0.82],
        { paths: paths(0.05, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.95), speedMult: 0.6, helixRadius: 0.12, helixPitch: 0.3, helixSpeed: 1.0 },
        [0.4, 0.95, 7],
        0.45
    ),

    // ─── #29 Vortex ───
    vortex: preset(
        [4, 32, 0.5, 0.5, 5],
        [5000, 10, 0.8, 2.0, 0.88],
        [270, 0.6, 0.4],
        [260, 0.55, 0.75],
        { paths: paths(0.05, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.95), speedMult: 0.8, vortexTightness: 0.03, vortexSpeed: 1.5 },
        [0.4, 0.9, 6],
        0.5
    ),

    // ─── #30 Rose ───
    rose: preset(
        [3, 30, 0.3, 0.45, 5],
        [5000, 9, 0.45, 1.6, 0.9],
        [320, 0.45, 0.5],
        [330, 0.5, 0.8],
        { paths: paths(0.05, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.95), speedMult: 0.5, rosePetals: 5 },
        [0.4, 0.95, 7],
        0.5
    ),

    // ─── #31 Lorenz ───
    lorenz: preset(
        [4, 28, 0.6, 0.5, 5],
        [4500, 8, 0.7, 2.5, 0.82],
        [15, 0.55, 0.45],
        [30, 0.6, 0.65],
        { paths: paths(0.05, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.95), speedMult: 0.9 },
        [0.35, 0.85, 6],
        0.4, 0.15
    ),

    // ─── #32 Atom ───
    atom: preset(
        [4, 35, 0.5, 0.6, 4],
        [5000, 10, 0.6, 1.8, 0.9],
        [200, 0.5, 0.5],
        [180, 0.55, 0.85],
        { paths: paths(0.05, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.95), speedMult: 0.7, atomOrbits: 3 },
        [0.4, 0.95, 7],
        0.5
    ),

    // ─── #33 Fibonacci ───
    fibonacci: preset(
        [3, 30, 0.2, 0.45, 5],
        [5000, 9, 0.3, 1.5, 0.9],
        [120, 0.4, 0.45],
        [90, 0.45, 0.78],
        { paths: paths(0.05, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.95), speedMult: 0.4 },
        [0.4, 0.9, 6],
        0.55
    ),

    // ─── #34 Cascade ───
    cascade: preset(
        [5, 35, 0.4, 0.55, 4],
        [4800, 9, 0.5, 1.5, 0.85],
        [220, 0.5, 0.4],
        [210, 0.45, 0.7],
        { paths: paths(0.05, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.95), speedMult: 0.6, cascadeStreams: 5 },
        [0.5, 0.8, 5],
        0.4
    ),

    // ─── #35 Mobius ───
    mobius: preset(
        [3, 28, 0.3, 0.4, 5],
        [5000, 9, 0.5, 1.8, 0.88],
        [280, 0.45, 0.45],
        [290, 0.5, 0.8],
        { paths: paths(0.05, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.95), speedMult: 0.55 },
        [0.4, 0.95, 7],
        0.5
    ),

    // ─── #36 Ripple ───
    ripple: preset(
        [4, 35, 0.4, 0.55, 4],
        [5000, 10, 0.5, 1.8, 0.9],
        [185, 0.5, 0.5],
        [190, 0.5, 0.82],
        { paths: paths(0.05, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.95), speedMult: 0.6, rippleFreq: 2.0, rippleRings: 4 },
        [0.4, 0.9, 6],
        0.5
    ),

    // ─── #37 Pendulum ───
    pendulum: preset(
        [3, 32, 0.25, 0.45, 5],
        [5000, 9, 0.4, 1.5, 0.88],
        [250, 0.4, 0.45],
        [240, 0.45, 0.8],
        { paths: paths(0.05, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.95), speedMult: 0.5, pendulumDrift: 0.1 },
        [0.45, 0.9, 6],
        0.5
    ),

    // ─── #38 Trefoil ───
    trefoil: preset(
        [3, 28, 0.3, 0.4, 5],
        [5000, 9, 0.45, 1.8, 0.9],
        [270, 0.45, 0.45],
        [260, 0.5, 0.82],
        { paths: paths(0.05, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.95), speedMult: 0.55 },
        [0.4, 0.95, 7],
        0.5
    ),

    // ─── #39 Intense Focus ───
    intenseFocus: preset(
        [4, 30, 0.6, 0.7, 5],
        [5000, 10, 0.8, 2.5, 0.9],
        [180, 0.55, 0.55],
        [200, 0.5, 0.85],
        { paths: paths(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1.0), speedMult: 1.0, convergeFocusX: 0.5, convergeFocusY: 0.5 },
        [0.4, 0.95, 7],
        0.3
    ),

    // ─── #40 Standby ───
    standby: preset(
        [2, 20, 0.4, 0.8, 6],
        [3500, 11, 0.9, 3.0, 0.95],
        [210, 0.3, 0.7],
        [195, 0.2, 0.95],
        { paths: paths(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1.0), speedMult: 0.7, pulsarJetWidth: 0.03, pulsarRotation: 0.3, pulsarJetSpeed: 0.07, pulsarPrecession: 0.07 },
        [0.3, 1.2, 8],
        0.5,
        0.15
    )
};

// ─── Emotion Engine: state machine + transition interpolation ───

function lerpVal(a, b, t) { return a + (b - a) * t; }

function lerpHue(a, b, t) {
    // Shortest arc hue interpolation
    let diff = b - a;
    if (diff > 180) diff -= 360;
    if (diff < -180) diff += 360;
    return ((a + diff * t) % 360 + 360) % 360;
}

function lerpPreset(a, b, t) {
    return {
        blob: {
            count: Math.round(lerpVal(a.blob.count, b.blob.count, t)),
            size: lerpVal(a.blob.size, b.blob.size, t),
            speed: lerpVal(a.blob.speed, b.blob.speed, t),
            opacity: lerpVal(a.blob.opacity, b.blob.opacity, t),
            softness: lerpVal(a.blob.softness, b.blob.softness, t)
        },
        star: {
            count: Math.round(lerpVal(a.star.count, b.star.count, t)),
            size: lerpVal(a.star.size, b.star.size, t),
            speed: lerpVal(a.star.speed, b.star.speed, t),
            twinkleRate: lerpVal(a.star.twinkleRate, b.star.twinkleRate, t),
            opacity: lerpVal(a.star.opacity, b.star.opacity, t)
        },
        color: {
            blob: {
                h: lerpHue(a.color.blob.h, b.color.blob.h, t),
                s: lerpVal(a.color.blob.s, b.color.blob.s, t),
                l: lerpVal(a.color.blob.l, b.color.blob.l, t)
            },
            star: {
                h: lerpHue(a.color.star.h, b.color.star.h, t),
                s: lerpVal(a.color.star.s, b.color.star.s, t),
                l: lerpVal(a.color.star.l, b.color.star.l, t)
            }
        },
        movement: {
            paths: {
                brownian: lerpVal(a.movement.paths.brownian, b.movement.paths.brownian, t),
                lissajous: lerpVal(a.movement.paths.lissajous, b.movement.paths.lissajous, t),
                orbital: lerpVal(a.movement.paths.orbital, b.movement.paths.orbital, t),
                scan: lerpVal(a.movement.paths.scan, b.movement.paths.scan, t),
                erratic: lerpVal(a.movement.paths.erratic, b.movement.paths.erratic, t),
                downward: lerpVal(a.movement.paths.downward, b.movement.paths.downward, t),
                pulse: lerpVal(a.movement.paths.pulse, b.movement.paths.pulse, t),
                converge: lerpVal(a.movement.paths.converge, b.movement.paths.converge, t),
                infinity: lerpVal(a.movement.paths.infinity || 0, b.movement.paths.infinity || 0, t),
                toroid: lerpVal(a.movement.paths.toroid || 0, b.movement.paths.toroid || 0, t),
                helix: lerpVal(a.movement.paths.helix || 0, b.movement.paths.helix || 0, t),
                vortex: lerpVal(a.movement.paths.vortex || 0, b.movement.paths.vortex || 0, t),
                rose: lerpVal(a.movement.paths.rose || 0, b.movement.paths.rose || 0, t),
                lorenz: lerpVal(a.movement.paths.lorenz || 0, b.movement.paths.lorenz || 0, t),
                atom: lerpVal(a.movement.paths.atom || 0, b.movement.paths.atom || 0, t),
                fibonacci: lerpVal(a.movement.paths.fibonacci || 0, b.movement.paths.fibonacci || 0, t),
                cascade: lerpVal(a.movement.paths.cascade || 0, b.movement.paths.cascade || 0, t),
                mobius: lerpVal(a.movement.paths.mobius || 0, b.movement.paths.mobius || 0, t),
                ripple: lerpVal(a.movement.paths.ripple || 0, b.movement.paths.ripple || 0, t),
                pendulum: lerpVal(a.movement.paths.pendulum || 0, b.movement.paths.pendulum || 0, t),
                trefoil: lerpVal(a.movement.paths.trefoil || 0, b.movement.paths.trefoil || 0, t),
                intenseFocus: lerpVal(a.movement.paths.intenseFocus || 0, b.movement.paths.intenseFocus || 0, t),
                standby: lerpVal(a.movement.paths.standby || 0, b.movement.paths.standby || 0, t)
            },
            speedMult: lerpVal(a.movement.speedMult, b.movement.speedMult, t),
            jitter: lerpVal(a.movement.jitter, b.movement.jitter, t),
            lissajousA: lerpVal(a.movement.lissajousA, b.movement.lissajousA, t),
            lissajousB: lerpVal(a.movement.lissajousB, b.movement.lissajousB, t),
            lissajousDelta: lerpVal(a.movement.lissajousDelta, b.movement.lissajousDelta, t),
            pulseFreq: lerpVal(a.movement.pulseFreq, b.movement.pulseFreq, t),
            pulseAmp: lerpVal(a.movement.pulseAmp, b.movement.pulseAmp, t),
            convergeFocusX: lerpVal(a.movement.convergeFocusX ?? 0.5, b.movement.convergeFocusX ?? 0.5, t),
            convergeFocusY: lerpVal(a.movement.convergeFocusY ?? 0.5, b.movement.convergeFocusY ?? 0.5, t),
            infinityScaleX: lerpVal(a.movement.infinityScaleX || 0.28, b.movement.infinityScaleX || 0.28, t),
            infinityScaleY: lerpVal(a.movement.infinityScaleY || 0.18, b.movement.infinityScaleY || 0.18, t),
            infinitySpread: lerpVal(a.movement.infinitySpread || 0.06, b.movement.infinitySpread || 0.06, t),
            toroidRadius: lerpVal(a.movement.toroidRadius || 0.22, b.movement.toroidRadius || 0.22, t),
            toroidTubeRadius: lerpVal(a.movement.toroidTubeRadius || 0.07, b.movement.toroidTubeRadius || 0.07, t),
            toroidSphereRadius: lerpVal(a.movement.toroidSphereRadius || 0.08, b.movement.toroidSphereRadius || 0.08, t),
            helixRadius: lerpVal(a.movement.helixRadius || 0.12, b.movement.helixRadius || 0.12, t),
            helixPitch: lerpVal(a.movement.helixPitch || 0.3, b.movement.helixPitch || 0.3, t),
            helixSpeed: lerpVal(a.movement.helixSpeed || 1.0, b.movement.helixSpeed || 1.0, t),
            vortexTightness: lerpVal(a.movement.vortexTightness || 0.03, b.movement.vortexTightness || 0.03, t),
            vortexSpeed: lerpVal(a.movement.vortexSpeed || 1.5, b.movement.vortexSpeed || 1.5, t),
            rosePetals: Math.round(lerpVal(a.movement.rosePetals || 5, b.movement.rosePetals || 5, t)),
            atomOrbits: Math.round(lerpVal(a.movement.atomOrbits || 4, b.movement.atomOrbits || 4, t)),
            cascadeStreams: Math.round(lerpVal(a.movement.cascadeStreams || 5, b.movement.cascadeStreams || 5, t)),
            rippleFreq: lerpVal(a.movement.rippleFreq || 2.0, b.movement.rippleFreq || 2.0, t),
            rippleRings: Math.round(lerpVal(a.movement.rippleRings || 4, b.movement.rippleRings || 4, t)),
            pendulumDrift: lerpVal(a.movement.pendulumDrift || 0.1, b.movement.pendulumDrift || 0.1, t),
            pulsarJetWidth: lerpVal(a.movement.pulsarJetWidth || 0.04, b.movement.pulsarJetWidth || 0.04, t),
            pulsarRotation: lerpVal(a.movement.pulsarRotation || 0.3, b.movement.pulsarRotation || 0.3, t),
            pulsarJetSpeed: lerpVal(a.movement.pulsarJetSpeed || 0.08, b.movement.pulsarJetSpeed || 0.08, t),
            pulsarPrecession: lerpVal(a.movement.pulsarPrecession || 0.07, b.movement.pulsarPrecession || 0.07, t)
        },
        bloom: {
            threshold: lerpVal(a.bloom.threshold, b.bloom.threshold, t),
            intensity: lerpVal(a.bloom.intensity, b.bloom.intensity, t),
            radius: lerpVal(a.bloom.radius, b.bloom.radius, t)
        },
        centerBias: lerpVal(a.centerBias, b.centerBias, t),
        flicker: lerpVal(a.flicker, b.flicker, t)
    };
}

export class EmotionEngine {
    constructor() {
        this.current = 'calm';
        this.target = 'calm';
        this.fromPreset = EMOTIONS.calm;
        this.toPreset = EMOTIONS.calm;
        this.progress = 1;
        this.transitionDuration = 1.5;
        this.currentParams = JSON.parse(JSON.stringify(EMOTIONS.calm));
    }

    transitionTo(emotionName, duration) {
        if (!EMOTIONS[emotionName]) return;
        if (duration !== undefined) this.transitionDuration = duration;
        this.fromPreset = JSON.parse(JSON.stringify(this.currentParams));
        this.toPreset = EMOTIONS[emotionName];
        this.target = emotionName;
        this.progress = 0;
    }

    update(dt) {
        if (this.progress < 1) {
            this.progress = Math.min(1, this.progress + dt / this.transitionDuration);
            // Ease in-out cubic
            const t = this.progress < 0.5
                ? 4 * this.progress * this.progress * this.progress
                : 1 - Math.pow(-2 * this.progress + 2, 3) / 2;
            this.currentParams = lerpPreset(this.fromPreset, this.toPreset, t);
            if (this.progress >= 1) {
                this.current = this.target;
            }
        }

        // Special: Betrayal color oscillation
        if (this.current === 'betrayal' && this.progress >= 1) {
            const t = Date.now() * 0.002;
            const swing = Math.sin(t) * 0.5 + 0.5;
            this.currentParams.color.blob.h = lerpHue(0, 220, swing);
            this.currentParams.color.star.h = lerpHue(220, 0, swing);
        }
    }
}
