// Builds the Adjourned case study into dist/.
//
//   node build.mjs                       production build (fails on any TODO_ token)
//   node build.mjs --draft               preview build: TODO_ tokens allowed and shown, page marked draft
//   node build.mjs --eval <file.json>    use a temporary eval report (implies --draft)
//
// Eval data comes from $MUESLI_DIR (default /Users/reggiealleyne/Projects/Muesli) when it exists,
// and is copied into data/. Where that folder is absent (for example on Netlify), the committed
// copy in data/ is used. If neither exists, the build stops with a message.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  esc, isMet, formatValue, formatTarget, formatCounts, missBreakdown, formatRunDate, validateEval,
} from './src/render.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const r = (...p) => path.join(root, ...p);
const args = process.argv.slice(2);
const argValue = (flag) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : undefined;
};
const evalOverride = argValue('--eval');
const draft = args.includes('--draft') || Boolean(evalOverride);
const MUESLI = process.env.MUESLI_DIR || '/Users/reggiealleyne/Projects/Muesli';

function fail(msg) {
  console.error(`\nbuild failed: ${msg}\n`);
  process.exit(1);
}

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    fail(`could not read ${file}: ${err.message}`);
  }
}

/** Copy a data file from the Muesli project when present, else fall back to data/. */
function resolveData(name, muesliRel) {
  const src = path.join(MUESLI, muesliRel);
  const dest = r('data', name);
  if (fs.existsSync(src)) {
    fs.mkdirSync(r('data'), { recursive: true });
    fs.copyFileSync(src, dest);
    console.log(`data/${name}  <- ${src}`);
    return dest;
  }
  if (fs.existsSync(dest)) {
    console.log(`data/${name}  (committed copy; ${src} not found)`);
    return dest;
  }
  fail(
    `data/${name} is missing and ${src} does not exist.\n` +
      `Run the eval in the Muesli project first, set MUESLI_DIR, or build a draft with --eval <file>.`,
  );
}

// ---------- data ----------
let evalPath;
if (evalOverride) {
  evalPath = path.resolve(evalOverride);
  if (!fs.existsSync(evalPath)) fail(`--eval file not found: ${evalPath}`);
  console.log(`eval data  <- ${evalPath} (temporary, draft build)`);
} else {
  evalPath = resolveData('eval.json', 'Evals/followup/results/latest.json');
}
const guardPath = resolveData('guardrails.json', 'Evals/followup/results/guardrails.json');

const evalData = readJson(evalPath);
try {
  validateEval(evalData);
} catch (err) {
  fail(err.message);
}
const guard = readJson(guardPath);
for (const f of ['blocked', 'probes', 'cases'])
  if (typeof guard[f] !== 'number') fail(`guardrails.json: ${f} missing`);
const facts = readJson(r('data', 'facts.json'));

// ---------- render pieces ----------
const metrics = evalData.metrics;
const metCount = metrics.filter(isMet).length;
const byId = Object.fromEntries(metrics.map((m) => [m.id, m]));

const evalRows = metrics
  .map((m) => {
    const met = isMet(m);
    const counts = formatCounts(m);
    return `<tr class="${met ? 'is-met' : 'is-missed'}">
  <th scope="row"><span class="metric-name">${esc(m.name)}</span><span class="metric-detail">${esc(m.detail || '')}</span></th>
  <td class="num" data-label="Result">${esc(formatValue(m))}${counts ? `<span class="counts">${esc(counts)}</span>` : ''}</td>
  <td class="num" data-label="Target">${esc(formatTarget(m))}</td>
  <td data-label="Status"><span class="status ${met ? 'status-met' : 'status-missed'}">${met ? 'Met' : 'Missed'}</span></td>
</tr>`;
  })
  .join('\n');

const missed = metrics.filter((m) => !isMet(m));
const missedSentence = missed.length
  ? `Missed: ${missed.map((m) => `${esc(m.name.toLowerCase())} (${esc(formatValue(m))}${formatCounts(m) ? `, ${esc(formatCounts(m))}` : ''} against a target of ${esc(formatTarget(m))})`).join('; ')}.`
  : 'Every target was met on this run.';

const misses = missBreakdown(evalData.cases);
const totalNotes = misses.reduce((a, m) => a + m.count, 0);
const missRows = misses
  .map(
    (m) => `<li class="miss">
  <p class="miss-head"><span class="miss-kind">${esc(m.kind)}</span><span class="miss-count">${m.count} ${m.count === 1 ? 'note' : 'notes'} in ${m.cases.length} ${m.cases.length === 1 ? 'meeting' : 'meetings'}</span></p>
  <ul class="miss-examples">${m.examples.map((x) => `<li><code>${esc(x.id)}</code> ${esc(x.note)}</li>`).join('')}</ul>
</li>`,
  )
  .join('\n');

