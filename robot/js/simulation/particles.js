import { hslToRgb } from "../core/color.js";
import {
    TAU,
    boxMullerGaussian,
    clamp,
    damp,
    normalizeWeights,
    pickWeighted,
    polarToCartesian,
    randomRange,
    rotatePoint,
} from "../core/math.js";
import { MAX_PARTICLES } from "../core/state.js";

const PATHS = [
    "brownian",
    "lissajous",
    "orbital",
    "scan",
    "erratic",
    "downward",
    "pulse",
    "converge",
    "infinity",
    "toroid",
    "spring",
    "cylindrical",
    "helix",
    "vortex",
    "rose",
    "lorenz",
    "atom",
    "fibonacci",
    "cascade",
    "mobius",
    "ripple",
    "pendulum",
    "trefoil",
    "intenseFocus",
    "standby",
];

const PATH_INDEX = Object.fromEntries(PATHS.map((path, index) => [path, index]));
const PATH_COUNT = PATHS.length;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const NORMALIZATION_CURVE_PATHS = new Set([
    "lissajous",
    "orbital",
    "scan",
    "pulse",
    "converge",
    "infinity",
    "toroid",
    "spring",
    "cylindrical",
    "helix",
    "rose",
    "atom",
    "fibonacci",
    "mobius",
    "ripple",
    "pendulum",
    "trefoil",
]);

function createPool(maxCount, stride) {
    return {
        maxCount,
        count: 0,
        stride,
        x: new Float32Array(maxCount),
        y: new Float32Array(maxCount),
        vx: new Float32Array(maxCount),
        vy: new Float32Array(maxCount),
        age: new Float32Array(maxCount),
        phase: new Float32Array(maxCount),
        depth: new Float32Array(maxCount),
        seed: new Float32Array(maxCount),
        aux0: new Float32Array(maxCount),
        aux1: new Float32Array(maxCount),
        aux2: new Float32Array(maxCount),
        renderSize: new Float32Array(maxCount),
        renderOpacity: new Float32Array(maxCount),
        renderAux: new Float32Array(maxCount),
        pathIndex: new Uint8Array(maxCount),
        gpuData: new Float32Array(maxCount * stride),
    };
}

function positiveDeficitPath(deficits) {
    const eligible = [];
    let total = 0;
    for (let index = 0; index < deficits.length; index += 1) {
        const deficit = Math.max(0, deficits[index]);
        if (deficit > 0) {
            eligible.push([index, deficit]);
            total += deficit;
        }
    }
    if (total === 0) {
        return -1;
    }
    let roll = Math.random() * total;
    for (const [index, deficit] of eligible) {
        roll -= deficit;
        if (roll <= 0) {
            return index;
        }
    }
    return eligible[eligible.length - 1][0];
}

export class ParticleSystem {
    constructor(options = {}) {
        this.stars = createPool(MAX_PARTICLES.stars, 7);
        this.blobs = createPool(MAX_PARTICLES.blobs, 8);
        this.time = 0;
        this.logAccumulator = 0;
        this.enableStatsLog = !!options.enableStatsLog;
        this.pathCurrentCounts = new Int32Array(PATH_COUNT);
        this.pathDesiredCounts = new Int32Array(PATH_COUNT);
        this.pathDeficits = new Int32Array(PATH_COUNT);

        this.lastEmotionId = null;
        this.starDensityNormalization = {
            active: false,
            explicit: false,
            elapsed: 0,
            duration: 1,
        };
        this.starNormalizeEvenX = new Float32Array(MAX_PARTICLES.stars);
        this.starNormalizeEvenY = new Float32Array(MAX_PARTICLES.stars);
        this.starNormalizePathX = new Float32Array(MAX_PARTICLES.stars);
        this.starNormalizePathY = new Float32Array(MAX_PARTICLES.stars);
    }

    update(dt, controls, options) {
        this.time += dt;

        const dome = options.dome;
        const emotionId = options.emotionId ?? "";
        const layerEmotions = options.layerEmotions ?? false;
        const transitionDuration = options.transitionDuration ?? 1.5;
        const explicitStarDensityNormalization = options.explicitStarDensityNormalization ?? false;
        const starTarget = clamp(Math.round(controls.star.count * dome.scale), 0, this.stars.maxCount);
        const blobTarget = clamp(Math.round(controls.blob.count * dome.scale), 0, this.blobs.maxCount);

        let emotionChanged = false;

        if (this.lastEmotionId === null) {
            this.lastEmotionId = emotionId;
        } else if (emotionId !== this.lastEmotionId) {
            emotionChanged = true;
            this.lastEmotionId = emotionId;
        }

        this.reconcileCount(this.stars, starTarget, "star", controls, dome);
        this.reconcileCount(this.blobs, blobTarget, "blob", controls, dome);

        if (emotionChanged && !layerEmotions) {
            this.beginStarDensityNormalization(
                controls,
                dome,
                transitionDuration,
                explicitStarDensityNormalization,
            );
        }

        if (!layerEmotions) {
            if (!this.starDensityNormalization.active) {
                this.rebalancePaths(this.stars, controls, "star", dome, dt);
            }
            this.rebalancePaths(this.blobs, controls, "blob", dome, dt);
        }

        if (this.starDensityNormalization.active) {
            this.advanceStarDensityNormalization(dt, dome);
        }

        this.updatePool(this.stars, dt, controls, dome, "star");
        this.updatePool(this.blobs, dt, controls, dome, "blob");

        if (this.enableStatsLog) {
            this.logAccumulator += dt;
            if (this.logAccumulator >= 1) {
                this.logAccumulator = 0;
                console.log(`visible stars=${this.stars.count} blobs=${this.blobs.count}`);
            }
        }

        return {
            starData: this.stars.gpuData,
            starCount: this.stars.count,
            blobData: this.blobs.gpuData,
            blobCount: this.blobs.count,
        };
    }

