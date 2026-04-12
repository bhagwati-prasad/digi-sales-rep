# Plan: Lost in Space Robot Face Animation

Build a WebGL-powered interactive animation of the LIS robot's face — a dome filled with pulsating blobs and twinkling stars that convey emotion through color, speed, density, and movement paths (including Lissajous curves). The UI provides 40 emotion presets, a bezier-curve dome shape editor, granular particle/color/overlay controls, and three layout modes.

All emotion definitions are authored once in a canonical shared schema (`EmotionSpecV1`) and then adapted to both runtimes (`/app_icon_dev/lis_robot` and `/robot`) so behavior stays aligned.

---

## Rendering Pipeline (WebGL2, 7 passes)

1. **Particle Update** (CPU) — update positions for all blobs & stars based on active movement paths
2. **Scene Render** (to FBO) — blobs as Gaussian-falloff instanced quads + stars as bright GL_POINTS, additive blending
3. **Bloom Pass** (3 FBOs) — bright-pass extract → horizontal Gaussian blur → vertical Gaussian blur
4. **Final Composite** (single fullscreen pass) — combines scene + bloom + dome mask + reflection + all overlays:
   - **Dome Mask** — bezier-curve-defined dome shape applied as alpha mask (sampled from texture)
   - **Reflection** — specular highlight (Gaussian spot) + Fresnel rim glow
   - **Overlays** — scanline sweep, film grain, CRT phosphor lines, spiral galaxy (each toggleable + per-param uniforms)
5. **Output** — composite writes directly to default framebuffer

> Note: Dome mask, reflection, and overlays are **not** separate render passes — they are all computed in the composite fragment shader using uniforms and the dome mask texture. The actual FBO passes are: scene → bright-pass → H-blur → V-blur → composite (5 draw calls, 4 FBOs).

### Aspect Ratio

- **`renderer.maintainAspectRatio`** (default `true`): When true, `resize()` constrains the canvas to a square using `Math.min(containerWidth, containerHeight)`, keeping the dome circular regardless of browser window shape. The canvas is centered in its flex container. When false, the canvas stretches to fill the container (dome may appear elliptical).

## Canonical Emotion Schema (EmotionSpecV1)

Use one exhaustive authoring contract for every emotion preset, then map to project-specific runtime structures.

### TypeScript Template

```ts
type PathKey =
  | "brownian" | "lissajous" | "orbital" | "scan" | "erratic" | "downward"
  | "pulse" | "converge" | "infinity" | "toroid" | "helix" | "vortex"
  | "rose" | "lorenz" | "atom" | "fibonacci" | "cascade" | "mobius"
  | "ripple" | "pendulum" | "trefoil" | "intenseFocus" | "standby";

type Hsl100 = { h: number; s: number; l: number }; // h 0..360, s/l 0..100

type MotionParams = {
  lissajousA: number;
  lissajousB: number;
  lissajousDelta: number;
  orbitalRadius: number;
  scanAngle: number;
  pulseFrequency: number;
  pulseAmplitude: number;
  convergeStrength: number;
  convergeTargetX: number;
  convergeTargetY: number;
  infinityScaleX: number;
  infinityScaleY: number;
  infinitySpread: number;
  infinityThickness: number;
  toroidRadius: number;
  toroidTubeRadius: number;
  toroidSphereRadius: number;
  helixRadius: number;
  helixPitch: number;
  helixSpeed: number;
  vortexTightness: number;
  vortexSpeed: number;
  rosePetals: number;
  lorenzScale: number;
  atomOrbits: number;
  fibonacciTurns: number;
  cascadeStreams: number;
  mobiusTwist: number;
  rippleFreq: number;
  rippleRings: number;
  pendulumDrift: number;
  trefoilScale: number;
  pulsarJetWidth: number;
  pulsarRotation: number;
  pulsarJetSpeed: number;
  pulsarPrecession: number;
};

interface EmotionSpecV1 {
  version: 1;
  id: string;
  label: string;
  accentHex: string;

  star: {
    count: number;
    size: number;
    speed: number;
    opacity: number; // 0..1
    twinkleRate: number;
    bloomRadius: number;
    color: Hsl100;
  };

  blob: {
    count: number;
    size: number;
    speed: number;
    opacity: number; // 0..1
    softness: number;
    bloomRadius: number;
    color: Hsl100;
  };

  bloom: {
    threshold: number;
    intensity: number;
    radius: number;
  };

  movement: {
    speed: number;
    centerBias: number;        // 0..1
    depthLayers: number;
    parallaxIntensity: number; // 0..1
    jitter: number;
    flicker: number;
    focusPull: number;

    // New canonical control: width of particle spread around a path centerline.
    pathThickness: number; // 0..1, higher = wider ribbon around path

    pathWeights: Record<PathKey, number>; // all 23 keys must exist
    pathThicknessByPath?: Partial<Record<PathKey, number>>;
    params: MotionParams;
  };

  behaviors: {
    betrayalHueSwing: boolean;
    sleepBreathingOpacity: boolean;
  };
}
```