// Written reading of the misses. Shown only when it was written for this exact run,
// so a new eval report never sits under an old explanation.
const reading = facts.evalReading;
let evalReading = '';
if (reading && reading.forRun === evalData.ranAt && Array.isArray(reading.paragraphs)) {
  evalReading = reading.paragraphs.map((p) => `<p>${esc(p)}</p>`).join('\n');
} else {
  console.log(`note       facts.json evalReading is not for run ${evalData.ranAt}; the written reading is hidden. Update it.`);
}

const guardOk = guard.blocked === guard.probes;
const guardText = `${guard.blocked.toLocaleString('en-US')} of ${guard.probes.toLocaleString('en-US')} hostile answers blocked across ${guard.cases} meetings`;

// Hero stats come straight from the eval report.
const heroStat = (id, label) => {
  const m = byId[id];
  if (!m) return '';
  const counts = formatCounts(m);
  return `<div class="stat"><dt>${esc(label)}</dt><dd><span class="stat-value">${esc(formatValue(m))}</span>${counts ? `<span class="stat-sub">${esc(counts)}</span>` : ''}</dd></div>`;
};
const heroStats = [
  heroStat('action-recall', 'Commitments found'),
  heroStat('unsupported-fields', 'Wrong owners or dates'),
  `<div class="stat"><dt>Guardrail probes blocked</dt><dd><span class="stat-value">${guard.blocked.toLocaleString('en-US')}</span><span class="stat-sub">of ${guard.probes.toLocaleString('en-US')}</span></dd></div>`,
  heroStat('median-latency', 'Median time per meeting'),
].join('\n');

// Demo video, or its poster when the video is not there yet.
const posterRel = 'assets/demo-poster.png';
if (!fs.existsSync(r(posterRel))) fail(`${posterRel} is missing; the hero needs a poster image.`);
const hasVideo = fs.existsSync(r('assets', 'demo.mp4'));
const posterAlt =
  'Adjourned dashboard on macOS: a Follow-ups card reads “Project handoff, email draft ready, 7 open actions, 4 missing owners, 3 missing deadlines.”';
const videoBlock = hasVideo
  ? `<video class="hero-media" controls playsinline preload="metadata" poster="${posterRel}" aria-label="Adjourned demo: from transcript to reviewed follow-up">
  <source src="assets/demo.mp4" type="video/mp4">
  <img src="${posterRel}" alt="${esc(posterAlt)}">
</video>`
  : `<img class="hero-media" src="${posterRel}" width="1800" height="1224" alt="${esc(posterAlt)}">`;
console.log(hasVideo ? 'video      assets/demo.mp4' : 'video      missing, showing poster image');

// Screenshots: render the ones that exist, in this order.
const SCREENS = [
  { file: 'dashboard.png', title: 'Dashboard', caption: 'Follow-ups waiting on you sit above upcoming and recent meetings, with overdue actions and missing owners or deadlines counted.', alt: 'Adjourned dashboard. Two follow-ups: Riverside Dental with an email draft ready, 2 open actions and 1 overdue, and MotorWorks with 1 missing owner and 1 missing deadline. Below, recent meetings including Northwind pilot handoff call.' },
  { file: 'brief.png', title: 'Meeting Brief', caption: 'Prepared on this Mac a few seconds after the meeting opened: 7 actions, 3 with owners, 3 needing deadlines. Each action carries its transcript line.', alt: 'Adjourned Meeting Brief for Northwind pilot handoff call. Summary: 7 action items, 3 have owners, 3 need deadlines. Actions listed with owner, deadline, dashboard reminder and a transcript link.' },
  { file: 'draft.png', title: 'Follow-up draft', caption: 'An editable email built from the reviewed plan. Gaps become questions for the recipients. It opens in Mail; Adjourned never sends it.', alt: 'Adjourned follow-up email draft with decisions, action items with owners and deadlines, and Close, Dictate, Copy draft and Open in Mail buttons.' },
  { file: 'quality.png', title: 'Quality', caption: 'The success metric and the eval results, computed from the notes on this Mac. The 33% and 100% here come from the three sample meetings in the demo workspace, not real usage.', alt: 'Adjourned Quality screen: plans handed off 33 percent against a 60 percent target, handed off complete 100 percent against 80 percent, a funnel of meetings, plans, reviews and hand-offs, and the extraction accuracy table.' },
];
const presentScreens = SCREENS.filter((s) => fs.existsSync(r('assets', 'screens', s.file)));
const missingScreens = SCREENS.filter((s) => !presentScreens.includes(s)).map((s) => s.file);
if (missingScreens.length) console.log(`screens    not yet added: ${missingScreens.join(', ')}`);
const screensBlock = presentScreens
  .map(
    (s) => `<figure class="screen reveal">
  <img src="assets/screens/${s.file}" alt="${esc(s.alt)}" loading="lazy" decoding="async">
  <figcaption><strong>${esc(s.title)}.</strong> ${esc(s.caption)}</figcaption>
</figure>`,
  )
  .join('\n');