    beginStarDensityNormalization(controls, dome, transitionDuration, explicitMode) {
        const count = this.stars.count;
        if (count <= 0) {
            this.starDensityNormalization.active = false;
            return;
        }

        const normalizedWeights = normalizeWeights(controls.movement.pathWeights);

        this.starDensityNormalization.active = true;
        this.starDensityNormalization.explicit = explicitMode;
        this.starDensityNormalization.elapsed = 0;
        this.starDensityNormalization.duration = Math.max(0.2, transitionDuration);

        for (let index = 0; index < count; index += 1) {
            const rank = (index + 0.5) / count;
            const evenPoint = this.computeEvenDomePoint(index, count, dome);
            this.starNormalizeEvenX[index] = evenPoint.x;
            this.starNormalizeEvenY[index] = evenPoint.y;

            const nextPath = this.pickPathForRank(normalizedWeights, rank);

            // Reset phase so next-emotion stream targets are decoupled from previous-emotion layout.
            this.stars.phase[index] = Math.random() * TAU;
            this.assignPathState(this.stars, index, nextPath, controls, dome, "star", false);
            // Some stochastic/flow paths do not have a static curve target; using even spread
            // avoids temporary center clumps during cross-emotion normalization.
            const target = NORMALIZATION_CURVE_PATHS.has(nextPath)
                ? this.computeCurveTarget(nextPath, this.stars, index, controls, 0, controls.movement.speed)
                : evenPoint;

            if (this.isOutsideDome(dome, target.x, target.y)) {
                const fallback = this.spawnInsideDome(dome, controls.movement.centerBias);
                this.starNormalizePathX[index] = fallback.x;
                this.starNormalizePathY[index] = fallback.y;
            } else {
                this.starNormalizePathX[index] = target.x;
                this.starNormalizePathY[index] = target.y;
            }
        }
    }

    advanceStarDensityNormalization(dt, dome) {
        const state = this.starDensityNormalization;
        if (!state.active) {
            return;
        }

        state.elapsed += dt;
        const progress = clamp(state.elapsed / state.duration, 0, 1);
        // Explicit mode keeps the two-stage intent but continuously blends into
        // path targets so there is no visible pause at the phase boundary.
        const pathBlend = state.explicit ? clamp((progress - 0.35) / 0.65, 0, 1) : 1;
        const smoothing = state.explicit ? 9.2 : 8.5;
        const blend = 1 - Math.exp(-smoothing * dt);

        for (let index = 0; index < this.stars.count; index += 1) {
            const targetX = this.starNormalizeEvenX[index]
                + (this.starNormalizePathX[index] - this.starNormalizeEvenX[index]) * pathBlend;
            const targetY = this.starNormalizeEvenY[index]
                + (this.starNormalizePathY[index] - this.starNormalizeEvenY[index]) * pathBlend;

            this.stars.x[index] += (targetX - this.stars.x[index]) * blend;
            this.stars.y[index] += (targetY - this.stars.y[index]) * blend;
            this.stars.vx[index] *= Math.exp(-8 * dt);
            this.stars.vy[index] *= Math.exp(-8 * dt);

            if (this.isOutsideDome(dome, this.stars.x[index], this.stars.y[index])) {
                const fallback = this.spawnInsideDome(dome, 0.4);
                this.stars.x[index] = fallback.x;
                this.stars.y[index] = fallback.y;
            }
        }

        if (progress >= 1) {
            for (let index = 0; index < this.stars.count; index += 1) {
                this.stars.x[index] = this.starNormalizePathX[index];
                this.stars.y[index] = this.starNormalizePathY[index];
            }
            state.active = false;
        }
    }

    pickPathForRank(normalizedWeights, rank) {
        let cumulative = 0;

        for (const pathKey of PATHS) {
            const weight = normalizedWeights[pathKey] ?? 0;
            if (weight <= 0) {
                continue;
            }

            cumulative += weight;
            if (rank <= cumulative) {
                return pathKey;
            }
        }

        return "brownian";
    }

    computeEvenDomePoint(index, count, dome) {
        const angle = index * GOLDEN_ANGLE;
        const radius = Math.sqrt((index + 0.5) / count) * dome.scale * 0.94;
        const x = Math.cos(angle) * radius;
        const y = Math.sin(angle) * radius;

        if (!this.isOutsideDome(dome, x, y)) {
            return { x, y };
        }

        return this.spawnInsideDome(dome, 0.25);
    }

    reconcileCount(pool, targetCount, kind, controls, dome) {
        if (targetCount === pool.count) {
            return;
        }

        if (targetCount > pool.count) {
            const deficit = targetCount - pool.count;
            const spawnMinimum = kind === "star" ? 10 : 1;
            const spawnStep = Math.min(deficit, Math.max(spawnMinimum, Math.ceil(deficit * 0.1)));
            for (let index = 0; index < spawnStep; index += 1) {
                const particleIndex = pool.count + index;
                const pathKey = pickWeighted(controls.movement.pathWeights);
                this.spawnParticle(pool, particleIndex, kind, controls, dome, pathKey ?? "brownian");
            }
            pool.count += spawnStep;
            return;
        }

        const excess = pool.count - targetCount;
        const despawnMinimum = kind === "star" ? 10 : 1;
        const despawnStep = Math.min(excess, Math.max(despawnMinimum, Math.ceil(excess * 0.1)));
        pool.count -= despawnStep;
    }

