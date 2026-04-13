# Robot 75x75 Widget Export

This export flow builds a single embeddable JS file and now supports a full JSON config file for widget defaults and emotion controls.

## 1) Install Build Dependency

From the tooling folder:

```bash
cd tooling
npm install
```

## 2) Generate and Build with 3 Emotions

Example (calm, thinking, focus):

```bash
npm run robot:widget:build -- --emotions calm,thinking,focus
```

What this does:
- Generates `tooling/robot-widget/generated/emotions.generated.js` with only selected presets.
- Generates `tooling/robot-widget/generated/widget-config.generated.js` with widget default options.
- Bundles `tooling/robot-widget/src/entry.js` into one minified IIFE file.
- Writes output to `robot-build/robot-widget.min.js` by default.
- Exposes `window.RobotEmotionWidget` from the built file.

If you want a custom output location, pass `--outfile` with a path relative to the repo root.

## 3) Build from a Full Config File

Use `--config` to provide a complete robot-face configuration from JSON (star/blob/emotion/transition/movement/bloom/overlay/reflection):

```bash
npm run robot:widget:build -- --config ./robot-widget/widget-config.example.json
```

Config notes:
- `defaultEmotionId` selects the startup emotion.
- `widgetOptions` controls runtime defaults used by `create()`.
- `emotions` can be:
  - A string id (e.g. `"focus"`) to include an existing preset.
  - A full emotion object with `id`, `label`, `accent`, and full `controls`.
  - A partial object with `id` + partial `controls` to override an existing preset.
- Top-level convenience fields are also supported and merged into `widgetOptions`: `transitionDuration`, `densityScale`, `pixelRatioCap`, `showUi`, `layerEmotions`, `explicitStarDensityNormalization`, `overlay`/`overlays`, and `reflection`.

Precedence:
- If config includes `emotions`, that list is used.
- Otherwise `--emotions` (or `EMOTIONS`) is used.

See `robot-widget/widget-config.example.json` for a practical example.
See `robot-widget/widget-config.exhaustive.example.json` for an exhaustive all-fields sample.

## 4) Embed in Any Website

```html
<div id="robot-75"></div>
<script src="https://your-cdn.example.com/robot-widget.min.js"></script>
<script>
  const widget = window.RobotEmotionWidget.create({
    target: "#robot-75",
    size: 75,
    showUi: false,
    transitionDuration: 0.9
  });

  // Optional API
  // widget.setEmotion("thinking");
  // widget.nextEmotion();
  // widget.destroy();
</script>
```

`create(options)` still accepts overrides at runtime; those overrides are merged on top of defaults generated from your config file.

## API Surface

`window.RobotEmotionWidget` includes:
- `create(options)`
- `mount(target, options)`
- `getEmotionList()`
- `version`

Widget instance methods:
- `setEmotion(emotionId, options?)`
- `nextEmotion()`
- `previousEmotion()`
- `enableAutoplay(intervalMs)`
- `disableAutoplay()`
- `getEmotionList()`
- `destroy()`

## Performance Notes

The widget runtime is tuned for a 75x75 footprint:
- Reduced star/blob density for lower GPU cost.
- Overlays disabled by default.
- Pixel ratio capped (default `1.5`).
- WebGL resources are disposed on `destroy()`.
