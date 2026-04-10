// Particle system: pool management, movement path functions, GPU data packing

const MAX_BLOBS = 200;
const MAX_STARS = 5000;

function hsl2rgb(h, s, l) {
    h = ((h % 360) + 360) % 360;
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
    return [r + m, g + m, b + m];
}

function makeParticle(type) {
    return {
        type,           // 'blob' | 'star'
        x: 0, y: 0,
        vx: 0, vy: 0,
        bx: 0, by: 0,  // base/anchor position
        size: 0, baseSize: 0,
        opacity: 0, baseOpacity: 0,
        h: 0, s: 0, l: 0,
        r: 0, g: 0, b: 0,
        softness: 5,
        pathType: 'brownian',
        phase: Math.random() * Math.PI * 2,
        age: 0,
        depth: Math.random(),
        twinklePhase: Math.random() * Math.PI * 2,
        twinkleSpeed: 2 + Math.random() * 4,
        active: false,
        targetOpacity: 0,
        spawnTimer: 0
    };
}

// ─── Movement path functions ───

function moveBrownian(p, dt, speed, jitter) {
    p.vx += (Math.random() - 0.5) * jitter * dt * 60;
    p.vy += (Math.random() - 0.5) * jitter * dt * 60;
    p.vx *= 0.96;
    p.vy *= 0.96;
    p.x += p.vx * speed * dt * 60;
    p.y += p.vy * speed * dt * 60;
}

function moveLissajous(p, dt, speed, params) {
    const t = p.age * speed * 0.5;
    const a = params.lissajousA || 3;
    const b = params.lissajousB || 2;
    const delta = params.lissajousDelta || Math.PI / 2;
    const rx = 0.25 + p.depth * 0.1;
    const ry = 0.2 + p.depth * 0.08;
    p.x = p.bx + Math.sin(a * t + p.phase + delta) * rx;
    p.y = p.by + Math.sin(b * t + p.phase) * ry;
}

function moveOrbital(p, dt, speed) {
    const t = p.age * speed * 0.8;
    const r = 0.05 + p.depth * 0.2;
    p.x = p.bx + Math.cos(t + p.phase) * r;
    p.y = p.by + Math.sin(t + p.phase) * r * 0.8;
}

function moveScan(p, dt, speed, w, h) {
    p.x += speed * dt * 0.3;
    if (p.x > 1) { p.x = 0; p.y = 0.3 + Math.random() * 0.4; }
    p.y += Math.sin(p.age * 3 + p.phase) * 0.001;
}

function moveErratic(p, dt, speed) {
    if (Math.random() < 0.05) {
        p.vx = (Math.random() - 0.5) * speed * 0.5;
        p.vy = (Math.random() - 0.5) * speed * 0.5;
    }
    p.x += p.vx * dt * 60;
    p.y += p.vy * dt * 60;
}

function moveDownward(p, dt, speed) {
    p.vy += 0.0003 * dt * 60;
    p.vx += (Math.random() - 0.5) * 0.0002 * dt * 60;
    p.vx *= 0.99;
    p.x += p.vx * dt * 60;
    p.y += p.vy * speed * dt * 60;
    if (p.y > 0.95) { p.y = 0.1 + Math.random() * 0.3; p.vy = 0; }
}

function movePulse(p, dt, speed, params) {
    const t = p.age * speed;
    const freq = params.pulseFreq || 1.0;
    const amp = params.pulseAmp || 0.1;
    const scale = 1.0 + Math.sin(t * freq + p.phase) * amp;
    p.x = 0.5 + (p.bx - 0.5) * scale;
    p.y = 0.5 + (p.by - 0.5) * scale;
}

function moveConverge(p, dt, speed, params) {
    const focusX = params.convergeFocusX !== undefined ? params.convergeFocusX : 0.5;
    const focusY = params.convergeFocusY !== undefined ? params.convergeFocusY : 0.3;
    const dx = focusX - p.x;
    const dy = focusY - p.y;
    p.x += dx * speed * 0.02 * dt * 60;
    p.y += dy * speed * 0.02 * dt * 60;
    // slight jitter
    p.x += (Math.random() - 0.5) * 0.002;
    p.y += (Math.random() - 0.5) * 0.002;
}

function moveInfinity(p, dt, speed, params) {
    // Lemniscate of Bernoulli parametric: x = cos(t)/(1+sin²(t)), y = sin(t)cos(t)/(1+sin²(t))
    const t = p.age * speed * 0.4 + p.phase;
    const sinT = Math.sin(t);
    const cosT = Math.cos(t);
    const denom = 1 + sinT * sinT;
    // Base position on the infinity curve
    const rx = (params.infinityScaleX || 0.28);
    const ry = (params.infinityScaleY || 0.18);
    const cx = cosT / denom;
    const cy = sinT * cosT / denom;
    // Thickness: thin at intersection (|cx| near 0), thick at lobes (|cx| near 1)
    const thickness = Math.abs(cx) * (params.infinitySpread || 0.06);
    // Per-particle stable offset perpendicular to the curve
    const perpAngle = p.depth * Math.PI * 2;
    const spread = thickness * (0.3 + 0.7 * ((Math.sin(p.phase * 7.3) + 1) * 0.5));
    const ox = Math.cos(perpAngle) * spread;
    const oy = Math.sin(perpAngle) * spread;
    // Small drift
    const drift = 0.005;
    p.vx += (Math.random() - 0.5) * drift * dt * 60;
    p.vy += (Math.random() - 0.5) * drift * dt * 60;
    p.vx *= 0.92;
    p.vy *= 0.92;
    // Target position: center + curve + perpendicular offset + drift
    const tx = 0.5 + cx * rx + ox + p.vx;
    const ty = 0.5 + cy * ry + oy + p.vy;
    // Smooth follow
    p.x += (tx - p.x) * Math.min(1, dt * 5);
    p.y += (ty - p.y) * Math.min(1, dt * 5);
}

