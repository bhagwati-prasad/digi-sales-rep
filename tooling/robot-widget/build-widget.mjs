import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, "..", "..");
const robotRoot = path.join(repoRoot, "robot");
const widgetRoot = path.join(repoRoot, "tooling", "robot-widget");

const sourceEmotionsPath = path.join(robotRoot, "js/simulation/emotions.js");
const generatedEmotionsPath = path.join(widgetRoot, "generated/emotions.generated.js");
const generatedWidgetConfigPath = path.join(widgetRoot, "generated/widget-config.generated.js");
const defaultOutfile = path.join(repoRoot, "robot-build/robot-widget.min.js");

const DEFAULT_WIDGET_OPTIONS = {
    showUi: false,
    transitionDuration: 0.9,
    densityScale: 0.24,
    pixelRatioCap: 1.5,
    layerEmotions: false,
    explicitStarDensityNormalization: true,
    overlays: {
        scanline: { enabled: false, intensity: 0.3, speed: 0.2 },
        grain: { enabled: false, intensity: 0.28, size: 0.5 },
        crt: { enabled: false, intensity: 0.2, lineWidth: 0.35 },
        galaxy: {
            enabled: false,
            angle: 0.12,
            tilt: 0.8,
            density: 0.42,
            glow: 0.5,
            arms: 4,
            speed: 0.2,
            radius: 0.72,
        },
    },
    reflection: {
        specular: {
            x: 0.34,
            y: 0.27,
            size: 0.18,
            intensity: 0.4,
        },
        fresnel: {
            width: 0.14,
            intensity: 0.34,
            color: {
                h: 200,
                s: 60,
                l: 72,
            },
        },
    },
};

const WIDGET_OPTION_KEYS = [
    "size",
    "showUi",
    "transitionDuration",
    "densityScale",
    "pixelRatioCap",
    "autoplayMs",
    "layerEmotions",
    "explicitStarDensityNormalization",
];

function isObject(value) {
    return !!value && typeof value === "object" && !Array.isArray(value);
}

function deepMerge(baseValue, patchValue) {
    if (!isObject(baseValue) || !isObject(patchValue)) {
        if (patchValue === undefined) {
            return baseValue;
        }
        return patchValue;
    }

    const merged = { ...baseValue };
    for (const [key, patchEntry] of Object.entries(patchValue)) {
        const baseEntry = merged[key];
        if (isObject(baseEntry) && isObject(patchEntry)) {
            merged[key] = deepMerge(baseEntry, patchEntry);
            continue;
        }
        merged[key] = patchEntry;
    }
    return merged;
}

function resolveUserPath(rawPath) {
    if (path.isAbsolute(rawPath)) {
        return rawPath;
    }

    return path.resolve(process.cwd(), rawPath);
}

function parseArgs(argv) {
    const args = {
        emotions: null,
        config: null,
        outfile: null,
        generateOnly: false,
        help: false,
    };

    for (let index = 0; index < argv.length; index += 1) {
        const token = argv[index];
        if (token === "--emotions") {
            args.emotions = argv[index + 1] ?? "";
            index += 1;
            continue;
        }

        if (token === "--outfile") {
            args.outfile = argv[index + 1] ?? "";
            index += 1;
            continue;
        }

        if (token === "--config") {
            args.config = argv[index + 1] ?? "";
            index += 1;
            continue;
        }

        if (token === "--generate-only") {
            args.generateOnly = true;
            continue;
        }

        if (token === "--help" || token === "-h") {
            args.help = true;
        }
    }

    return args;
}

function printUsage() {
    console.log("Usage: node ./tooling/robot-widget/build-widget.mjs [--config ./robot-widget/widget-config.example.json] [--emotions calm,thinking,focus] [--outfile robot-build/robot-widget.min.js] [--generate-only]");
    console.log("Environment fallback: EMOTIONS=calm,thinking,focus");
}

