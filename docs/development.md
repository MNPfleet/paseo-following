# Development

## Requirements

- Node.js and npm (CI uses Node 22).
- Paseo 0.21.4 or newer for running the plugin.
- Optional: piper plus a voice model for read-aloud.
- Optional: Chromium/Chrome for regenerating the UI preview image.

## Local commands

```bash
npm install
npm run typecheck
npm test
```

`npm test` runs Node's test runner through `tsx` over `**/*.test.ts`. The suite includes pure model tests, server routing tests, a named regression suite, and a `react-test-renderer` hook test for the shared timeline store.

## CI

`.github/workflows/ci.yml` runs on every push and pull request:

- Ubuntu latest
- Node 22 with npm caching
- `npm ci`
- `npm run typecheck`
- `npm test`

## Install locally

From this checkout:

```bash
paseo plugin install /absolute/path/to/this/checkout
```

Reload after changing the plugin:

```bash
paseo plugin reload paseo-following
```

Check it:

```bash
paseo plugin ls paseo-following
```

If an older configuration still uses the previous plugin id, remove or migrate that configuration before reinstalling.

## Regenerate the UI preview

The source is `assets/ui-preview.html`; the captain's real screenshot is `assets/interface-card.png`.

```bash
chromium --headless=new --no-sandbox --disable-gpu --hide-scrollbars \
  --force-device-scale-factor=2 --window-size=540,350 \
  --screenshot=assets/ui-preview.png "file://$PWD/assets/ui-preview.html"
```

The preview uses invented agents, statuses and message text only.