function moveToroid(p, dt, speed, params) {
    // 2D projection of a torus rotation + central sphere cluster
    // ~60% of particles orbit the toroid ring, ~40% cluster in center sphere
    const toroidRadius = params.toroidRadius || 0.22;
    const tubeRadius = params.toroidTubeRadius || 0.07;
    const sphereRadius = params.toroidSphereRadius || 0.08;

    // Use depth to split: depth < 0.4 → center sphere, else → toroid ring
    if (p.depth < 0.4) {
        // Center sphere: gentle orbit within a small sphere
        const t = p.age * speed * 0.3 + p.phase;
        const r = sphereRadius * (0.2 + 0.8 * (p.depth / 0.4));
        const tx = 0.5 + Math.cos(t) * r * Math.cos(p.phase * 3.7 + t * 0.2);
        const ty = 0.5 + Math.sin(t) * r * Math.sin(p.phase * 2.3 + t * 0.3);
        p.x += (tx - p.x) * Math.min(1, dt * 4);
        p.y += (ty - p.y) * Math.min(1, dt * 4);
    } else {
        // Toroid ring: particle revolves around the torus
        // theta = angle around the big ring, phi = angle around the tube cross-section
        const theta = p.age * speed * 0.5 + p.phase;
        const phi = p.age * speed * 0.8 + p.phase * 2.1;
        // 2D projection of torus: x = (R + r*cos(phi))*cos(theta), y = (R + r*cos(phi))*sin(theta) * tilt
        const r = tubeRadius * (0.3 + 0.7 * ((p.depth - 0.4) / 0.6));
        const Reff = toroidRadius + r * Math.cos(phi);
        const tilt = 0.45; // flatten vertically for a top-down-ish 2D projection
        const tx = 0.5 + Reff * Math.cos(theta);
        const ty = 0.5 + Reff * Math.sin(theta) * tilt;
        // Small drift
        p.vx += (Math.random() - 0.5) * 0.003 * dt * 60;
        p.vy += (Math.random() - 0.5) * 0.003 * dt * 60;
        p.vx *= 0.94;
        p.vy *= 0.94;
        p.x += (tx + p.vx - p.x) * Math.min(1, dt * 5);
        p.y += (ty + p.vy - p.y) * Math.min(1, dt * 5);
    }
}

function moveHelix(p, dt, speed, params) {
    // Double helix: two intertwined sinusoidal strands scrolling vertically
    // Each particle belongs to strand 0 or strand 1 based on phase
    const helixRadius = params.helixRadius || 0.12;
    const helixPitch = params.helixPitch || 0.3;
    const helixSpeed = params.helixSpeed || 1.0;
    const strand = p.phase < Math.PI ? 0 : 1; // split particles into two strands
    const phaseOffset = strand * Math.PI; // 180° offset between strands

    // t advances along the helix axis (vertical scroll)
    const t = p.age * speed * helixSpeed * 0.5 + p.depth * Math.PI * 2;
    // Vertical position scrolls downward and wraps
    const yNorm = ((t * helixPitch) % 1.0 + 1.0) % 1.0;
    const ty = 0.15 + yNorm * 0.7; // constrain to dome vertical range

    // Horizontal position oscillates sinusoidally (helix cross-section)
    const helixAngle = t * 3.0 + phaseOffset;
    const tx = 0.5 + Math.sin(helixAngle) * helixRadius;

    // Per-particle spread around the strand for thickness
    const spread = 0.015 * (0.5 + 0.5 * Math.sin(p.phase * 5.7));
    const ox = Math.cos(p.phase * 11.3) * spread;
    const oy = Math.sin(p.phase * 7.9) * spread;

    // Small drift
    p.vx += (Math.random() - 0.5) * 0.002 * dt * 60;
    p.vy += (Math.random() - 0.5) * 0.002 * dt * 60;
    p.vx *= 0.93;
    p.vy *= 0.93;

    // Smooth follow
    p.x += (tx + ox + p.vx - p.x) * Math.min(1, dt * 5);
    p.y += (ty + oy + p.vy - p.y) * Math.min(1, dt * 5);
}

function moveIntenseFocus(p, dt, speed, params) {
    // Constant stream of stars flowing toward center, respawn at rim
    const focusX = params.convergeFocusX !== undefined ? params.convergeFocusX : 0.5;
    const focusY = params.convergeFocusY !== undefined ? params.convergeFocusY : 0.5;
    const dx = focusX - p.x;
    const dy = focusY - p.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    // Strong constant-speed pull toward center (not proportional to distance)
    const pullSpeed = speed * 0.06 * dt * 60;
    if (dist > 0.01) {
        p.x += (dx / dist) * pullSpeed;
        p.y += (dy / dist) * pullSpeed;
    }
    // Very slight lateral jitter for organic feel
    p.x += (Math.random() - 0.5) * 0.001;
    p.y += (Math.random() - 0.5) * 0.001;
    // Respawn at outer rim when reaching center
    if (dist < 0.025) {
        const angle = Math.random() * Math.PI * 2;
        const r = 0.22 + Math.random() * 0.1;
        p.x = focusX + Math.cos(angle) * r;
        p.y = focusY + Math.sin(angle) * r;
        p.bx = p.x; p.by = p.y;
    }
}

