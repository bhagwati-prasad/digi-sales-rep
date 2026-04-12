export const TAU = Math.PI * 2;

export function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
}

export function lerp(a, b, amount) {
    return a + (b - a) * amount;
}

export function damp(current, target, smoothing, dt) {
    return lerp(current, target, 1 - Math.exp(-smoothing * dt));
}

export function smoothstep(edge0, edge1, value) {
    const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
}

export function fract(value) {
    return value - Math.floor(value);
}

export function mod(value, divisor) {
    return ((value % divisor) + divisor) % divisor;
}

export function wrap01(value) {
    return mod(value, 1);
}

export function boxMullerGaussian() {
    let u = 0;
    let v = 0;
    while (u === 0) {
        u = Math.random();
    }
    while (v === 0) {
        v = Math.random();
    }
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * v);
}

export function randomRange(min, max) {
    return min + Math.random() * (max - min);
}

export function rotatePoint(x, y, angle) {
    const cosine = Math.cos(angle);
    const sine = Math.sin(angle);
    return {
        x: x * cosine - y * sine,
        y: x * sine + y * cosine,
    };
}

export function polarToCartesian(radius, angle) {
    return {
        x: Math.cos(angle) * radius,
        y: Math.sin(angle) * radius,
    };
}

export function normalizeWeights(weights) {
    const entries = Object.entries(weights).filter(([, value]) => value > 0);
    const total = entries.reduce((sum, [, value]) => sum + value, 0);
    if (total <= 0) {
        return Object.fromEntries(entries.map(([key]) => [key, 0]));
    }
    return Object.fromEntries(entries.map(([key, value]) => [key, value / total]));
}

export function pickWeighted(weights) {
    const normalized = normalizeWeights(weights);
    const roll = Math.random();
    let cursor = 0;
    for (const [key, weight] of Object.entries(normalized)) {
        cursor += weight;
        if (roll <= cursor) {
            return key;
        }
    }
    return Object.keys(normalized)[0] ?? null;
}