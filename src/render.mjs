// Pure helpers that turn eval data into HTML. Imported by build.mjs and tests.

export const esc = (s) =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const trim1 = (n) => {
  const r = Math.round(n * 10) / 10;
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
};

const fmtInt = (n) => Number(n).toLocaleString('en-US');

/** A metric passes when it reaches its target in the right direction. */
export function isMet(m) {
  const eps = 1e-9;
  return m.higherIsBetter ? m.value + eps >= m.target : m.value - eps <= m.target;
}

/** Value as shown in the table, e.g. "93.3%" or "8.2 s". */
export function formatValue(m) {
  if (m.unit === 'seconds') return `${trim1(m.value)} s`;
  if (m.unit === 'percent') return `${trim1(m.value * 100)}%`;
  return trim1(m.value);
}

/** Target as shown in the table, e.g. "≥ 85%", "≤ 60 s", "0". */
export function formatTarget(m) {
  const op = m.higherIsBetter ? '≥' : '≤';
  if (m.unit === 'seconds') return `${op} ${trim1(m.target)} s`;
  if (m.unit === 'percent') {
    if (!m.higherIsBetter && m.target === 0) return '0';
    return `${op} ${trim1(m.target * 100)}%`;
  }
  return `${op} ${trim1(m.target)}`;
}

/** "70 of 75" when the metric carries counts, else "". */
export function formatCounts(m) {
  if (typeof m.numerator === 'number' && typeof m.denominator === 'number') {
    return `${fmtInt(m.numerator)} of ${fmtInt(m.denominator)}`;
  }
  return '';
}

const NOTE_KINDS = [
  { re: /^Rejected content/i, kind: 'A rejected option reached an action' },
  { re: /^Extra action/i, kind: 'Extra action the labels did not expect' },
  { re: /^Extra decision/i, kind: 'Extra decision the labels did not expect' },
  { re: /^Extra question/i, kind: 'Extra open question the labels did not expect' },
  { re: /\bowner: got none\b/i, kind: 'Owner left blank when a human would name one' },
  { re: /\bowner: got\b/i, kind: 'Wrong owner' },
  { re: /\bdeadline: got none\b/i, kind: 'Deadline left blank when one was said' },
  { re: /\bdeadline: got\b/i, kind: 'Deadline worded differently from the label' },
  { re: /^Missed|not found/i, kind: 'Labeled item not found' },
];

export function classifyNote(note) {
  for (const k of NOTE_KINDS) if (k.re.test(note)) return k.kind;
  return 'Other';
}

/** Group every case note by kind, most frequent first. */
export function missBreakdown(cases) {
  const map = new Map();
  for (const c of cases || []) {
    for (const note of c.notes || []) {
      const kind = classifyNote(note);
      if (!map.has(kind)) map.set(kind, { kind, count: 0, cases: new Set(), examples: [] });
      const e = map.get(kind);
      e.count += 1;
      e.cases.add(c.id);
      if (e.examples.length < 2) e.examples.push({ id: c.id, note });
    }
  }
  return [...map.values()]
    .map((e) => ({ ...e, cases: [...e.cases] }))
    .sort((a, b) => b.count - a.count || a.kind.localeCompare(b.kind));
}

export function formatRunDate(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) throw new Error(`eval.json ranAt is not a date: ${iso}`);
  return d.toLocaleDateString('en-US', { timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric' });
}

/** Throw with a readable message when eval.json is not the expected shape. */
export function validateEval(e) {
  const problems = [];
  if (!e || typeof e !== 'object') problems.push('not an object');
  else {
    if (typeof e.model !== 'string') problems.push('model missing');
    if (typeof e.ranAt !== 'string') problems.push('ranAt missing');
    if (typeof e.caseCount !== 'number') problems.push('caseCount missing');
    if (!Array.isArray(e.metrics) || !e.metrics.length) problems.push('metrics missing');
    else
      e.metrics.forEach((m, i) => {
        for (const f of ['id', 'name', 'value', 'target', 'higherIsBetter', 'unit'])
          if (m[f] === undefined) problems.push(`metrics[${i}].${f} missing`);
      });
    if (!Array.isArray(e.cases)) problems.push('cases missing');
  }
  if (problems.length) throw new Error(`eval.json has the wrong shape: ${problems.join(', ')}`);
}