function parseEmotionIds(rawValue) {
    const ids = rawValue
        .split(",")
        .map((entry) => entry.trim())
        .filter(Boolean);

    return [...new Set(ids)];
}

async function readConfigFile(rawPath) {
    if (!rawPath || !rawPath.trim()) {
        throw new Error("--config requires a file path");
    }

    const configPath = resolveUserPath(rawPath.trim());
    const rawConfig = await readFile(configPath, "utf8");

    let parsed;
    try {
        parsed = JSON.parse(rawConfig);
    } catch (error) {
        throw new Error(`Invalid JSON in config file ${configPath}: ${error.message}`);
    }

    if (!isObject(parsed)) {
        throw new Error(`Config file ${configPath} must contain a JSON object`);
    }

    return {
        path: configPath,
        data: parsed,
    };
}

function resolvePresetById(emotionModule, emotionId) {
    const preset = emotionModule.getEmotionPreset(emotionId);
    if (!preset || preset.id !== emotionId) {
        throw new Error(`Unknown emotion id: ${emotionId}`);
    }

    return {
        id: preset.id,
        label: preset.label,
        accent: preset.accent,
        controls: preset.controls,
    };
}

function resolveEmotionEntry(entry, emotionModule, index) {
    if (typeof entry === "string") {
        const emotionId = entry.trim();
        if (!emotionId) {
            throw new Error(`Config emotion at index ${index} is empty`);
        }
        return resolvePresetById(emotionModule, emotionId);
    }

    if (!isObject(entry)) {
        throw new Error(`Config emotion at index ${index} must be a string id or object`);
    }

    const emotionId = typeof entry.id === "string" ? entry.id.trim() : "";
    if (!emotionId) {
        throw new Error(`Config emotion at index ${index} is missing a valid id`);
    }

    const basePreset = emotionModule.getEmotionPreset(emotionId);
    const hasBasePreset = !!basePreset && basePreset.id === emotionId;
    const mergedPreset = hasBasePreset
        ? deepMerge(basePreset, entry)
        : deepMerge({
            id: emotionId,
            label: emotionId,
            accent: "#7bb2ff",
            controls: null,
        }, entry);

    if (!isObject(mergedPreset.controls)) {
        throw new Error(`Config emotion '${emotionId}' must include a controls object`);
    }

    return {
        id: mergedPreset.id,
        label: mergedPreset.label || mergedPreset.id,
        accent: mergedPreset.accent || "#7bb2ff",
        controls: mergedPreset.controls,
    };
}

function collectConfigPresets(configData, emotionModule) {
    const entries = Array.isArray(configData.emotions)
        ? configData.emotions
        : (Array.isArray(configData.emotionIds) ? configData.emotionIds : null);

    if (!entries) {
        return null;
    }

    if (entries.length === 0) {
        throw new Error("Config emotion list cannot be empty");
    }

    const selected = [];
    const seen = new Set();

    entries.forEach((entry, index) => {
        const resolved = resolveEmotionEntry(entry, emotionModule, index);
        if (seen.has(resolved.id)) {
            return;
        }
        seen.add(resolved.id);
        selected.push(resolved);
    });

    if (selected.length === 0) {
        throw new Error("Config did not resolve to any valid emotion presets");
    }

    return selected;
}

function buildWidgetOptionOverrides(configData) {
    const overrides = {};

    for (const key of WIDGET_OPTION_KEYS) {
        if (configData[key] !== undefined) {
            overrides[key] = configData[key];
        }
    }

    if (isObject(configData.transition) && configData.transition.duration !== undefined) {
        overrides.transitionDuration = configData.transition.duration;
    }

    if (isObject(configData.overlays)) {
        overrides.overlays = configData.overlays;
    } else if (isObject(configData.overlay)) {
        overrides.overlays = configData.overlay;
    }

    if (isObject(configData.reflection)) {
        overrides.reflection = configData.reflection;
    }

    return overrides;
}

