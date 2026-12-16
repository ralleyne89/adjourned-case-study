import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isMet, formatValue, formatTarget, formatCounts, classifyNote, missBreakdown, validateEval } from '../src/render.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('met and missed follow the metric direction', () => {
  assert.equal(isMet({ value: 0.93, target: 0.85, higherIsBetter: true }), true);
  assert.equal(isMet({ value: 0.85, target: 0.85, higherIsBetter: true }), true);
  assert.equal(isMet({ value: 0.84, target: 0.85, higherIsBetter: true }), false);
  assert.equal(isMet({ value: 0.008, target: 0.02, higherIsBetter: false }), true);
  assert.equal(isMet({ value: 0.0385, target: 0, higherIsBetter: false }), false);
  assert.equal(isMet({ value: 0, target: 0, higherIsBetter: false }), true);
});

test('values, targets and counts are formatted for people', () => {
  const p = { unit: 'percent', value: 0.9333333, target: 0.85, higherIsBetter: true, numerator: 70, denominator: 75 };
  assert.equal(formatValue(p), '93.3%');
  assert.equal(formatTarget(p), '≥ 85%');
  assert.equal(formatCounts(p), '70 of 75');
  assert.equal(formatValue({ unit: 'percent', value: 1 }), '100%');
  assert.equal(formatTarget({ unit: 'percent', target: 0, higherIsBetter: false }), '0');
  assert.equal(formatValue({ unit: 'seconds', value: 8.19 }), '8.2 s');
  assert.equal(formatTarget({ unit: 'seconds', target: 60, higherIsBetter: false }), '≤ 60 s');
  assert.equal(formatCounts({}), '');
});

test('eval notes are grouped into miss kinds', () => {
  assert.equal(classifyNote('Rejected content appeared in an action: blog'), 'A rejected option reached an action');
  assert.equal(classifyNote('Action a1 owner: got none, expected Lena'), 'Owner left blank when a human would name one');
  assert.equal(classifyNote('Action a1 deadline: got none, expected Sunday night'), 'Deadline left blank when one was said');
  assert.equal(classifyNote('Action a8 deadline: got week of January 12, expected the week of January 12'), 'Deadline worded differently from the label');
  const b = missBreakdown([
    { id: 'x', notes: ['Extra action: A', 'Extra action: B'] },
    { id: 'y', notes: ['Extra action: C', 'Extra decision: D'] },
  ]);
  assert.equal(b[0].kind, 'Extra action the labels did not expect');
  assert.equal(b[0].count, 3);
  assert.deepEqual(b[0].cases, ['x', 'y']);
  assert.equal(b[0].examples.length, 2);
});

test('a malformed eval report is rejected with a reason', () => {
  assert.throws(() => validateEval({ model: 'm' }), /wrong shape/);
});

// Runs the real build in a temporary copy of the project so data/ and dist/ are untouched.
function buildCopy(mutate, args = []) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'adjourned-cs-'));
  for (const p of ['build.mjs', 'src', 'data', 'assets', 'package.json']) fs.cpSync(path.join(root, p), path.join(dir, p), { recursive: true });
  fs.symlinkSync(path.join(root, 'node_modules'), path.join(dir, 'node_modules'));
  if (mutate) mutate(dir);
  const env = { ...process.env, MUESLI_DIR: path.join(dir, 'no-muesli') };
  const res = spawnSync(process.execPath, ['build.mjs', ...args], { cwd: dir, encoding: 'utf8', env });
  return { dir, ...res };
}

const setTestCount = (value) => (dir) => {
  const f = path.join(dir, 'data', 'facts.json');
  const facts = JSON.parse(fs.readFileSync(f, 'utf8'));
  facts.testCount = value;
  fs.writeFileSync(f, JSON.stringify(facts));
};

test('production build fails while a TODO_ token remains', () => {
  const res = buildCopy(setTestCount('TODO_TEST_COUNT'));
  assert.notEqual(res.status, 0);
  assert.match(res.stderr, /TODO_TEST_COUNT/);
});

test('build renders eval numbers into the HTML', () => {
  const ok = buildCopy(setTestCount('999'));
  assert.equal(ok.status, 0, ok.stderr);
  const html = fs.readFileSync(path.join(ok.dir, 'dist', 'index.html'), 'utf8');
  const ev = JSON.parse(fs.readFileSync(path.join(ok.dir, 'data', 'eval.json'), 'utf8'));
  assert.ok(html.includes(ev.model));
  assert.ok(/>(Met|Missed)</.test(html));
  assert.ok(!/\{\{[A-Z_]+\}\}/.test(html));
  assert.ok(html.includes('999'));
  assert.ok(fs.existsSync(path.join(ok.dir, 'dist', 'vendor', 'ScrollTrigger.min.js')));
});

test('build fails with a clear message when eval data is missing', () => {
  const res = buildCopy((dir) => fs.rmSync(path.join(dir, 'data', 'eval.json')));
  assert.notEqual(res.status, 0);
  assert.match(res.stderr, /data\/eval\.json is missing/);
});