function moveStandby(p, dt, speed, params) {
    // Standby: bright core + two symmetric opposing jets with precession
    const cx = 0.5, cy = 0.5;
    const jetWidth = params.pulsarJetWidth || 0.04;
    const rotSpeed = (params.pulsarRotation || 0.3) * speed;
    const jetSpeed = (params.pulsarJetSpeed || 0.08) * speed * dt * 60;
    const precessionRate = (params.pulsarPrecession || 0.07) * speed;

    // Global time-based beam angle (same for all particles — ensures symmetry)
    // Base rotation + precession wobble (tilt of the rotation axis oscillates)
    const time = p.age * 0.001;
    const baseAngle = time * rotSpeed;
    const precessionTilt = Math.sin(time * precessionRate) * 0.6;
    const beamAngle = baseAngle + precessionTilt;

    const bcos = Math.cos(beamAngle);
    const bsin = Math.sin(beamAngle);

    // ~35% core, ~65% jets (deterministic split: even depth-index → jet A, odd → jet B)
    if (p.depth < 0.35) {
        // Core: tight orbit around center
        const coreR = 0.02;
        const t = p.age * speed * 0.5 + p.phase;
        const tx = cx + Math.cos(t) * coreR * (0.5 + p.depth * 2);
        const ty = cy + Math.sin(t) * coreR * (0.5 + p.depth * 2);
        p.x += (tx - p.x) * Math.min(1, dt * 8);
        p.y += (ty - p.y) * Math.min(1, dt * 8);
    } else {
        // Jets: exactly opposite directions
        // Deterministic jet assignment: use floor(phase * 1000) even/odd for 50/50 split
        const jetDir = (Math.floor(p.phase * 1000) & 1) ? 1 : -1;

        const dx = p.x - cx;
        const dy = p.y - cy;
        const dist = Math.sqrt(dx * dx + dy * dy);

        // Project current position onto beam axis to get "along-beam" distance
        const alongBeam = dx * bcos + dy * bsin;

        // Move outward along beam from core
        p.x += bcos * jetDir * jetSpeed;
        p.y += bsin * jetDir * jetSpeed;

        // Perpendicular confinement: push toward beam axis
        const perpDist = -dx * bsin + dy * bcos;
        const confinement = 0.2;
        p.x += bsin * perpDist * confinement;
        p.y -= bcos * perpDist * confinement;

        // Very slight perpendicular jitter (tight beam)
        const spread = jetWidth * (0.3 + dist);
        p.x += (Math.random() - 0.5) * spread * 0.04;
        p.y += (Math.random() - 0.5) * spread * 0.04;

        // Respawn exactly at core center when reaching edge — starts new outward journey
        if (dist > 0.25) {
            p.x = cx;
            p.y = cy;
            p.bx = cx;
            p.by = cy;
        }
    }
}

function moveVortex(p, dt, speed, params) {
    // Logarithmic spiral inward — particles spin faster as they approach center
    const cx = 0.5, cy = 0.5;
    let dx = p.x - cx, dy = p.y - cy;
    let r = Math.sqrt(dx * dx + dy * dy);
    let angle = Math.atan2(dy, dx);
    const spiralRate = (params.vortexTightness || 0.03) * speed * dt * 60;
    const angularSpeed = (params.vortexSpeed || 1.5) * speed * dt * 60 / Math.max(r, 0.02);
    angle += angularSpeed * 0.02;
    r -= spiralRate * r;
    // Respawn at rim when too close to center
    if (r < 0.015) {
        r = 0.2 + Math.random() * 0.12;
        angle = Math.random() * Math.PI * 2;
        p.phase = Math.random() * Math.PI * 2;
    }
    p.x = cx + Math.cos(angle) * r;
    p.y = cy + Math.sin(angle) * r;
}

function moveRose(p, dt, speed, params) {
    // Rhodonea curve: r = cos(k*theta)
    const k = params.rosePetals || 5;
    const t = p.age * speed * 0.3 + p.phase;
    const scale = 0.22 + p.depth * 0.05;
    const rr = Math.cos(k * t) * scale;
    const tx = 0.5 + rr * Math.cos(t);
    const ty = 0.5 + rr * Math.sin(t);
    const spread = 0.012 * (0.5 + 0.5 * Math.sin(p.phase * 5.3));
    p.x += (tx + Math.cos(p.phase * 9.1) * spread - p.x) * Math.min(1, dt * 5);
    p.y += (ty + Math.sin(p.phase * 7.3) * spread - p.y) * Math.min(1, dt * 5);
}

function moveLorenz(p, dt, speed, params) {
    // Lorenz attractor (simplified 2D projection), scaled to dome
    // σ=10, ρ=28, β=8/3 — classic chaotic regime
    const sigma = 10, rho = 28, beta = 8 / 3;
    // Map particle position to Lorenz space: x∈[-20,20], z∈[0,50]
    const lx = (p.x - 0.5) * 40;
    const lz = p.y * 50;
    const ly = (p.depth - 0.5) * 40; // use depth as hidden y dimension
    const rate = speed * 0.0008 * dt * 60;
    const dxL = sigma * (ly - lx) * rate;
    const dyL = (lx * (rho - lz) - ly) * rate;
    const dzL = (lx * ly - beta * lz) * rate;
    const nlx = lx + dxL;
    const nlz = lz + dzL;
    p.x = 0.5 + nlx / 40;
    p.y = nlz / 50;
    // Store updated ly back in depth-like tracking via velocity
    p.vx = ly + dyL; // abuse vx to carry ly state
    // On next frame, use it
    p.depth = Math.max(0, Math.min(1, (p.vx / 40) + 0.5));
    // Respawn if out of bounds
    if (p.x < 0.05 || p.x > 0.95 || p.y < 0.05 || p.y > 0.95) {
        p.x = 0.5 + (Math.random() - 0.5) * 0.1;
        p.y = 0.3 + Math.random() * 0.3;
        p.vx = (Math.random() - 0.5) * 20;
        p.depth = Math.random();
    }
}