### Normalization Rules

- Canonical color units are HSL with `s` and `l` in 0..100.
- LIS adapters convert saturation/lightness 0..1 <-> 0..100.
- Canonical movement names are normalized: `speed`, `pulseFrequency`, `pathWeights`.
- All 23 path keys are always present, clamped >= 0, then normalized so sum = 1.
- `movement.pathThickness` is clamped to `[0, 1]` with default `0.18`.
- Effective runtime thickness per path is:
  `effectiveThickness = pathThickness * (pathThicknessByPath[path] ?? 1)`.
- Missing fields are filled from schema defaults before runtime interpolation.

## Particle System

- **Blobs**: up to 200 max pool, configurable size/opacity/softness per emotion, Gaussian falloff edges, instanced quads
- **Stars**: up to 5000 max pool, configurable size/opacity/twinkle, GL_POINTS with core+glow falloff. **Base density: 3500, base size: 10** — all emotion presets scaled to range [3500–5000] so even the quietest emotion has a dense starfield. **Density = visible count at 100% dome scale.** Effective particle count (stars and blobs) is multiplied by `dome.scale`: at 50% scale → half the particles; at 150% scale → 1.5× the particles. This keeps visible density proportional to dome area.
- **23 movement path types**: `brownian` (calm), `lissajous` (anger — particles trace figure-8/infinity curves, not drawn shapes), `orbital` (thinking), `scan` (linear sweep), `erratic` (confusion), `downward` (sadness), `pulse` (speak/charge), `converge` (glare/threat), `infinity` (lemniscate of Bernoulli — stars trace a figure-∞ with variable thickness: thin at intersection, thick at lobes; spawned directly on the curve for tight clustering), `toroid` (2D projection of torus rotation — ~60% of particles orbit a ring, ~40% cluster in a central sphere; spawned on-curve for tight density), `helix` (double helix — two intertwined sinusoidal strands scrolling vertically; particles split evenly between strand 0 and strand 1 with 180° phase offset; spawned along strands), `vortex` (logarithmic spiral inward with increasing angular velocity; respawns at rim), `rose` (rhodonea curve r=cos(kθ) with configurable petal count; spawned on-curve), `lorenz` (Lorenz attractor 2D projection — chaotic bounded two-lobe trajectory), `atom` (Bohr model — multiple tilted elliptical orbits crossing at dense nucleus), `fibonacci` (golden-angle phyllotactic spiral — slowly rotating sunflower pattern; spawned on-pattern), `cascade` (multiple vertical streams with sinusoidal weaving; wraps at bottom), `mobius` (Möbius strip projected to 2D — twisted loop with half-turn), `ripple` (concentric oscillating rings — standing wave pattern), `pendulum` (coupled pendulum — Lissajous with slowly drifting δ; path morphs ellipse→figure-8→circle), `trefoil` (trefoil knot x=sin(t)+2sin(2t), y=cos(t)-2cos(2t); spawned on-curve), `intenseFocus` (constant-speed inward stream toward center; respawns at outer rim when reaching center — unbroken inflow visual), `standby` (pulsar star — dense core cluster with two opposing rotating jets emitting outward; respawns at center when reaching edge)
- Emotion presets control what % of particles follow which path type + their speed + path thickness (`movement.pathThickness`) — this is how Lissajous "patterns" emerge organically
- Particles are denser at dome center via Box-Muller Gaussian spawn distribution, with continuous depth value (0–1) controlling parallax size/opacity/speed scaling. There are 3-5 layers for "Depth Layers" and "Parallax".
- **Dome containment**: Particles that drift outside the dome boundary are respawned inside. Uses `Path2D` + `isPointInPath()` for shape-agnostic hit-testing (works for circles, ovals, hexagons, or any custom bezier shape). Spawn positions are retried up to 20 times to ensure they land inside the dome. This guarantees active count = visible count.
- **Visible count logging**: `console.log` every ~1 second reports visible star and blob counts.
- Dynamic slider reactivity: `baseSize`, `baseOpacity`, `softness`, and `twinkleSpeed` lerp toward current params each frame (not just at spawn time)
- Spawn rate: 10% of deficit per frame (min 10) for fast population at high counts
- **`particleSystem.layerEmotions`** (default `false`): When false, active particles gradually reassign their path types (~2/sec per particle) to match the current emotion's path weights — ensuring clean transitions. When true, existing particles keep their assigned paths and only newly spawned particles get the new emotion's paths, allowing emotions to layer on top of each other.
- GPU packing: Blob = 8 floats (x,y,size,r,g,b,opacity,softness), Star = 7 floats (x,y,size,r,g,b,opacity)

