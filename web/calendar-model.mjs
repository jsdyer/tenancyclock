// Starting comparisons. Every reported pair of quarters can be selected.
export const examples = [
  ['T6', '2023-07', '2026-04'],
  ['L1', '2023-04', '2026-04'],
  ['T2', '2023-01', '2023-07'],
  ['L5', '2023-10', '2026-04'],
  ['T5', '2024-01', '2025-01']
];
export const pageDays = 30;
export const value = n => n.toLocaleString('en-CA', {
  minimumFractionDigits: 1, maximumFractionDigits: 2
});

export function byForm(rows) {
  const groups = new Map();
  for (const r of rows) {
    if (!groups.has(r.form)) groups.set(r.form, []);
    groups.get(r.form).push(r);
  }
  for (const [key, group] of groups) {
    if (group.length < 2) groups.delete(key);
    else group.sort((a,b) => a.quarter_start.localeCompare(b.quarter_start));
  }
  return groups;
}

// Only dates in the source can be used. For an unavailable selection
// (e.g. L5 has no 2024 Q1 observation) do not silently show a zero.
export function pair(groups, form, from, to) {
  const rows = groups.get(form);
  if (!rows || from >= to) return null;
  const a = rows.find(r => r.quarter_start === from);
  const b = rows.find(r => r.quarter_start === to);
  if (!a || !b) return null;
  return {form, from, to, a, b, delta: Math.round((b.mean_days - a.mean_days)*100)/100};
}

export function parse(groups, hash) {
  const p = new URLSearchParams(hash.replace(/^#/,''));
  const choice = pair(groups, p.get('form'), p.get('from'), p.get('to'));
  if (choice) return {...choice, answer: p.get('view') === 'answer'};
  const [form, rows] = groups.entries().next().value;
  const start = pair(groups,...examples[0]) ??
    pair(groups, form, rows[0].quarter_start, rows.at(-1).quarter_start);
  return {...start, answer:false, fallback:['form','from','to'].some(k => p.has(k))};
}

export function address({form, from, to, answer}) {
  return '#' + new URLSearchParams({form, from, to, view:answer ? 'answer' : 'play'});
}

// Use other observations from the comparison quarter as choices.
// The dates remain paired within one form for the actual calculation.
export function guesses(rows, {b}) {
  const choices = new Set([b.mean_days]);
  const pool = rows.filter(r => r.quarter_start === b.quarter_start);
  for (const r of [pool.find(r => r.form==='L1'), pool.find(r => r.form==='L5'), ...pool]) {
    if (choices.size === 3) break;
    if (r) choices.add(r.mean_days);
  }
  return [...choices].sort((a,b)=>a-b);
}

// Equal 30-day spans, never calendar months. The final page may be partial.
export function pages(days) {
  return Array.from({length:Math.ceil(days/pageDays)}, (_,i) =>
    Math.min(1, (days - i*pageDays)/pageDays));
}