function moveAtom(p, dt, speed, params) {
    // Multiple tilted elliptical orbits crossing at dense nucleus
    const orbitCount = params.atomOrbits || 3;
    // Deterministic equal distribution across orbits using quantized phase
    const orbitIdx = Math.floor((p.phase / (Math.PI * 2)) * orbitCount * 1000) % orbitCount;
    const tiltAngle = (orbitIdx / orbitCount) * Math.PI; // evenly spaced tilts
    const t = p.age * speed * 0.6 + p.phase;
    const orbitR = 0.25 + p.depth * 0.05;
    // Ellipse in local coords, then rotate by tilt
    const lx = Math.cos(t) * orbitR;
    const ly = Math.sin(t) * orbitR * 0.5; // flatten to ellipse
    const cosA = Math.cos(tiltAngle), sinA = Math.sin(tiltAngle);
    const tx = 0.5 + lx * cosA - ly * sinA;
    const ty = 0.5 + lx * sinA + ly * cosA;
    // Nucleus cluster: 15% of particles hover near center
    if (p.depth < 0.15) {
        const nr = 0.025 * (p.depth / 0.15);
        const nt = p.age * speed * 0.2 + p.phase;
        p.x += (0.5 + Math.cos(nt) * nr - p.x) * Math.min(1, dt * 4);
        p.y += (0.5 + Math.sin(nt) * nr - p.y) * Math.min(1, dt * 4);
    } else {
        p.x += (tx - p.x) * Math.min(1, dt * 5);
        p.y += (ty - p.y) * Math.min(1, dt * 5);
    }
}

function moveFibonacci(p, dt, speed, params) {
    // Phyllotactic spiral (golden angle) — slowly rotating sunflower pattern
    const goldenAngle = 2.399963; // radians ≈ 137.508°
    const n = Math.floor(p.phase / (Math.PI * 2) * 500); // particle index mapped from phase
    const baseAngle = n * goldenAngle;
    const baseR = Math.sqrt(n / 500) * 0.28;
    const rotation = p.age * speed * 0.15;
    const angle = baseAngle + rotation;
    const tx = 0.5 + Math.cos(angle) * baseR;
    const ty = 0.5 + Math.sin(angle) * baseR;
    const spread = 0.008;
    p.x += (tx + (Math.random() - 0.5) * spread - p.x) * Math.min(1, dt * 3);
    p.y += (ty + (Math.random() - 0.5) * spread - p.y) * Math.min(1, dt * 3);
}

function moveCascade(p, dt, speed, params) {
    // Multiple vertical streams that split and merge
    const streams = params.cascadeStreams || 5;
    const streamIdx = Math.floor((p.phase / (Math.PI * 2)) * streams);
    const streamSpacing = 0.6 / (streams - 1);
    const baseX = 0.2 + streamIdx * streamSpacing;
    // Slight sinusoidal weaving per stream
    const weave = Math.sin(p.y * 8 + streamIdx * 1.7 + p.age * speed * 0.3) * 0.03;
    const tx = baseX + weave + (Math.sin(p.phase * 5.3) * 0.01);
    p.vy += 0.0005 * speed * dt * 60;
    p.vy = Math.min(p.vy, 0.02);
    p.y += p.vy * dt * 60;
    p.x += (tx - p.x) * Math.min(1, dt * 4);
    // Wrap at bottom
    if (p.y > 0.92) {
        p.y = 0.08 + Math.random() * 0.05;
        p.vy = 0;
    }
}

function moveMobius(p, dt, speed, params) {
    // Möbius strip projected to 2D: a twisted loop
    const t = p.age * speed * 0.3 + p.phase;
    const R = 0.2; // major radius
    const w = 0.06 * (0.3 + 0.7 * p.depth); // strip half-width varies by depth
    // Parametric: the strip twists by half a turn over a full loop
    const s = (p.depth - 0.5) * 2; // [-1, 1] across strip width
    const halfTwist = t / 2; // half twist
    const cosT = Math.cos(t), sinT = Math.sin(t);
    const cosH = Math.cos(halfTwist), sinH = Math.sin(halfTwist);
    // Point on Möbius strip (3D→2D projection, drop z)
    const rEff = R + w * s * cosH;
    const tx = 0.5 + rEff * cosT;
    const ty = 0.5 + rEff * sinT * 0.55; // slight vertical compression
    p.x += (tx - p.x) * Math.min(1, dt * 5);
    p.y += (ty - p.y) * Math.min(1, dt * 5);
}

function moveRipple(p, dt, speed, params) {
    // Concentric expanding/contracting rings — standing wave
    const freq = params.rippleFreq || 2.0;
    const rings = params.rippleRings || 4;
    const t = p.age * speed * 0.5 + p.phase;
    // Each particle has a target ring based on depth
    const ringIdx = Math.floor(p.depth * rings);
    const baseR = (ringIdx + 1) / (rings + 1) * 0.28;
    // Standing wave: radius oscillates
    const oscillation = Math.sin(t * freq + ringIdx * 1.2) * 0.04;
    const r = baseR + oscillation;
    // Orbit around center at its ring radius
    const angle = t * 0.8 + p.phase;
    const tx = 0.5 + Math.cos(angle) * r;
    const ty = 0.5 + Math.sin(angle) * r;
    const spread = 0.01 * (0.5 + 0.5 * Math.sin(p.phase * 3.7));
    p.x += (tx + Math.cos(p.phase * 11) * spread - p.x) * Math.min(1, dt * 4);
    p.y += (ty + Math.sin(p.phase * 13) * spread - p.y) * Math.min(1, dt * 4);
}