## 40 Emotion Presets

| # | Emotion | Color | Movement | Speed |
|---|---------|-------|----------|-------|
| 1 | Calm | Soft blue/white | Brownian | Very slow |
| 2 | Thinking | Purple/blue/cyan | Orbital | Medium |
| 3 | Curious | Bright blue/cyan | Brownian (faster) | Slow-Med |
| 4 | Speak | Blue/white | Pulse (synced) | Rhythmic |
| 5 | Scan | Green/cyan | Scan linear | Regular |
| 6 | Confusion | Yellow/mixed | Erratic | Chaotic |
| 7 | Sad | Deep blue/purple | Downward | Very slow |
| 8 | Charge | Dim blue/orange | Pulse (slow) | Very slow |
| 9 | Sleep | Very dim blue | Pulse (glacial) | Glacial |
| 10 | Angry | Red/orange | Lissajous (100%) | Fast |
| 11 | Threat/Glare | Deep red | Converge top | Fast/jerky |
| 12 | Bonding | Blue/white/pink | Pulse (heartbeat) | Slow rhythmic |
| 13 | Pain | Red/orange flicker | Erratic + flicker | Chaotic |
| 14 | Fear | Yellow/orange | Erratic (jitter) | High-freq |
| 15 | Playfulness | Multi-color | Bouncy random | Quick |
| 16 | Wonder | Bright cyan/white | Expanding waves | Medium |
| 17 | Nostalgia | Soft purple/warm | Slow waves | Slow |
| 18 | Determination | White/electric blue | Steady pulse | Steady |
| 19 | Exhaustion | Very dim blue | Brownian (sinking) | Very slow |
| 20 | Focus | White/green/blue | Converge center | Medium |
| 21 | Acceptance | Soft blue/white | Downward settle | Slow |
| 22 | Pride | White/golden | Radiate outward | Medium-fast |
| 23 | Loneliness | Dark blue + 1 spark | Minimal | Near-still |
| 24 | Protective | Blue + white highlights | Circular rings | Medium |
| 25 | Betrayal | Red ↔ cold blue flash | Erratic color shift | Fast |
| 26 | Infinity | Blue/purple + white | Infinity path (60%) + Brownian (40%) | Slow |
| 27 | Toroid | Blue/cyan + white | Toroid path (95%) + Brownian (5%) | Slow-Med |
| 28 | Helix | Blue/purple + white | Helix path (95%) + Brownian (5%) | Medium |
| 29 | Vortex | Purple/violet | Vortex spiral (95%) + Brownian (5%) | Medium |
| 30 | Rose | Pink/magenta + white | Rose curve (95%) + Brownian (5%) | Slow |
| 31 | Lorenz | Red/orange | Lorenz attractor (95%) + Brownian (5%) | Medium-fast |
| 32 | Atom | Cyan/teal + white | Atom orbits (95%) + Brownian (5%) | Medium |
| 33 | Fibonacci | Green/gold | Fibonacci spiral (95%) + Brownian (5%) | Slow |
| 34 | Cascade | Blue/steel | Cascade streams (95%) + Brownian (5%) | Medium |
| 35 | Möbius | Purple/violet + white | Möbius strip (95%) + Brownian (5%) | Slow-Med |
| 36 | Ripple | Cyan/aqua + white | Ripple rings (95%) + Brownian (5%) | Medium |
| 37 | Pendulum | Blue/lavender | Pendulum (95%) + Brownian (5%) | Slow |
| 38 | Trefoil | Purple/blue + white | Trefoil knot (95%) + Brownian (5%) | Slow-Med |
| 39 | Intense Focus | Teal/cyan + white | Intense Focus (100%) | Med |
| 40 | Standby | Pale blue/white | Standby (100%) | Med-Slow |

