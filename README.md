# Adjourned case study

Adjourned is a native macOS app that turns a meeting transcript into follow-ups with owners, dates and sources, which you review before anything leaves your Mac. **[Read the case study](https://adjourned-case-study.netlify.app)**

![Adjourned dashboard](assets/screens/dashboard.png)

This repo holds the case study page and its eval data. The app's source is private.

## What to look at

- **The workflow:** the model proposes, code checks, you decide.
- **The evals:** targets set first, then results from the app's own code. Raw data is in [`data/eval.json`](data/eval.json) and [`data/guardrails.json`](data/guardrails.json).
- **The limits:** the page lists what hasn't been verified, including testing with real users.

## Run it

```bash
npm install
npm test
node build.mjs    # builds to dist/
```

The numbers on the page come from the data files at build time, and the build fails if any placeholder is left in.