    rebalancePaths(pool, controls, kind, dome, dt) {
        const normalizedWeights = normalizeWeights(controls.movement.pathWeights);
        this.pathCurrentCounts.fill(0);
        this.pathDesiredCounts.fill(0);
        this.pathDeficits.fill(0);

        for (let index = 0; index < pool.count; index += 1) {
            this.pathCurrentCounts[pool.pathIndex[index]] += 1;
        }

        let assigned = 0;
        for (let pathIndex = 0; pathIndex < PATH_COUNT; pathIndex += 1) {
            const pathKey = PATHS[pathIndex];
            const desired = Math.floor((normalizedWeights[pathKey] ?? 0) * pool.count);
            this.pathDesiredCounts[pathIndex] = desired;
            assigned += desired;
        }
        if (pool.count > 0) {
            this.pathDesiredCounts[PATH_INDEX.brownian] += pool.count - assigned;
        }

        for (let pathIndex = 0; pathIndex < PATH_COUNT; pathIndex += 1) {
            this.pathDeficits[pathIndex] = this.pathDesiredCounts[pathIndex] - this.pathCurrentCounts[pathIndex];
        }

        for (let index = 0; index < pool.count; index += 1) {
            if (Math.random() > dt * 2) {
                continue;
            }

            const currentPathIndex = pool.pathIndex[index];
            if (this.pathCurrentCounts[currentPathIndex] <= this.pathDesiredCounts[currentPathIndex]) {
                continue;
            }

            const nextPathIndex = positiveDeficitPath(this.pathDeficits);
            if (nextPathIndex === -1 || nextPathIndex === currentPathIndex) {
                continue;
            }

            this.pathCurrentCounts[currentPathIndex] -= 1;
            this.pathDeficits[currentPathIndex] += 1;
            this.pathCurrentCounts[nextPathIndex] += 1;
            this.pathDeficits[nextPathIndex] -= 1;
            this.assignPathState(pool, index, PATHS[nextPathIndex], controls, dome, kind, false);
        }
    }

    spawnParticle(pool, index, kind, controls, dome, pathKey) {
        pool.age[index] = 0;
        pool.phase[index] = Math.random() * TAU;
        pool.seed[index] = Math.random();
        pool.depth[index] = Math.random();
        pool.vx[index] = 0;
        pool.vy[index] = 0;
        pool.aux0[index] = Math.random();
        pool.aux1[index] = Math.random();
        pool.aux2[index] = Math.random();

        this.assignPathState(pool, index, pathKey, controls, dome, kind, true);

        const baseSize = kind === "star" ? controls.star.size : controls.blob.size;
        const baseOpacity = kind === "star" ? controls.star.opacity : controls.blob.opacity;
        const baseAux = kind === "star" ? controls.star.twinkleRate : controls.blob.softness;

        pool.renderSize[index] = baseSize;
        pool.renderOpacity[index] = baseOpacity;
        pool.renderAux[index] = baseAux;
    }

    assignPathState(pool, index, pathKey, controls, dome, kind, spawnFresh) {
        pool.pathIndex[index] = PATH_INDEX[pathKey] ?? PATH_INDEX.brownian;
        pool.age[index] = spawnFresh ? 0 : pool.age[index];
        pool.phase[index] = spawnFresh ? Math.random() * TAU : pool.phase[index];

        switch (pathKey) {
            case "toroid":
                pool.aux0[index] = pool.seed[index] < 0.6 ? 0 : 1;
                break;
            case "spring":
            case "cylindrical":
                pool.aux0[index] = pool.seed[index] < 0.5 ? 0 : 1;
                break;
            case "helix":
                pool.aux0[index] = pool.seed[index] < 0.5 ? 0 : 1;
                pool.aux1[index] = randomRange(-0.5, 0.5);
                pool.aux2[index] = randomRange(-1, 1);
                break;
            case "atom":
                {
                    const orbitFamilies = Math.max(3, Math.round(controls.movement.atomOrbits));
                    pool.aux0[index] = Math.floor(pool.seed[index] * orbitFamilies);
                    pool.aux1[index] = (pool.aux0[index] / orbitFamilies) * Math.PI;
                    pool.aux2[index] = Math.random() * TAU;
                }
                break;
            case "cascade":
                pool.aux0[index] = Math.floor(pool.seed[index] * Math.max(1, controls.movement.cascadeStreams));
                break;
            case "ripple":
                pool.aux0[index] = 1 + Math.floor(pool.seed[index] * Math.max(1, controls.movement.rippleRings));
                break;
            case "standby":
                pool.aux0[index] = pool.seed[index] < 0.2 ? 0 : (pool.seed[index] < 0.6 ? 1 : -1);
                pool.aux1[index] = spawnFresh ? randomRange(0.02, 0.12) : pool.aux1[index];
                break;
            case "vortex":
                pool.aux0[index] = spawnFresh ? randomRange(0.82, 0.98) : Math.hypot(pool.x[index], pool.y[index]);
                break;
            case "intenseFocus":
                pool.aux0[index] = spawnFresh ? randomRange(0.84, 0.98) : Math.hypot(pool.x[index], pool.y[index]);
                break;
            case "lorenz":
                pool.aux0[index] = randomRange(-10, 10);
                pool.aux1[index] = randomRange(-10, 10);
                pool.aux2[index] = randomRange(16, 30);
                break;
            default:
                break;
        }

        if (spawnFresh) {
            const snapped = this.snapPositionForPath(pathKey, pool, index, controls, dome);
            pool.x[index] = snapped.x;
            pool.y[index] = snapped.y;
        }

        if (!this.isOutsideDome(dome, pool.x[index], pool.y[index])) {
            return;
        }

        const fallback = this.spawnInsideDome(dome, controls.movement.centerBias);
        pool.x[index] = fallback.x;
        pool.y[index] = fallback.y;
    }

