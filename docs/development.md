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

## UI preview assets

`assets/` holds the R2 creative-kit picks. Source SVGs and alternate variants live under `registry-creative-kit/` (`screenshots/`, `creative/`, `icons/`). The preview images use fictional agents, statuses and message text only.