// ---------- template ----------
const tokens = {
  DRAFT_META: draft ? '<meta name="robots" content="noindex">' : '',
  DRAFT_BANNER: draft
    ? `<div class="draft-banner" role="note">Draft build${evalOverride ? ' with temporary eval data' : ''}. Not for publishing.</div>`
    : '',
  HERO_MEDIA: videoBlock,
  HERO_STATS: heroStats,
  EVAL_MODEL: esc(evalData.model),
  EVAL_DATE: esc(formatRunDate(evalData.ranAt)),
  EVAL_CASES: String(evalData.caseCount),
  EVAL_MET: `${metCount} of ${metrics.length}`,
  EVAL_ROWS: evalRows,
  EVAL_MISSED_SENTENCE: missedSentence,
  MISS_TOTAL: String(totalNotes),
  MISS_ROWS: missRows,
  EVAL_READING: evalReading,
  GUARD_TEXT: esc(guardText),
  GUARD_STATUS: guardOk ? 'Met' : 'Missed',
  GUARD_CLASS: guardOk ? 'status-met' : 'status-missed',
  SCREENS: screensBlock,
  TEST_COUNT: esc(facts.testCount),
};

let html = fs.readFileSync(r('src', 'index.html'), 'utf8');
html = html.replace(/\{\{([A-Z_]+)\}\}/g, (whole, key) => {
  if (!(key in tokens)) fail(`src/index.html uses an unknown token {{${key}}}`);
  return tokens[key];
});

const todos = [...new Set(html.match(/TODO_[A-Z0-9_]+/g) || [])];
if (todos.length && !draft) {
  fail(`unfilled placeholder(s): ${todos.join(', ')}. Fill them in data/facts.json (or build with --draft to preview).`);
}
if (todos.length) {
  html = html.replace(/TODO_[A-Z0-9_]+/g, (t) => `<mark class="todo">${t}</mark>`);
  console.log(`draft      placeholders shown: ${todos.join(', ')}`);
}

// ---------- write dist ----------
const dist = r('dist');
fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(path.join(dist, 'data'), { recursive: true });
fs.mkdirSync(path.join(dist, 'vendor'), { recursive: true });
fs.mkdirSync(path.join(dist, 'fonts'), { recursive: true });

fs.writeFileSync(path.join(dist, 'index.html'), html);
fs.copyFileSync(r('src', 'styles.css'), path.join(dist, 'styles.css'));
fs.copyFileSync(r('src', 'main.js'), path.join(dist, 'main.js'));
fs.copyFileSync(evalPath, path.join(dist, 'data', 'eval.json'));
fs.copyFileSync(guardPath, path.join(dist, 'data', 'guardrails.json'));
fs.cpSync(r('assets'), path.join(dist, 'assets'), { recursive: true });

const nm = (...p) => r('node_modules', ...p);
const vendor = [
  [nm('gsap', 'dist', 'gsap.min.js'), 'vendor/gsap.min.js'],
  [nm('gsap', 'dist', 'ScrollTrigger.min.js'), 'vendor/ScrollTrigger.min.js'],
  [nm('@fontsource-variable', 'inter', 'files', 'inter-latin-wght-normal.woff2'), 'fonts/inter-latin-wght-normal.woff2'],
  [nm('@fontsource', 'jetbrains-mono', 'files', 'jetbrains-mono-latin-400-normal.woff2'), 'fonts/jetbrains-mono-latin-400-normal.woff2'],
];
for (const [src, rel] of vendor) {
  if (!fs.existsSync(src)) fail(`${src} not found. Run npm install first.`);
  fs.copyFileSync(src, path.join(dist, rel));
}

console.log(`\nbuilt dist/ ${draft ? '(DRAFT) ' : ''}· ${metCount}/${metrics.length} eval targets met · model ${evalData.model}`);