    snapPositionForPath(pathKey, pool, index, controls, dome) {
        switch (pathKey) {
            case "infinity":
            case "toroid":
            case "spring":
            case "cylindrical":
            case "helix":
            case "rose":
            case "atom":
            case "fibonacci":
            case "mobius":
            case "ripple":
            case "pendulum":
            case "trefoil":
                return this.computeCurveTarget(pathKey, pool, index, controls, 1 / 60, controls.movement.speed);
            case "vortex": {
                const angle = pool.phase[index];
                const radius = pool.aux0[index];
                return polarToCartesian(radius, angle);
            }
            case "intenseFocus": {
                const angle = pool.phase[index];
                const radius = pool.aux0[index];
                return polarToCartesian(radius, angle);
            }
            case "standby": {
                if (pool.aux0[index] === 0) {
                    return { x: randomRange(-0.05, 0.05), y: randomRange(-0.05, 0.05) };
                }
                const axis = pool.aux0[index] > 0 ? 0 : Math.PI;
                const base = polarToCartesian(pool.aux1[index], axis);
                return { x: base.x, y: base.y };
            }
            case "cascade": {
                const streams = Math.max(1, Math.floor(controls.movement.cascadeStreams));
                const xBase = streams === 1
                    ? 0
                    : -0.84 + (pool.aux0[index] / Math.max(1, streams - 1)) * 1.68;
                return { x: xBase, y: randomRange(-1, 1) };
            }
            case "downward":
                return this.spawnInsideDome(dome, controls.movement.centerBias * 0.7);
            case "lorenz":
                return { x: pool.aux0[index] * 0.03, y: (pool.aux2[index] - 22) * 0.04 };
            default:
                return this.spawnInsideDome(dome, controls.movement.centerBias);
        }
    }

    spawnInsideDome(dome, centerBias) {
        const gaussianChance = 0.4 + centerBias * 0.4;

        for (let attempt = 0; attempt < 20; attempt += 1) {
            let x;
            let y;
            if (Math.random() < gaussianChance) {
                const spread = 0.22 + (1 - centerBias) * 0.22;
                x = boxMullerGaussian() * spread;
                y = boxMullerGaussian() * spread;
            } else {
                const angle = Math.random() * TAU;
                const radius = Math.sqrt(Math.random()) * dome.scale * 0.95;
                x = Math.cos(angle) * radius;
                y = Math.sin(angle) * radius;
            }

            if (!this.isOutsideDome(dome, x, y)) {
                return { x, y };
            }
        }

        return { x: 0, y: 0 };
    }

    isOutsideDome(dome, x, y) {
        if (Math.abs(x) > dome.scale * 1.08 || Math.abs(y) > dome.scale * 1.08) {
            return true;
        }

        const safeRadius = dome.scale * 0.42;
        if (x * x + y * y < safeRadius * safeRadius) {
            return false;
        }

        return !dome.containsLocal(x, y);
    }

    updatePool(pool, dt, controls, dome, kind) {
        const normalizingStars = kind === "star" && this.starDensityNormalization.active;

        for (let index = 0; index < pool.count; index += 1) {
            pool.age[index] += dt;

            const depthValue = this.getDepthValue(pool.depth[index], controls.movement.depthLayers);
            const depthFactor = this.getDepthFactor(depthValue, controls.movement.parallaxIntensity);
            const kindControls = kind === "star" ? controls.star : controls.blob;
            const pathKey = PATHS[pool.pathIndex[index]];
            const speedVariance = this.getPathSpeedVariance(kind, pathKey, pool, index);
            const speed = controls.movement.speed * kindControls.speed * depthFactor * speedVariance;

            if (!normalizingStars) {
                this.updatePath(pathKey, pool, index, dt, speed, controls, dome);

                if (this.isOutsideDome(dome, pool.x[index], pool.y[index])) {
                    this.spawnParticle(pool, index, kind, controls, dome, pathKey);
                }
            }

            this.packParticle(pool, index, controls, kind, dt, depthValue, depthFactor);
        }
    }

    getDepthValue(depth, depthLayers) {
        const layers = Math.max(1, Math.round(depthLayers));
        const stepped = (Math.floor(depth * layers) + 0.5) / layers;
        return layers > 1 ? depth * 0.55 + stepped * 0.45 : depth;
    }

    getDepthFactor(depthValue, parallaxIntensity) {
        const parallax = clamp(parallaxIntensity, 0, 1);
        return clamp((0.42 - parallax * 0.08) + depthValue * (0.56 + parallax * 0.42), 0.35, 1.18);
    }

    getPathSpeedVariance(kind, pathKey, pool, index) {
        if (kind !== "star") {
            return 1;
        }

        const seed = pool.seed[index];
        let baseVariance = 0.82 + seed * 0.36;

        // Keep center-focused paths tighter while still breaking lockstep motion.
        if (pathKey === "converge" || pathKey === "atom" || pathKey === "standby") {
            baseVariance = clamp(baseVariance, 0.9, 1.12);
        }

        const drift = 0.94 + 0.06 * Math.sin(
            this.time * (0.45 + seed * 0.65) + pool.phase[index] * 0.2,
        );
        return clamp(baseVariance * drift, 0.72, 1.28);
    }

    updatePath(pathKey, pool, index, dt, speed, controls, dome) {
        switch (pathKey) {
            case "brownian":
                this.stepBrownian(pool, index, dt, speed, controls.movement.jitter * 0.8);
                return;
            case "erratic":
                this.stepBrownian(pool, index, dt, speed, controls.movement.jitter * 2.1);
                pool.phase[index] += dt * speed * 3.6;
                pool.x[index] += Math.sin(pool.phase[index] * 3 + pool.seed[index] * 20) * dt * 0.1;
                pool.y[index] += Math.cos(pool.phase[index] * 4 + pool.seed[index] * 17) * dt * 0.1;
                return;
            case "downward":
                pool.phase[index] += dt * speed * 0.9;
                pool.y[index] += dt * speed * 0.52;
                pool.x[index] = damp(
                    pool.x[index],
                    Math.sin(pool.phase[index] + pool.seed[index] * 8) * 0.18,
                    6,
                    dt,
                );
                if (pool.y[index] > dome.scale * 1.05) {
                    const respawn = this.spawnInsideDome(dome, controls.movement.centerBias);
                    pool.x[index] = respawn.x;
                    pool.y[index] = -dome.scale;
                }
                return;
            case "cascade":
                this.stepCascade(pool, index, dt, speed, controls, dome);
                return;
            case "cylindrical":
                this.stepCylindrical(pool, index, dt, speed, controls);
                return;
            case "helix":
                this.stepHelix(pool, index, dt, speed, controls);
                return;
            case "vortex":
                this.stepVortex(pool, index, dt, speed, controls);
                return;
            case "lorenz":
                this.stepLorenz(pool, index, dt, speed, controls);
                return;
            case "intenseFocus":
                this.stepIntenseFocus(pool, index, dt, speed, controls);
                return;
            case "standby":
                this.stepStandby(pool, index, dt, speed, controls);
                return;
            default: {
                const target = this.computeCurveTarget(pathKey, pool, index, controls, dt, speed);
                const jitter = pathKey === "scan" ? 0.01 : controls.movement.jitter * 0.12;
                this.followTarget(pool, index, target, dt, speed, 8, jitter);
            }
        }
    }