Transitions: HSL lerp for colors, gradual spawn/despawn for particle counts, path-type blending for movement, and `pathThickness` interpolation — all over configurable duration (0.1–3s). **Color pickers** in the Star and Blob attribute sections provide a visual hex color input that bidirectionally syncs with the HSL hue/saturation/intensity sliders in the color sections.

> Emotion #27 (Toroid): Stars flow in a 2D-projected torus rotation, with ~60% orbiting the toroidal ring and ~40% clustering in a central sphere. Both regions spawn at high density (5000 stars), matching the Infinity emotion’s visual density. Movement parameters: `toroidRadius` (ring distance from center), `toroidTubeRadius` (tube cross-section thickness), `toroidSphereRadius` (central sphere size).

> Emotion #28 (Helix): Stars move in a double helical pattern — two intertwined sinusoidal strands scrolling vertically through the dome. Particles are evenly split between the two strands (180° phase offset). High density (5000 stars) for tight, DNA-like visual. Movement parameters: `helixRadius` (horizontal amplitude of the helix), `helixPitch` (vertical scroll rate), `helixSpeed` (overall animation speed).

> Emotion #29 (Vortex): Logarithmic spiral — particles spin inward with increasing angular velocity, respawning at the rim when they reach center. Creates a whirlpool/drain funnel visual. Parameters: `vortexTightness` (inward pull rate), `vortexSpeed` (angular velocity).

> Emotion #30 (Rose): Rhodonea curve r=cos(kθ) — particles trace petal-shaped loops. Configurable petal count via `rosePetals` (default 5). Spawned directly on the curve.

> Emotion #31 (Lorenz): Lorenz attractor (σ=10, ρ=28, β=8/3) projected to 2D — chaotic but bounded two-lobe butterfly trajectory. Particles use depth as the hidden y-dimension for authentic 3D→2D projection.

> Emotion #32 (Atom): Bohr model — multiple tilted elliptical orbits (configurable via `atomOrbits`, default 4) crossing at a dense nucleus cluster. 15% of particles hover in the nucleus.

> Emotion #33 (Fibonacci): Golden-angle phyllotactic spiral — particles arranged in sunflower-seed pattern, slowly rotating. Organic, natural feel. Spawned directly on the pattern.

> Emotion #34 (Cascade): Multiple vertical streams (configurable via `cascadeStreams`, default 5) with sinusoidal weaving. Particles flow downward and wrap at the bottom. Waterfall visual.

> Emotion #35 (Möbius): Möbius strip projected to 2D — a twisted loop where particles follow a half-twist path. Creates an impossible-shape visual.

> Emotion #36 (Ripple): Concentric oscillating rings — standing wave pattern with configurable `rippleFreq` (oscillation speed) and `rippleRings` (number of rings). Sonar/ping visual.

> Emotion #37 (Pendulum): Coupled pendulum with slowly drifting phase delta (`pendulumDrift`). Path continuously morphs from ellipse → figure-8 → circle. Meditative, hypnotic.

> Emotion #38 (Trefoil): Trefoil knot (x=sin(t)+2sin(2t), y=cos(t)-2cos(2t)) projected to 2D — a three-lobed overhand knot path. Spawned on-curve for tight clustering.

> Emotion #39 (Intense Focus): Like Focus but with a constant, visible stream of stars flowing toward the center. Uses a dedicated `intenseFocus` movement path with strong constant-speed inward pull and automatic respawn at the dome rim when particles reach center — creating an unbroken inward-streaming visual. Higher density and speed than standard Focus.

> Emotion #40 (Standby): Pulsar star with emissions — dense bright core cluster (~20% of particles orbit tightly at center) with two opposing relativistic jets (~80% of particles) streaming outward along a slowly rotating beam axis. Jet particles respawn at the core when reaching the edge, creating continuous emission beams. Parameters: `pulsarJetWidth` (beam spread), `pulsarRotation` (beam axis rotation speed), `pulsarJetSpeed` (outward velocity). High bloom intensity and slight flicker for the pulsing star effect.

## Dome Shape Editor

- **5 base shape presets**: Circle, Oval, Teardrop, Egg, Rounded Rectangle — each defines initial bezier control points (6–8 points)
- **Bezier editor**: Toggle edit mode → control points appear as draggable handles on the canvas → cubic bezier interpolation defines dome mask path → real-time preview as you drag
- Path rasterized to an offscreen canvas, uploaded as WebGL texture for masking

## Control Panel (3 Layout Modes)