function movePendulum(p, dt, speed, params) {
    // Coupled pendulum: Lissajous with slowly drifting phase delta
    // Path morphs: ellipse → figure-8 → circle continuously
    const t = p.age * speed * 0.5;
    const driftRate = (params.pendulumDrift || 0.1);
    const delta = t * driftRate + p.phase; // slowly evolving phase offset
    const rx = 0.2 + p.depth * 0.06;
    const ry = 0.16 + p.depth * 0.05;
    const tx = 0.5 + Math.sin(t + delta) * rx;
    const ty = 0.5 + Math.sin(t * 2 + p.phase) * ry;
    const spread = 0.008;
    p.x += (tx + Math.cos(p.phase * 7.7) * spread - p.x) * Math.min(1, dt * 5);
    p.y += (ty + Math.sin(p.phase * 9.1) * spread - p.y) * Math.min(1, dt * 5);
}

function moveTrefoil(p, dt, speed, params) {
    // Trefoil knot: x = sin(t) + 2*sin(2t), y = cos(t) - 2*cos(2t)
    const t = p.age * speed * 0.3 + p.phase;
    const scale = 0.07 + p.depth * 0.015;
    const tx = 0.5 + (Math.sin(t) + 2 * Math.sin(2 * t)) * scale;
    const ty = 0.5 + (Math.cos(t) - 2 * Math.cos(2 * t)) * scale;
    const spread = 0.012 * (0.4 + 0.6 * Math.sin(p.phase * 4.3));
    const ox = Math.cos(p.phase * 8.7) * spread;
    const oy = Math.sin(p.phase * 6.1) * spread;
    p.vx += (Math.random() - 0.5) * 0.002 * dt * 60;
    p.vy += (Math.random() - 0.5) * 0.002 * dt * 60;
    p.vx *= 0.93;
    p.vy *= 0.93;
    p.x += (tx + ox + p.vx - p.x) * Math.min(1, dt * 5);
    p.y += (ty + oy + p.vy - p.y) * Math.min(1, dt * 5);
}

// ─── Path assignment ───

const PATH_TYPES = ['brownian', 'lissajous', 'orbital', 'scan', 'erratic', 'downward', 'pulse', 'converge', 'infinity', 'toroid', 'helix', 'vortex', 'rose', 'lorenz', 'atom', 'fibonacci', 'cascade', 'mobius', 'ripple', 'pendulum', 'trefoil', 'intenseFocus', 'standby'];

function assignPath(p, pathWeights) {
    const r = Math.random();
    let cumulative = 0;
    for (const pt of PATH_TYPES) {
        cumulative += (pathWeights[pt] || 0);
        if (r < cumulative) {
            p.pathType = pt;
            return;
        }
    }
    p.pathType = 'brownian';
}

// ─── Center-biased spawn position ───

function spawnPosition(centerBias) {
    // Gaussian-like distribution centered at (0.5, 0.5)
    // Tight sigma to keep most particles within the dome mask
    const bias = centerBias || 0.5;
    let x, y;
    if (Math.random() < bias) {
        // center-biased (Box-Muller) — tight Gaussian
        const u1 = Math.random() || 0.001;
        const u2 = Math.random();
        const r = Math.sqrt(-2 * Math.log(u1)) * 0.1;
        const theta = 2 * Math.PI * u2;
        x = 0.5 + r * Math.cos(theta);
        y = 0.5 + r * Math.sin(theta);
    } else {
        // Uniform but constrained to dome-like area
        const angle = Math.random() * Math.PI * 2;
        const radius = Math.sqrt(Math.random()) * 0.32;
        x = 0.5 + Math.cos(angle) * radius;
        y = 0.5 + Math.sin(angle) * radius * 0.9;
    }
    return [Math.max(0.05, Math.min(0.95, x)), Math.max(0.05, Math.min(0.95, y))];
}

export class ParticleSystem {
    constructor() {
        this.blobs = [];
        this.stars = [];
        for (let i = 0; i < MAX_BLOBS; i++) this.blobs.push(makeParticle('blob'));
        for (let i = 0; i < MAX_STARS; i++) this.stars.push(makeParticle('star'));

        this.activeBlobCount = 0;
        this.activeStarCount = 0;

        // GPU data arrays: interleaved for upload
        // Blob: x, y, size, r, g, b, opacity, softness = 8 floats
        this.blobGPU = new Float32Array(MAX_BLOBS * 8);
        // Star: x, y, size, r, g, b, opacity = 7 floats
        this.starGPU = new Float32Array(MAX_STARS * 7);

        this.width = 800;
        this.height = 800;

        // When true, new emotions layer on top of existing paths instead of replacing them
        this.layerEmotions = false;
    }

    setSize(w, h) {
        this.width = w;
        this.height = h;
    }

    update(dt, params, overrides, domeScale, isInsideDome) {
        const ep = this._mergeParams(params, overrides);
        const scale = domeScale !== undefined ? domeScale : 1;
        this._isInsideDome = isInsideDome || null;
        this._managePool(this.blobs, Math.round(ep.blob.count * scale), 'blob', ep);
        this._managePool(this.stars, Math.round(ep.star.count * scale), 'star', ep);
        this._updateParticles(this.blobs, dt, ep, 'blob');
        this._updateParticles(this.stars, dt, ep, 'star');
        this._packGPU();

        // Log visible counts (throttled to ~1/sec at 60fps)
        this._frameCount = (this._frameCount || 0) + 1;
        if (this._frameCount % 60 === 0) {
            console.log(`Visible: ${this.activeStarCount} stars, ${this.activeBlobCount} blobs`);
        }
    }