function resolveDefaultEmotionId(configData, selectedPresets) {
    if (typeof configData?.defaultEmotionId === "string") {
        const preferred = configData.defaultEmotionId.trim();
        if (preferred && selectedPresets.some((emotion) => emotion.id === preferred)) {
            return preferred;
        }
    }

    return selectedPresets[0].id;
}

function buildWidgetDefaults(configData, selectedPresets) {
    const configWidgetOptions = isObject(configData?.widgetOptions)
        ? configData.widgetOptions
        : {};

    const topLevelOverrides = configData
        ? buildWidgetOptionOverrides(configData)
        : {};

    return {
        defaultEmotionId: resolveDefaultEmotionId(configData, selectedPresets),
        widgetOptions: deepMerge(
            DEFAULT_WIDGET_OPTIONS,
            deepMerge(topLevelOverrides, configWidgetOptions),
        ),
    };
}

function toGeneratedSource(selectedPresets, defaultEmotionId) {
    const serializable = selectedPresets.map((preset) => ({
        id: preset.id,
        label: preset.label,
        accent: preset.accent,
        controls: preset.controls,
    }));

    return `/* This file is auto-generated by tooling/robot-widget/build-widget.mjs */\nexport const WIDGET_EMOTIONS = ${JSON.stringify(serializable, null, 4)};\n\nexport const DEFAULT_WIDGET_EMOTION_ID = ${JSON.stringify(defaultEmotionId)};\n`;
}

function toGeneratedConfigSource(widgetDefaults) {
    return `/* This file is auto-generated by tooling/robot-widget/build-widget.mjs */\nexport const WIDGET_BUILD_DEFAULTS = ${JSON.stringify(widgetDefaults, null, 4)};\n`;
}

const args = parseArgs(process.argv.slice(2));
if (args.help) {
    printUsage();
    process.exit(0);
}

const emotionModule = await import(pathToFileURL(sourceEmotionsPath).href);

const config = args.config
    ? await readConfigFile(args.config)
    : null;

const configPresets = config
    ? collectConfigPresets(config.data, emotionModule)
    : null;

const emotionListRaw = args.emotions ?? process.env.EMOTIONS ?? "calm,thinking,focus";
const emotionIds = parseEmotionIds(emotionListRaw);
if (!configPresets && emotionIds.length === 0) {
    throw new Error("No emotions selected. Pass --emotions calm,thinking,focus");
}

const selectedPresets = configPresets ?? emotionIds.map((emotionId) => resolvePresetById(emotionModule, emotionId));
const widgetDefaults = buildWidgetDefaults(config?.data, selectedPresets);

await mkdir(path.dirname(generatedEmotionsPath), { recursive: true });
await writeFile(
    generatedEmotionsPath,
    toGeneratedSource(selectedPresets, widgetDefaults.defaultEmotionId),
    "utf8",
);
await writeFile(generatedWidgetConfigPath, toGeneratedConfigSource(widgetDefaults), "utf8");

console.log(`Generated widget emotions: ${selectedPresets.map((emotion) => emotion.id).join(", ")}`);
if (config) {
    console.log(`Loaded widget config: ${path.relative(repoRoot, config.path)}`);
}

if (args.generateOnly) {
    process.exit(0);
}

let build;
try {
    ({ build } = await import("esbuild"));
} catch {
    console.error("esbuild is not installed. Run: cd tooling && npm install");
    process.exit(1);
}

const outFile = args.outfile
    ? (path.isAbsolute(args.outfile) ? args.outfile : path.join(repoRoot, args.outfile))
    : defaultOutfile;

await mkdir(path.dirname(outFile), { recursive: true });

await build({
    entryPoints: [path.join(widgetRoot, "src/entry.js")],
    outfile: outFile,
    bundle: true,
    minify: true,
    format: "iife",
    globalName: "RobotEmotionWidget",
    target: ["es2020"],
    legalComments: "none",
});

console.log(`Built embeddable widget bundle: ${path.relative(repoRoot, outFile)}`);
