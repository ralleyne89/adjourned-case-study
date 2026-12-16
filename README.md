# Adjourned case study

Static case-study page for Adjourned, the native macOS meeting-to-execution app.

## Build

```bash
npm install
node build.mjs            # production build into dist/
node build.mjs --draft    # preview: allows TODO_ tokens and marks the page as a draft
npm test                  # build and render tests
```

- Eval data is copied from `$MUESLI_DIR/Evals/followup/results/` (default `/Users/reggiealleyne/Projects/Muesli`) into `data/` when that folder exists. Otherwise the committed `data/eval.json` and `data/guardrails.json` are used. With neither, the build stops.
- `--eval <file.json>` builds a draft from a temporary eval report.
- Metric numbers are rendered into the HTML at build time.
- `data/facts.json` holds hand-entered facts. Any `TODO_` token left in the page fails the production build.
- `facts.json` `evalReading` is shown only when its `forRun` matches the eval report's `ranAt`. Re-running the eval hides it until it is rewritten.
- `assets/demo.mp4` is used when present; otherwise the poster `assets/demo-poster.png` is shown.
- Screenshots: `assets/screens/` (`dashboard.png`, `brief.png`, `draft.png`, `quality.png`); missing ones are skipped.

Netlify runs `node build.mjs` and publishes `dist/` (see `netlify.toml`).