    _mergeParams(params, overrides) {
        if (!overrides) return params;
        const p = JSON.parse(JSON.stringify(params));
        for (const section of ['blob', 'star']) {
            if (overrides[section]) {
                for (const k in overrides[section]) {
                    if (overrides[section][k] !== undefined && overrides[section][k] !== null) {
                        p[section][k] = overrides[section][k];
                    }
                }
            }
        }
        if (overrides.color) {
            if (overrides.color.blob) Object.assign(p.color.blob, overrides.color.blob);
            if (overrides.color.star) Object.assign(p.color.star, overrides.color.star);
        }
        if (overrides.bloom) Object.assign(p.bloom, overrides.bloom);
        if (overrides.centerBias !== undefined) p.centerBias = overrides.centerBias;
        if (overrides.movement) Object.assign(p.movement, overrides.movement);
        return p;
    }

    _managePool(pool, targetCount, type, ep) {
        targetCount = Math.min(targetCount, pool.length);
        let activeCount = 0;
        for (const p of pool) { if (p.active) activeCount++; }

        // Spawn
        if (activeCount < targetCount) {
            let toSpawn = Math.min(Math.max(10, Math.ceil((targetCount - activeCount) * 0.1)), targetCount - activeCount);
            for (const p of pool) {
                if (toSpawn <= 0) break;
                if (!p.active) {
                    this._spawnParticle(p, type, ep);
                    toSpawn--;
                }
            }
        }
        // Despawn (fade out and deactivate)
        if (activeCount > targetCount) {
            let toDespawn = Math.min(Math.max(10, Math.ceil((activeCount - targetCount) * 0.1)), activeCount - targetCount);
            for (let i = pool.length - 1; i >= 0 && toDespawn > 0; i--) {
                if (pool[i].active) {
                    pool[i].targetOpacity = 0;
                    if (pool[i].opacity < 0.05) {
                        pool[i].active = false;
                        pool[i].opacity = 0;
                        toDespawn--;
                    }
                }
            }
        }
    }

