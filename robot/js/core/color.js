const clampUnit = (value) => Math.min(1, Math.max(0, value));

export function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
}

export function hslToRgb(hue, saturation, lightness) {
    const h = ((hue % 360) + 360) % 360 / 360;
    const s = clampUnit(saturation / 100);
    const l = clampUnit(lightness / 100);

    if (s === 0) {
        return [l, l, l];
    }

    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    const hue2rgb = (t) => {
        let wrapped = t;
        if (wrapped < 0) {
            wrapped += 1;
        }
        if (wrapped > 1) {
            wrapped -= 1;
        }
        if (wrapped < 1 / 6) {
            return p + (q - p) * 6 * wrapped;
        }
        if (wrapped < 1 / 2) {
            return q;
        }
        if (wrapped < 2 / 3) {
            return p + (q - p) * (2 / 3 - wrapped) * 6;
        }
        return p;
    };

    return [
        hue2rgb(h + 1 / 3),
        hue2rgb(h),
        hue2rgb(h - 1 / 3),
    ];
}

export function rgbToHsl(red, green, blue) {
    const r = clampUnit(red);
    const g = clampUnit(green);
    const b = clampUnit(blue);
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const lightness = (max + min) * 0.5;

    if (max === min) {
        return { h: 0, s: 0, l: lightness * 100 };
    }

    const delta = max - min;
    const saturation = lightness > 0.5 ? delta / (2 - max - min) : delta / (max + min);
    let hue;

    switch (max) {
        case r:
            hue = (g - b) / delta + (g < b ? 6 : 0);
            break;
        case g:
            hue = (b - r) / delta + 2;
            break;
        default:
            hue = (r - g) / delta + 4;
            break;
    }

    return {
        h: hue * 60,
        s: saturation * 100,
        l: lightness * 100,
    };
}

export function rgbToHex(red, green, blue) {
    const toHex = (value) => Math.round(clampUnit(value) * 255).toString(16).padStart(2, "0");
    return `#${toHex(red)}${toHex(green)}${toHex(blue)}`;
}

export function hexToRgb(hex) {
    const value = hex.trim().replace(/^#/, "");
    const normalized = value.length === 3
        ? value.split("").map((char) => `${char}${char}`).join("")
        : value;

    if (!/^[0-9a-fA-F]{6}$/.test(normalized)) {
        return null;
    }

    return [
        Number.parseInt(normalized.slice(0, 2), 16) / 255,
        Number.parseInt(normalized.slice(2, 4), 16) / 255,
        Number.parseInt(normalized.slice(4, 6), 16) / 255,
    ];
}

export function hexToHsl(hex) {
    const rgb = hexToRgb(hex);
    if (!rgb) {
        return null;
    }
    return rgbToHsl(rgb[0], rgb[1], rgb[2]);
}

export function hslToHex(hue, saturation, lightness) {
    const [red, green, blue] = hslToRgb(hue, saturation, lightness);
    return rgbToHex(red, green, blue);
}