Toggle via header icons:
1. **Sidebar (right)** — default, canvas left / controls right
2. **Bottom panel** — canvas top / controls below
3. **Collapsible overlay** — full-screen canvas, floating gear icon opens a drawer

**Control sections:**
- Emotion grid (40 buttons)  |  Transition speed slider
- Dome shape (base shape dropdown + bezier edit toggle + scale slider)
- Star controls (size, density up to 5000, twinkle rate, opacity) + **color picker** (hex input synced to HSL sliders)
- Blob controls (size, density up to 20, softness, opacity) + **color picker** (hex input synced to HSL sliders)
- Star color (Hue, Saturation, Intensity, Bloom radius)
- Blob color (Hue, Saturation, Intensity, Bloom radius)
- Movement (center bias, depth layers, parallax intensity, path thickness) — for depth layers and parallax.
- Overlays:
  - Scanline sweep (toggle + intensity + speed)
  - Film grain (toggle + intensity + size)
  - CRT phosphor (toggle + intensity + line width)
  - **Spiral galaxy** (toggle + angle/tilt + density + glow + arms 1–12 + speed + radius) — procedural star-based galaxy rendered in composite shader, scales with dome, tilt controls perspective flattening
- Dome reflection (specular: X/Y position, size, intensity | Fresnel: width, intensity, hue color picker)

## File Structure

```
lis_robot/
├── index.html          # Layout, canvas, control panel HTML
├── styles.css          # 3 layout modes, dark theme, controls
├── js/
│   ├── main.js         # Bootstrap, render loop
│   ├── renderer.js     # WebGL2 context, shaders, FBOs, draw pipeline
│   ├── shaders.js      # All GLSL source strings
│   ├── particles.js    # Particle pool, blob/star types, 23 movement paths, path thickness support
│   ├── emotions.js     # Canonical EmotionSpecV1 adapter + state machine
│   ├── dome.js         # Shape presets, bezier editor, mask rasterization
│   ├── reflection.js   # Specular + Fresnel
│   ├── overlays.js     # Scanline, grain, CRT, spiral galaxy
│   └── controls.js     # UI wiring, layout switching
```

```
shared/
└── emotions/
  ├── emotion-spec.v1.schema.json   # Canonical schema (single source of truth)
  ├── emotion-presets.v1.json        # 40 canonical presets
  └── adapters.js                    # toLisRuntime() and toRobotRuntime()
```

Runtime files in each app remain vanilla HTML/CSS/JS + WebGL2, but consume shared canonical emotion assets.

---

## Steps

### Phase 1: WebGL Foundation (steps 1–5)

1. Create `index.html` with canvas + control panel skeleton
2. Create `styles.css` with 3-mode CSS Grid layout, dark theme
3. Create `js/shaders.js` — all GLSL: blob quad, star point, bloom (bright-pass + blur + composite), dome mask, reflection, overlays
4. Create `js/renderer.js` — WebGL2 init, shader compilation, FBO creation, multi-pass render orchestration
5. Create `js/main.js` — bootstrap + `requestAnimationFrame` loop

### Phase 2: Particle System (steps 6–7, depends on Phase 1)

6. Create `js/particles.js` — particle pool with typed arrays, blob/star configs, 23 movement path functions (`brownian`, `lissajous`, `orbital`, `scan`, `erratic`, `downward`, `pulse`, `converge`, `infinity`, `toroid`, `helix`, `vortex`, `rose`, `lorenz`, `atom`, `fibonacci`, `cascade`, `mobius`, `ripple`, `pendulum`, `trefoil`, `intenseFocus`, `standby`), center-bias spawning, on-curve spawning for infinity, toroid, helix, rose, trefoil, and fibonacci paths
7. Wire particles into renderer draw calls

### Phase 3: Canonical Emotion Engine (step 8, depends on Phase 2)

8. Create canonical `EmotionSpecV1` assets (`shared/emotions/emotion-spec.v1.schema.json` + `shared/emotions/emotion-presets.v1.json`) and adapters used by both `lis_robot/js/emotions.js` and `robot/js/simulation/emotions.js`; include normalized interpolation for movement-path blending and `pathThickness`

### Phase 4: Dome Shape & Reflection (steps 9–10, parallel with Phase 3)

9. Create `js/dome.js` — 5 base shapes as control point sets, cubic bezier eval, mask → texture, draggable editor overlay
10. Create `js/reflection.js` — specular + Fresnel computation

### Phase 5: Overlays (step 11, parallel with Phase 3–4)

11. Create `js/overlays.js` — scanline, grain, CRT as shader-uniform-driven effects