    stepBrownian(pool, index, dt, speed, jitter) {
        const noiseScale = jitter * (0.5 + pool.depth[index] * 0.5);
        pool.vx[index] += randomRange(-1, 1) * noiseScale * dt;
        pool.vy[index] += randomRange(-1, 1) * noiseScale * dt;
        pool.vx[index] *= Math.exp(-2.2 * dt);
        pool.vy[index] *= Math.exp(-2.2 * dt);
        pool.x[index] += pool.vx[index] * speed * dt * 2.6;
        pool.y[index] += pool.vy[index] * speed * dt * 2.6;
    }

    stepCascade(pool, index, dt, speed, controls, dome) {
        const streamCount = Math.max(1, Math.floor(controls.movement.cascadeStreams));
        const xBase = streamCount === 1
            ? 0
            : -0.84 + (pool.aux0[index] / Math.max(1, streamCount - 1)) * 1.68;
        pool.phase[index] += dt * speed * 2.2;
        pool.y[index] += dt * speed * 0.6;
        pool.x[index] = xBase + Math.sin(pool.phase[index] + pool.seed[index] * 10) * 0.08;

        if (pool.y[index] > dome.scale * 1.05) {
            pool.y[index] = -dome.scale;
        }
    }

    stepCylindrical(pool, index, dt, speed, controls) {
        const strandOffset = pool.aux0[index] === 0 ? 0 : Math.PI;
        pool.aux2[index] += dt * speed * controls.movement.cylindricalPitch * controls.movement.cylindricalSpeed * 0.24;
        if (pool.aux2[index] > 1.04) {
            pool.aux2[index] = -1.04;
        }

        const axis = clamp(pool.aux2[index], -1, 1);
        const twist =
            axis * TAU * 1.4
            + this.time * controls.movement.cylindricalSpeed * TAU * 0.38
            + pool.aux1[index]
            + strandOffset;

        pool.x[index] = Math.cos(twist) * controls.movement.cylindricalRadius;
        pool.y[index] = axis * 0.9;
    }

    stepHelix(pool, index, dt, speed, controls) {
        const strandOffset = pool.aux0[index] === 0 ? 0 : Math.PI;
        pool.aux2[index] += dt * speed * controls.movement.helixSpeed * 0.42;
        if (pool.aux2[index] > 1) {
            pool.aux2[index] -= 2;
        }

        const axis = clamp(pool.aux2[index], -1, 1);
        const strandPhase = axis * controls.movement.helixPitch * TAU + strandOffset;
        const tubeOffset = pool.aux1[index] * controls.movement.helixWave * 0.24;
        const radius = controls.movement.helixRadius + tubeOffset;

        pool.x[index] = Math.sin(strandPhase) * radius;
        pool.y[index] = clamp(axis * 0.9 + Math.cos(strandPhase) * tubeOffset * 0.28, -0.95, 0.95);
    }

    stepVortex(pool, index, dt, speed, controls) {
        pool.phase[index] += dt * speed * (1.6 + (1 - pool.aux0[index]) * controls.movement.vortexSpeed * 2.8);
        pool.aux0[index] -= dt * speed * controls.movement.vortexTightness * 0.18;
        if (pool.aux0[index] < 0.04) {
            pool.aux0[index] = randomRange(0.82, 0.98);
        }
        const position = polarToCartesian(pool.aux0[index], pool.phase[index]);
        pool.x[index] = position.x;
        pool.y[index] = position.y;
    }

    stepLorenz(pool, index, dt, speed, controls) {
        const sigma = 10;
        const rho = 28;
        const beta = 8 / 3;
        const simX = pool.aux0[index];
        const simY = pool.aux1[index];
        const simZ = pool.aux2[index];
        const step = dt * speed * 0.8;

        pool.aux0[index] += sigma * (simY - simX) * step;
        pool.aux1[index] += (simX * (rho - simZ) - simY) * step;
        pool.aux2[index] += (simX * simY - beta * simZ) * step;

        const scale = controls.movement.lorenzScale;
        pool.x[index] = clamp(pool.aux0[index] * scale, -0.92, 0.92);
        pool.y[index] = clamp((pool.aux2[index] - 24) * scale * 0.58, -0.92, 0.92);

        if (!Number.isFinite(pool.x[index]) || !Number.isFinite(pool.y[index])) {
            pool.aux0[index] = randomRange(-10, 10);
            pool.aux1[index] = randomRange(-10, 10);
            pool.aux2[index] = randomRange(16, 30);
            pool.x[index] = 0;
            pool.y[index] = 0;
        }
    }

    stepIntenseFocus(pool, index, dt, speed, controls) {
        pool.aux0[index] -= dt * speed * controls.movement.focusPull * 0.24;
        pool.phase[index] += dt * speed * 0.5;
        if (pool.aux0[index] < 0.04) {
            pool.aux0[index] = randomRange(0.82, 0.98);
            pool.phase[index] = Math.random() * TAU;
        }
        const position = polarToCartesian(pool.aux0[index], pool.phase[index]);
        pool.x[index] = position.x;
        pool.y[index] = position.y;
    }

