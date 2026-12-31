// Rosters, ID hashes and student records: pure logic, no UI, no Firebase. Browser and node.

const MAX_HISTORY = 300;

// One student per line, "Name, ID" or name <tab> ID. The last separator splits them, so a name
// may hold a comma. Returns { students: [{ name, id }], errors: [{ line, msg }] }.
export function parseRoster(text) {
  const students = [];
  const errors = [];
  const names = new Map(); // lower-case name -> line it was first on
  const ids = new Map();
  text.split('\n').forEach((raw, i) => {
    const row = raw.trim();
    if (!row) return;
    const line = i + 1;
    const fail = (msg) => errors.push({ line, msg });
    const parts = /^(.*)[,\t](.*)$/.exec(row);
    if (!parts) return fail('Use "Name, ID" (a comma or a tab between them).');
    const name = parts[1].trim().replace(/^"(.*)"$/, '$1').replace(/\s+/g, ' ').trim();
    const id = parts[2].trim();
    if (!name || name.length > 24) return fail('The name must be 1-24 characters.');
    if (!/\d/.test(id)) return fail('No student ID on this line.');
    if (!/^[A-Za-z0-9]{3,12}$/.test(id)) return fail('The ID must be 3-12 letters or numbers.');
    const lower = name.toLowerCase();
    if (names.has(lower)) return fail(`This name is already on line ${names.get(lower)}.`);
    if (ids.has(id.toLowerCase())) return fail(`This ID is already on line ${ids.get(id.toLowerCase())}.`);
    names.set(lower, line);
    ids.set(id.toLowerCase(), line);
    students.push({ name, id });
  });
  return { students, errors };
}

// The only form of a student ID that is ever stored. Letter case does not count ("ab12" = "AB12");
// maze/join.js hashes the same way.
export async function hashId(salt, id) {
  const bytes = new TextEncoder().encode(`${salt}:${id.trim().toLowerCase()}`);
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('');
}

// Key of a new roster entry. Random, so it says nothing about the student.
export const studentKey = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => (b % 36).toString(36)).join('');

export const gradeFor = (right, goal) => Math.min(100, Math.round((100 * right) / (goal > 0 ? goal : 20)));

// record: { key, name, topics: { [topicId]: { level, best: { level: stars }, badge, right, tried,
// escaped, games } }, history: [...] }. result: one finished game of one student.
export function mergeGame(record, result) {
  const { topicId, date, right, tried, escaped, stars, level, goal } = result;
  const old = record.topics?.[topicId] ?? { level: 1, best: {}, badge: false, right: 0, tried: 0, escaped: 0, games: 0 };
  const best = { ...old.best };
  for (const [lv, n] of Object.entries(result.best ?? {})) best[lv] = Math.max(n, best[lv] ?? 0);
  const topic = {
    level: Math.max(old.level, level),
    best,
    badge: old.badge || best[5] >= 1,
    right: old.right + right,
    tried: old.tried + tried,
    escaped: old.escaped + escaped,
    games: old.games + 1,
  };
  const line = { date, topicId, right, tried, escaped, stars, level, grade: gradeFor(right, goal) };
  return {
    ...record,
    topics: { ...record.topics, [topicId]: topic },
    history: [...(record.history ?? []), line].slice(-MAX_HISTORY),
  };
}

// Per topic: { level, stars (best of each level added up), badge, bestGrade }.
export function summary(record) {
  return Object.fromEntries(Object.entries(record.topics ?? {}).map(([id, t]) => [id, {
    level: t.level,
    stars: Object.values(t.best).reduce((a, b) => a + b, 0),
    badge: t.badge,
    bestGrade: Math.max(0, ...(record.history ?? []).filter((h) => h.topicId === id).map((h) => h.grade)),
  }]));
}

export const MAX_CLASS = 50; // the Firestore rules check this many names per game

// Put pasted students ({ name, hash }) into a class's students ({ key, name, hash }). The same
// name means a new ID; else the same ID means a new name; either way the key (and so the record)
// stays. Returns { students, added, updated, renames, errors }. Nothing should be saved when there are
// errors, nor before the teacher has agreed to the renames ({ from, to }): a new name gets the old record.
export function mergeRoster(students, pasted, newKey = studentKey) {
  const out = students.map((s) => ({ ...s }));
  const lower = (s) => s.name.toLowerCase();
  // All names first, so the order of the lines never decides whose record a student gets.
  const match = pasted.map((p) => out.find((s) => lower(s) === lower(p)));
  const claimed = new Set(match.filter(Boolean));
  pasted.forEach((p, i) => {
    if (match[i]) return;
    match[i] = out.find((s) => s.hash === p.hash && !claimed.has(s));
    if (match[i]) claimed.add(match[i]);
  });
  let added = 0, updated = 0;
  const renames = [];
  const touched = pasted.map(({ name, hash }, i) => {
    let s = match[i];
    if (!s) {
      s = { key: newKey(), name, hash };
      out.push(s);
      added++;
    } else if (s.name !== name || s.hash !== hash) {
      if (s.name.toLowerCase() !== name.toLowerCase()) renames.push({ from: s.name, to: name });
      Object.assign(s, { name, hash });
      updated++;
    }
    return s;
  });
  const errors = [];
  for (const s of touched) {
    const other = out.find((o) => o !== s && o.hash === s.hash);
    if (other) errors.push(`${s.name}: that ID belongs to ${other.name}.`);
  }
  if (out.length > MAX_CLASS) errors.push(`A class can have at most ${MAX_CLASS} students. This would make ${out.length}.`);
  return { students: out, added, updated, renames, errors };
}

const byName = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });

// The Records table of one class: every roster student, plus records of students no longer on the
// roster. topics: the maze topics in order; only the ones somebody has played are kept.
export function recordsTable(students, records, topics) {
  const left = new Map(records.map((r) => [r.key, r]));
  const row = (key, name, onRoster) => {
    const record = left.get(key);
    left.delete(key);
    return { key, name, onRoster, record, cells: record ? summary(record) : {} };
  };
  const rows = students.map((s) => row(s.key, s.name, true));
  for (const r of [...left.values()]) rows.push(row(r.key, r.name ?? '(no name)', false));
  return { topics: topics.filter((t) => rows.some((r) => r.cells[t.id])), rows: rows.sort(byName) };
}

// Tab-separated, with a header row, ready to paste into a spreadsheet.
export function tableText({ topics, rows }) {
  const clean = (v) => String(v).replace(/[\t\r\n]+/g, ' ').replace(/^(?=[=+\-@])/, "'");
  const head = ['Name', ...topics.flatMap((t) => ['Level', 'Stars', 'Badge', 'Best grade'].map((c) => `Unit ${t.unit} · ${t.name}: ${c}`))];
  const lines = rows.map((r) => [r.name, ...topics.flatMap(({ id }) => {
    const c = r.cells[id];
    return c ? [c.level, c.stars, c.badge ? 'Yes' : 'No', c.bestGrade] : ['', '', '', ''];
  })]);
  return [head, ...lines].map((l) => l.map(clean).join('\t')).join('\n');
}