    _spawnParticle(p, type, ep) {
        // Retry to ensure spawn position is inside the dome
        let sx, sy, attempts = 0;
        do {
            [sx, sy] = spawnPosition(ep.centerBias);
            attempts++;
        } while (this._isInsideDome && !this._isInsideDome(sx, sy) && attempts < 20);
        p.x = sx; p.y = sy;
        p.bx = sx; p.by = sy;
        p.vx = 0; p.vy = 0;
        p.depth = Math.random();
        p.phase = Math.random() * Math.PI * 2;
        p.age = Math.random() * 10; // stagger for variety
        p.twinklePhase = Math.random() * Math.PI * 2;
        p.active = true;
        p.opacity = 0;

        assignPath(p, ep.movement.paths);

        // For infinity path, spawn directly on the curve for tight clustering
        if (p.pathType === 'infinity') {
            const t = Math.random() * Math.PI * 2;
            const sinT = Math.sin(t);
            const cosT = Math.cos(t);
            const denom = 1 + sinT * sinT;
            const cx = cosT / denom;
            const cy = sinT * cosT / denom;
            const rx = ep.movement.infinityScaleX || 0.28;
            const ry = ep.movement.infinityScaleY || 0.18;
            const spread = ep.movement.infinitySpread || 0.02;
            const thickness = Math.abs(cx) * spread;
            const angle = Math.random() * Math.PI * 2;
            const r = thickness * Math.sqrt(Math.random());
            p.x = 0.5 + cx * rx + Math.cos(angle) * r;
            p.y = 0.5 + cy * ry + Math.sin(angle) * r;
            p.bx = p.x; p.by = p.y;

            // Fall back to center-biased position if on-curve spawn is outside dome
            if (this._isInsideDome && !this._isInsideDome(p.x, p.y)) {
                p.x = sx; p.y = sy;
                p.bx = sx; p.by = sy;
            }
        }

        // For helix path, spawn along the double helix strands
        if (p.pathType === 'helix') {
            const helixRadius = ep.movement.helixRadius || 0.12;
            const strand = p.phase < Math.PI ? 0 : 1;
            const phaseOffset = strand * Math.PI;
            const t = Math.random() * Math.PI * 4;
            const yNorm = ((t * (ep.movement.helixPitch || 0.3)) % 1.0 + 1.0) % 1.0;
            const helixAngle = t * 3.0 + phaseOffset;
            p.x = 0.5 + Math.sin(helixAngle) * helixRadius + (Math.random() - 0.5) * 0.03;
            p.y = 0.15 + yNorm * 0.7;
            p.bx = p.x; p.by = p.y;
            if (this._isInsideDome && !this._isInsideDome(p.x, p.y)) {
                p.x = sx; p.y = sy;
                p.bx = sx; p.by = sy;
            }
        }

        // For rose path, spawn on the rhodonea curve
        if (p.pathType === 'rose') {
            const k = ep.movement.rosePetals || 5;
            const t = Math.random() * Math.PI * 2;
            const scale = 0.22 + p.depth * 0.05;
            const rr = Math.cos(k * t) * scale;
            p.x = 0.5 + rr * Math.cos(t) + (Math.random() - 0.5) * 0.02;
            p.y = 0.5 + rr * Math.sin(t) + (Math.random() - 0.5) * 0.02;
            p.bx = p.x; p.by = p.y;
            if (this._isInsideDome && !this._isInsideDome(p.x, p.y)) {
                p.x = sx; p.y = sy; p.bx = sx; p.by = sy;
            }
        }

        // For trefoil path, spawn on the knot curve
        if (p.pathType === 'trefoil') {
            const t = Math.random() * Math.PI * 2;
            const scale = 0.07 + p.depth * 0.015;
            p.x = 0.5 + (Math.sin(t) + 2 * Math.sin(2 * t)) * scale + (Math.random() - 0.5) * 0.02;
            p.y = 0.5 + (Math.cos(t) - 2 * Math.cos(2 * t)) * scale + (Math.random() - 0.5) * 0.02;
            p.bx = p.x; p.by = p.y;
            if (this._isInsideDome && !this._isInsideDome(p.x, p.y)) {
                p.x = sx; p.y = sy; p.bx = sx; p.by = sy;
            }
        }

        // For fibonacci path, spawn in golden-angle phyllotactic pattern
        if (p.pathType === 'fibonacci') {
            const goldenAngle = 2.399963;
            const n = Math.floor(Math.random() * 500);
            const angle = n * goldenAngle;
            const r = Math.sqrt(n / 500) * 0.28;
            p.x = 0.5 + Math.cos(angle) * r;
            p.y = 0.5 + Math.sin(angle) * r;
            p.bx = p.x; p.by = p.y;
            if (this._isInsideDome && !this._isInsideDome(p.x, p.y)) {
                p.x = sx; p.y = sy; p.bx = sx; p.by = sy;
            }
        }

        // For toroid path, spawn on the torus ring or center sphere
        if (p.pathType === 'toroid') {
            const toroidRadius = ep.movement.toroidRadius || 0.22;
            const tubeRadius = ep.movement.toroidTubeRadius || 0.07;
            const sphereRadius = ep.movement.toroidSphereRadius || 0.08;
            if (p.depth < 0.4) {
                // Center sphere
                const angle = Math.random() * Math.PI * 2;
                const r = sphereRadius * Math.sqrt(Math.random());
                p.x = 0.5 + Math.cos(angle) * r;
                p.y = 0.5 + Math.sin(angle) * r;
            } else {
                // Toroid ring
                const theta = Math.random() * Math.PI * 2;
                const phi = Math.random() * Math.PI * 2;
                const r = tubeRadius * Math.sqrt(Math.random());
                const Reff = toroidRadius + r * Math.cos(phi);
                p.x = 0.5 + Reff * Math.cos(theta);
                p.y = 0.5 + Reff * Math.sin(theta) * 0.45;
            }
            p.bx = p.x; p.by = p.y;
            if (this._isInsideDome && !this._isInsideDome(p.x, p.y)) {
                p.x = sx; p.y = sy;
                p.bx = sx; p.by = sy;
            }
        }

        const colCfg = type === 'blob' ? ep.color.blob : ep.color.star;
        p.h = colCfg.h + (Math.random() - 0.5) * 20;
        p.s = colCfg.s + (Math.random() - 0.5) * 0.1;
        p.l = colCfg.l + (Math.random() - 0.5) * 0.1;

        const depthScale = 0.4 + 0.6 * (1 - p.depth);
        if (type === 'blob') {
            p.baseSize = ep.blob.size * (0.6 + Math.random() * 0.8) * depthScale;
            p.size = p.baseSize;
            p.baseOpacity = ep.blob.opacity * (0.6 + Math.random() * 0.4) * depthScale;
            p.targetOpacity = p.baseOpacity;
            p.softness = ep.blob.softness || 5;
        } else {
            p.baseSize = ep.star.size * (0.5 + Math.random() * 1.0) * depthScale;
            p.size = p.baseSize;
            p.baseOpacity = ep.star.opacity * (0.5 + Math.random() * 0.5) * depthScale;
            p.targetOpacity = p.baseOpacity;
            p.twinkleSpeed = (ep.star.twinkleRate || 2) * (0.5 + Math.random() * 1.0);
        }

        assignPath(p, ep.movement.paths);
    }