    stepStandby(pool, index, dt, speed, controls) {
        const mode = pool.aux0[index];
        const rotation = this.time * controls.movement.pulsarRotation * 2;

        if (mode === 0) {
            const target = this.computeCurveTarget("orbital", pool, index, {
                ...controls,
                movement: {
                    ...controls.movement,
                    orbitalRadius: 0.08,
                },
            }, dt, speed);
            this.followTarget(pool, index, target, dt, speed, 14, 0.02);
            return;
        }

        pool.aux1[index] += dt * speed * controls.movement.pulsarJetSpeed * 0.5;
        if (pool.aux1[index] > 1.04) {
            pool.aux1[index] = randomRange(0.02, 0.1);
        }

        const axis = rotation + (mode > 0 ? 0 : Math.PI);
        const direction = polarToCartesian(pool.aux1[index], axis);
        const offsetMagnitude = Math.sin(pool.phase[index] + this.time * 8 + pool.seed[index] * 20)
            * controls.movement.pulsarJetWidth
            * 0.6;
        const perpendicular = rotatePoint(0, offsetMagnitude, axis);
        pool.x[index] = direction.x + perpendicular.x;
        pool.y[index] = direction.y + perpendicular.y;
    }

    followTarget(pool, index, target, dt, speed, stiffness, jitter) {
        const dx = target.x - pool.x[index];
        const dy = target.y - pool.y[index];
        pool.vx[index] += dx * stiffness * dt;
        pool.vy[index] += dy * stiffness * dt;
        pool.vx[index] += randomRange(-1, 1) * jitter * dt;
        pool.vy[index] += randomRange(-1, 1) * jitter * dt;
        const drag = Math.exp(-4 * dt);
        pool.vx[index] *= drag;
        pool.vy[index] *= drag;
        pool.x[index] += pool.vx[index] * speed * dt * 2.4;
        pool.y[index] += pool.vy[index] * speed * dt * 2.4;
    }