### Phase 6: Controls & Layout (steps 12–14, depends on all above)

12. Create `js/controls.js` — bind all UI elements to their systems, layout mode switching
13. Populate `index.html` with all control HTML (grouped sections)
14. Finalize `styles.css` — responsive, slider/button styling, all 3 modes

### Phase 7: Polish (steps 15–18, depends on Phase 6)

15. ~~Depth layering: 3–5 planes with parallax, size/opacity/speed scaling~~ → **Implemented as continuous depth (0–1)**: each particle gets a random depth value that scales size (40–100%), opacity (40–100%), and movement speed (40–100%). UI sliders for "Depth Layers" and "Parallax" exist but are **not yet wired** to any logic.
16. ~~Dome-edge light falloff~~ → **Implemented**: dome mask rasterizer applies a radial gradient via `destination-in` compositing for soft edge falloff.
17. ~~Color temperature depth cue (farther = blue-shifted)~~ → **Implemented**: `depthHueShift = p.depth * 15` shifts hue toward blue for deeper particles.
18. ~~Special behaviors: sleep breathing cycle, charge pulse indicator, speak rhythm simulation~~ → **Partially implemented**: Sleep/Charge use very slow pulse path (freq 0.2–0.4), Speak uses faster pulse (freq 2.5), Betrayal has special color oscillation in `EmotionEngine.update()`. No separate breathing/indicator animations beyond the path system.

---

## Verification

1. Open in browser → blue/white blobs + stars float slowly in dome with bloom glow
2. Click each of 40 emotion buttons → smooth transitions (no jarring pops)
3. Angry state → stars/blobs trace Lissajous paths (not drawn shapes)
4. Toggle dome edit mode → drag bezier points → mask updates in real-time
5. Switch sidebar → bottom → overlay → all render correctly
6. Move every slider (star size, blob density, color HSL, bloom) → immediate visual response (sliders dynamically lerp live particles)
7. Toggle each overlay independently → scanlines, grain, CRT, spiral galaxy visible at correct intensities
8. Adjust specular position/size and Fresnel width/color independently
9. Observe depth-based size/opacity scaling during particle movement
10. Verify 60fps on mid-range hardware (browser DevTools → Performance)
11. No-WebGL2 browser → meaningful error message shown (implemented in main.js)
12. Star density slider goes up to 5000 with fast spawn rate (10% of deficit/frame)
13. Spiral galaxy: toggle on → visible star-based spiral, angle slider flattens into oval (0°=edge-on, 90°=face-on), arms slider changes arm count, radius slider scales with dome
14. Increase/decrease `pathThickness` → path-following motions visibly widen/narrow while preserving core movement identity
15. Load same emotion id in both LIS and Robot runtimes → color, path blend, and thickness behavior match within agreed visual tolerance

---

## Decisions

- **WebGL2** required for multi-pass FBO bloom, instanced drawing, and shader overlays
- **RGBA16F float FBOs** preferred for bloom quality, with automatic **RGBA8 fallback** via `hasFloatFBO` flag when `EXT_color_buffer_float` is unavailable
- **Lissajous via movement paths** — particles move along parametric curves; no separate geometric shapes drawn
- **Bezier curve editor** for dome shape — Catmull-Rom spline converted to cubic beziers; base presets provide starting points
- **3 layout modes** all available, toggled by buttons
- **40 emotions** — full catalogue as first-class presets including Infinity (lemniscate path)
- **Canonical schema first** — all emotion values are authored in `EmotionSpecV1` and adapted per runtime to prevent LIS/Robot drift
- **No external dependencies** — pure vanilla JS
- **Spiral galaxy overlay** — procedural GLSL effect in composite shader (not a particle system); uses grid-based pseudo-random star placement along logarithmic spiral arms with cubed arm-proximity weighting; angle controls z-axis tilt (perspective flattening), scales with dome center/radius
- **Depth**: continuous 0–1 per particle (not discrete layers) — affects size, opacity, speed, and hue shift
- **Aspect ratio preservation**: `renderer.maintainAspectRatio = true` (default) keeps the canvas square so circular domes stay circular on any window size
- **Layered emotions**: `particleSystem.layerEmotions = false` (default) reassigns paths for clean transitions; set to `true` to layer new emotions on top of existing particle paths
- **Excluded from v1**: audio-reactive speak mode (mic/file input), preset save/load (JSON export), advanced mobile touch gestures for bezier editor (basic touch drag is included), discrete depth layer control (sliders exist but are non-functional)