    _updateParticles(pool, dt, ep, type) {
        const speed = ep.movement.speedMult || 1;
        const lerpRate = Math.min(1, dt * 2.5);
        // Reassign rate: ~2 per second per particle — ensures path distribution
        // converges to current weights within ~1s of a transition
        const reassignChance = dt * 2;

        for (const p of pool) {
            if (!p.active) continue;
            p.age += dt;

            // Gradually reassign paths so particles converge to current emotion's weights
            if (!this.layerEmotions && Math.random() < reassignChance) {
                assignPath(p, ep.movement.paths);
            }

            // Dynamically update base size/opacity toward current params
            const depthScale = 0.4 + 0.6 * (1 - p.depth);
            if (type === 'blob') {
                const targetSize = ep.blob.size * (0.6 + 0.4 * (p.phase / Math.PI)) * depthScale;
                p.baseSize += (targetSize - p.baseSize) * lerpRate;
                p.size = p.baseSize;
                const targetOp = ep.blob.opacity * (0.6 + 0.4 * (p.phase / Math.PI)) * depthScale;
                p.baseOpacity += (targetOp - p.baseOpacity) * lerpRate;
                p.softness += ((ep.blob.softness || 5) - p.softness) * lerpRate;
            } else {
                const targetSize = ep.star.size * (0.5 + 0.5 * (p.phase / Math.PI)) * depthScale;
                p.baseSize += (targetSize - p.baseSize) * lerpRate;
                const targetOp = ep.star.opacity * (0.5 + 0.5 * (p.phase / Math.PI)) * depthScale;
                p.baseOpacity += (targetOp - p.baseOpacity) * lerpRate;
                p.twinkleSpeed += (((ep.star.twinkleRate || 2) * (0.5 + 0.5 * (p.phase / Math.PI))) - p.twinkleSpeed) * lerpRate;
            }
            if (p.targetOpacity > 0) {
                p.targetOpacity = p.baseOpacity;
            }

            // Fade in/out
            p.opacity += (p.targetOpacity - p.opacity) * Math.min(1, dt * 3);

            // Flicker effect
            if (ep.flicker > 0 && Math.random() < ep.flicker * 0.1) {
                p.opacity *= 0.3 + Math.random() * 0.7;
            }

            // Movement
            const depthSpeed = 0.4 + 0.6 * (1 - p.depth);
            const effSpeed = speed * depthSpeed;
            switch (p.pathType) {
                case 'brownian':
                    moveBrownian(p, dt, effSpeed, ep.movement.jitter || 0.02);
                    break;
                case 'lissajous':
                    moveLissajous(p, dt, effSpeed, ep.movement);
                    break;
                case 'orbital':
                    moveOrbital(p, dt, effSpeed);
                    break;
                case 'scan':
                    moveScan(p, dt, effSpeed, this.width, this.height);
                    break;
                case 'erratic':
                    moveErratic(p, dt, effSpeed);
                    break;
                case 'downward':
                    moveDownward(p, dt, effSpeed);
                    break;
                case 'pulse':
                    movePulse(p, dt, effSpeed, ep.movement);
                    break;
                case 'converge':
                    moveConverge(p, dt, effSpeed, ep.movement);
                    break;
                case 'infinity':
                    moveInfinity(p, dt, effSpeed, ep.movement);
                    break;
                case 'toroid':
                    moveToroid(p, dt, effSpeed, ep.movement);
                    break;
                case 'helix':
                    moveHelix(p, dt, effSpeed, ep.movement);
                    break;
                case 'vortex':
                    moveVortex(p, dt, effSpeed, ep.movement);
                    break;
                case 'rose':
                    moveRose(p, dt, effSpeed, ep.movement);
                    break;
                case 'lorenz':
                    moveLorenz(p, dt, effSpeed, ep.movement);
                    break;
                case 'atom':
                    moveAtom(p, dt, effSpeed, ep.movement);
                    break;
                case 'fibonacci':
                    moveFibonacci(p, dt, effSpeed, ep.movement);
                    break;
                case 'cascade':
                    moveCascade(p, dt, effSpeed, ep.movement);
                    break;
                case 'mobius':
                    moveMobius(p, dt, effSpeed, ep.movement);
                    break;
                case 'ripple':
                    moveRipple(p, dt, effSpeed, ep.movement);
                    break;
                case 'pendulum':
                    movePendulum(p, dt, effSpeed, ep.movement);
                    break;
                case 'trefoil':
                    moveTrefoil(p, dt, effSpeed, ep.movement);
                    break;
                case 'intenseFocus':
                    moveIntenseFocus(p, dt, effSpeed, ep.movement);
                    break;
                case 'standby':
                    moveStandby(p, dt, effSpeed, ep.movement);
                    break;
            }

            // Respawn particles that drift outside the dome (works for any dome shape)
            if (this._isInsideDome && !this._isInsideDome(p.x, p.y)) {
                this._spawnParticle(p, type, ep);
            }

            // Star twinkle
            if (type === 'star') {
                p.twinklePhase += p.twinkleSpeed * dt;
                const twinkle = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(p.twinklePhase));
                p.size = p.baseSize * twinkle;
                if (p.targetOpacity > 0) {
                    p.targetOpacity = p.baseOpacity * twinkle;
                }
            }

            // Update color (allow gradual color shift toward emotion target)
            const colCfg = type === 'blob' ? ep.color.blob : ep.color.star;
            p.h += (colCfg.h + (Math.sin(p.phase) * 10) - p.h) * Math.min(1, dt * 1.5);
            p.s += (colCfg.s - p.s) * Math.min(1, dt * 2);
            p.l += (colCfg.l - p.l) * Math.min(1, dt * 2);

            // Depth color shift: farther = slightly bluer
            const depthHueShift = p.depth * 15;
            const [r, g, b] = hsl2rgb(p.h + depthHueShift, Math.max(0, Math.min(1, p.s)), Math.max(0, Math.min(1, p.l)));
            p.r = r; p.g = g; p.b = b;
        }
    }

    _packGPU() {
        // Pack blob data
        let bi = 0, bc = 0;
        for (const p of this.blobs) {
            if (!p.active) continue;
            const px = p.x * this.width;
            const py = p.y * this.height;
            this.blobGPU[bi++] = px;
            this.blobGPU[bi++] = py;
            this.blobGPU[bi++] = p.size;
            this.blobGPU[bi++] = p.r;
            this.blobGPU[bi++] = p.g;
            this.blobGPU[bi++] = p.b;
            this.blobGPU[bi++] = p.opacity;
            this.blobGPU[bi++] = p.softness;
            bc++;
        }
        this.activeBlobCount = bc;

        // Pack star data
        let si = 0, sc = 0;
        for (const p of this.stars) {
            if (!p.active) continue;
            const px = p.x * this.width;
            const py = p.y * this.height;
            this.starGPU[si++] = px;
            this.starGPU[si++] = py;
            this.starGPU[si++] = p.size;
            this.starGPU[si++] = p.r;
            this.starGPU[si++] = p.g;
            this.starGPU[si++] = p.b;
            this.starGPU[si++] = p.opacity;
            sc++;
        }
        this.activeStarCount = sc;
    }
}