    computeCurveTarget(pathKey, pool, index, controls, dt, speed) {
        const p = pool.phase[index];
        const seed = pool.seed[index];
        const depth = pool.depth[index];
        pool.phase[index] += this.phaseAdvance(pathKey, seed, dt, speed);

        switch (pathKey) {
            case "lissajous": {
                return {
                    x: Math.sin(p * controls.movement.lissajousA + seed * TAU) * 0.74,
                    y: Math.sin(p * controls.movement.lissajousB + controls.movement.lissajousDelta) * 0.66,
                };
            }
            case "orbital": {
                const radius = controls.movement.orbitalRadius * (0.72 + depth * 0.25);
                return {
                    x: Math.cos(p + seed * TAU) * radius,
                    y: Math.sin(p + seed * TAU) * radius * 0.82,
                };
            }
            case "scan": {
                const sweep = ((p / Math.PI) % 2) - 1;
                const rotated = rotatePoint(sweep * 1.06, Math.sin(p * 0.45 + seed * 8) * 0.42, controls.movement.scanAngle);
                return rotated;
            }
            case "pulse": {
                const radius = 0.14 + (0.18 + depth * 0.42) * (0.5 + 0.5 * Math.sin(p * controls.movement.pulseFrequency));
                return polarToCartesian(radius, seed * TAU + p * 0.24);
            }
            case "converge": {
                const convergeStrength = clamp(
                    controls.movement.convergeStrength ?? controls.movement.focusPull ?? 0.6,
                    0,
                    1,
                );
                const targetY = controls.movement.convergeTargetY ?? -0.08;
                const spread = 0.32 * (1 - convergeStrength * 0.8);
                const angle = seed * TAU;
                // Center-heavy radial profile: densest at core, thinning toward edge.
                const radialSeed = clamp(pool.aux0[index], 0, 1);
                const radialBias = 1.35 + convergeStrength * 1.15;
                const radial = Math.pow(radialSeed, radialBias);
                let centerX = Math.cos(angle) * spread * radial;
                let centerY = targetY + Math.sin(angle) * spread * radial;

                if (pool === this.stars && convergeStrength > 0.7) {
                    // Keep the absolute center stable by applying less jitter to core particles.
                    const jitterScale = 0.2 + radial * 0.8;
                    const jitterRadius = randomRange(0, (0.004 + controls.movement.jitter * 0.05) * jitterScale);
                    const jitterAngle = randomRange(0, TAU);
                    centerX += Math.cos(jitterAngle) * jitterRadius;
                    centerY += Math.sin(jitterAngle) * jitterRadius;
                }

                return { x: centerX, y: centerY };
            }
            case "infinity": {
                const a = 0.7;
                const denom = 1 + Math.sin(p) * Math.sin(p);
                const thickness = controls.movement.infinityThickness * (0.3 + depth * 0.7);
                return {
                    x: (a * Math.cos(p)) / denom,
                    y: (a * Math.sin(p) * Math.cos(p)) / denom + Math.sin(p * 2 + seed * 40) * thickness,
                };
            }
            case "toroid": {
                if (pool.aux0[index] === 0) {
                    const ringRadius = controls.movement.toroidRadius + Math.sin(p * 2 + seed * 9) * controls.movement.toroidTubeRadius;
                    return {
                        x: Math.cos(p) * ringRadius,
                        y: Math.sin(p) * ringRadius * 0.82,
                    };
                }
                const sphereRadius = controls.movement.toroidSphereRadius * (0.35 + depth * 0.65);
                return {
                    x: Math.cos(p * 1.2 + seed * 12) * sphereRadius,
                    y: Math.sin(p * 0.9 + seed * 8) * sphereRadius,
                };
            }
            case "spring": {
                const strandOffset = pool.aux0[index] === 0 ? 0 : Math.PI;
                const progress = ((this.time * controls.movement.springPitch * controls.movement.springSpeed + seed * 2 + strandOffset) % 2) - 1;
                return {
                    x: Math.sin(p + strandOffset) * controls.movement.springRadius,
                    y: progress,
                };
            }
            case "cylindrical": {
                const strandOffset = pool.aux0[index] === 0 ? 0 : Math.PI;
                const travel = this.time * controls.movement.cylindricalSpeed;
                const axisFlow =
                    ((seed * 2 + travel * controls.movement.cylindricalPitch + pool.aux2[index] * 0.2) % 2)
                    - 1;
                const twist =
                    axisFlow * TAU * 1.4
                    + travel * TAU * 0.38
                    + pool.aux1[index]
                    + strandOffset;

                return {
                    x: Math.cos(twist) * controls.movement.cylindricalRadius,
                    y: clamp(axisFlow * 0.9, -0.95, 0.95),
                };
            }
            case "helix": {
                const strandOffset = pool.aux0[index] === 0 ? 0 : Math.PI;
                const axisFlow = clamp(pool.aux2[index], -1, 1);
                const strandPhase = axisFlow * controls.movement.helixPitch * TAU + strandOffset;
                const tubeOffset = pool.aux1[index] * controls.movement.helixWave * 0.24;
                const radius = controls.movement.helixRadius + tubeOffset;

                return {
                    x: Math.sin(strandPhase) * radius,
                    y: clamp(axisFlow * 0.9 + Math.cos(strandPhase) * tubeOffset * 0.28, -0.95, 0.95),
                };
            }
            case "rose": {
                const radius = Math.cos(controls.movement.rosePetals * p) * 0.74;
                return {
                    x: Math.cos(p) * radius,
                    y: Math.sin(p) * radius,
                };
            }
            case "atom": {
                const orbitFamilies = Math.max(3, Math.round(controls.movement.atomOrbits));
                const orbitIndex = pool.aux0[index] % orbitFamilies;
                const familyAngle = (orbitIndex / orbitFamilies) * Math.PI;
                const theta = p + pool.aux2[index];

                // Keep a small nucleus cluster while the rest follow react-like crossing ellipses.
                if (seed < 0.08) {
                    const nucleusPhase = theta * 2.1 + seed * 41;
                    // Center-heavy nucleus profile with no minimum radius floor.
                    const nucleusSeed = clamp(seed / 0.08, 0, 1);
                    const nucleusRadius = Math.pow(nucleusSeed, 1.9) * 0.072 * (0.92 + depth * 0.12);
                    let nucleusX = Math.cos(nucleusPhase) * nucleusRadius;
                    let nucleusY = Math.sin(nucleusPhase) * nucleusRadius;

                    if (pool === this.stars) {
                        // Preserve peak density at center by reducing jitter for inner-core stars.
                        const nucleusNorm = clamp(nucleusRadius / 0.072, 0, 1);
                        const jitterScale = 0.2 + nucleusNorm * 0.8;
                        const jitterRadius = randomRange(0, (0.006 + controls.movement.jitter * 0.035) * jitterScale);
                        const jitterAngle = randomRange(0, TAU);
                        nucleusX += Math.cos(jitterAngle) * jitterRadius;
                        nucleusY += Math.sin(jitterAngle) * jitterRadius;
                    }

                    return { x: nucleusX, y: nucleusY };
                }

                const orbitRadius = 0.46 * (0.82 + depth * 0.22);
                const ellipseY = orbitRadius * 0.34;
                return rotatePoint(
                    Math.cos(theta) * orbitRadius,
                    Math.sin(theta) * ellipseY,
                    familyAngle,
                );
            }
            case "fibonacci": {
                const n = 1 + Math.floor(seed * 3000);
                const radius = Math.sqrt(n / 3000) * 0.86;
                const angle = n * GOLDEN_ANGLE + this.time * controls.movement.fibonacciTurns * 0.35;
                return {
                    x: Math.cos(angle) * radius,
                    y: Math.sin(angle) * radius,
                };
            }
            case "mobius": {
                // A Möbius strip with a single twist, parameterized by p from 0 to 2π. Path of mobius strip.
                const twist = p * 0.5 + controls.movement.mobiusTwist;
                const volume = clamp(controls.movement.mobiusVolume ?? 1, 0.4, 3);
                const baseX = 0.52;
                const baseY = 0.24;
                const stripWidthX = 0.18 * volume;
                const stripWidthY = 0.34 * volume;
                return {
                    x: Math.cos(p) * (baseX + stripWidthX * Math.cos(twist)),
                    y: Math.sin(p) * (baseY + stripWidthY * Math.sin(twist)),
                };
            }
            case "ripple": {
                const ringRadius = (pool.aux0[index] / (controls.movement.rippleRings + 1)) * 0.86;
                const radius = ringRadius + Math.sin(this.time * controls.movement.rippleFreq * 4 + seed * TAU) * 0.05;
                return {
                    x: Math.cos(p) * radius,
                    y: Math.sin(p) * radius,
                };
            }
            case "pendulum": {
                const delta = Math.sin(this.time * controls.movement.pendulumDrift + seed * TAU) * 1.2;
                return {
                    x: Math.sin(p) * 0.72,
                    y: Math.sin(p * 2 + delta) * 0.62,
                };
            }
            case "trefoil": {
                const x = (Math.sin(p) + 2 * Math.sin(2 * p)) * controls.movement.trefoilScale;
                const y = (Math.cos(p) - 2 * Math.cos(2 * p)) * controls.movement.trefoilScale;
                return { x, y };
            }
            default:
                return { x: 0, y: 0 };
        }
    }

    phaseAdvance(pathKey, seed, dt, speed) {
        switch (pathKey) {
            case "lissajous":
                return dt * speed * 2.4 * (0.9 + seed * 0.5);
            case "orbital":
                return dt * speed * 2 * (0.8 + seed * 0.5);
            case "scan":
                return dt * speed * 2.2;
            case "pulse":
                return dt * speed * 2.8;
            case "infinity":
                return dt * speed * 2.1;
            case "toroid":
                return dt * speed * 2;
            case "spring":
                return dt * speed * 2.4;
            case "cylindrical":
                return dt * speed * 1.7;
            case "helix":
                return dt * speed * 1.2;
            case "rose":
                return dt * speed * 1.8;
            case "atom":
                return dt * speed * 2.2;
            case "fibonacci":
                return dt * speed * 0.5;
            case "mobius":
                return dt * speed * 1.9;
            case "ripple":
                return dt * speed * 2;
            case "pendulum":
                return dt * speed * 1.5;
            case "trefoil":
                return dt * speed * 1.8;
            default:
                return dt * speed * 2;
        }
    }

    packParticle(pool, index, controls, kind, dt, depthValue, depthFactor) {
        const baseControls = kind === "star" ? controls.star : controls.blob;
        const hue = baseControls.color.h + depthValue * 15 + (pool.seed[index] - 0.5) * (kind === "star" ? 8 : 5);
        const saturation = baseControls.color.s;
        const lightness = clamp(baseControls.color.l * (0.78 + depthValue * 0.32), 0, 100);
        const [red, green, blue] = hslToRgb(hue, saturation, lightness);

        let twinkleRate = 0;
        let flicker = 1 + Math.sin(this.time * 1.6 + pool.seed[index] * 100) * controls.movement.flicker;
        let twinklePulse = 1;

        if (kind === "star") {
            twinkleRate = Math.max(0, baseControls.twinkleRate);
            const twinkleRateVariance = 0.55 + pool.seed[index] * 2.9;
            const starTwinkleRate = twinkleRate * twinkleRateVariance;
            const twinkleFrequency = 1 + starTwinkleRate * 4;
            const twinklePhase = this.time * twinkleFrequency + pool.seed[index] * 100;
            const sizeResponse = clamp((baseControls.size - 3.5) / 8, 0, 1);
            const twinkleDepth = twinkleRate <= 0
                ? 0
                : clamp((0.05 + controls.movement.flicker * (0.72 + twinkleRate * 0.45)) * (1 + sizeResponse * 0.85), 0.03, 0.85);
            flicker = 1 + Math.sin(twinklePhase) * twinkleDepth;
            twinklePulse = 1 + Math.sin(twinklePhase + 1.3) * twinkleDepth * (0.08 + sizeResponse * 0.18);

            // Let faster stars respond slightly faster so the per-star rate spread stays visible.
            twinkleRate = starTwinkleRate;
        }
        const bloomSizeBoost = kind === "star"
            ? 1 + baseControls.bloomRadius / 85
            : 1 + baseControls.bloomRadius / 220;

        let sizeTarget = baseControls.size
            * bloomSizeBoost
            * (kind === "star" ? (0.46 + depthValue * 0.62) : (0.52 + depthValue * 0.46));

        if (kind === "star") {
            sizeTarget *= twinklePulse;
        }

        const opacityTarget = baseControls.opacity * depthFactor * flicker;
        const auxTarget = kind === "star"
            ? baseControls.twinkleRate
            : baseControls.softness * (0.7 + (1 - depthValue) * 0.4);

        const renderSmoothing = kind === "star"
            ? 8 + twinkleRate * 2
            : 7;

        pool.renderSize[index] = damp(pool.renderSize[index], sizeTarget, renderSmoothing, dt);
        pool.renderOpacity[index] = damp(pool.renderOpacity[index], opacityTarget, renderSmoothing, dt);
        pool.renderAux[index] = damp(pool.renderAux[index], auxTarget, 7, dt);

        let renderX = pool.x[index];
        let renderY = pool.y[index];
        let renderSize = pool.renderSize[index];
        let renderOpacity = pool.renderOpacity[index];

        if (kind === "star") {
            const pathKey = PATHS[pool.pathIndex[index]];
            const pathWeight = controls.movement.pathWeights[pathKey] ?? 0;
            const isStreamPath = pathKey !== "brownian" && pathKey !== "erratic" && pathKey !== "downward";

            if (isStreamPath && pathWeight > 0.4) {
                // Render stars around a tiny rotating tube cross-section to avoid flat, paper-like ribbons.
                const mobiusVolume = clamp(controls.movement.mobiusVolume ?? 1, 0.4, 3);
                const pathVolumeBoost = pathKey === "mobius" ? mobiusVolume : 1;
                const tubeRadius =
                    (0.003 + controls.movement.jitter * 0.016 + controls.star.size * 0.0004)
                    * (0.5 + depthValue * 0.9)
                    * pathVolumeBoost;
                const tubePhase =
                    this.time * (0.7 + pathWeight * 0.9)
                    + pool.seed[index] * TAU * 5
                    + pool.phase[index] * 0.55;
                const tubeDepth = Math.sin(tubePhase);
                const yFlatten = 0.38 + (1 - depthValue) * 0.26;

                renderX += Math.cos(tubePhase) * tubeRadius;
                renderY += tubeDepth * tubeRadius * yFlatten;
                renderSize *= 0.96 + (tubeDepth * 0.08 + 0.08);
                renderOpacity = clamp(renderOpacity * (0.9 + (tubeDepth * 0.06 + 0.06)), 0, 1.25);
            }
        }

        const offset = index * pool.stride;
        pool.gpuData[offset + 0] = renderX;
        pool.gpuData[offset + 1] = renderY;
        pool.gpuData[offset + 2] = renderSize;
        pool.gpuData[offset + 3] = red;
        pool.gpuData[offset + 4] = green;
        pool.gpuData[offset + 5] = blue;
        pool.gpuData[offset + 6] = renderOpacity;

        if (kind === "blob") {
            pool.gpuData[offset + 7] = pool.renderAux[index];
        }
    }
}