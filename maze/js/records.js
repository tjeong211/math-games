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
    if (!/^[A-Za-z0-9]{3,12}$/.test(id)) return fail('The ID must be 3-12 letters or numbers.');
    const lower = name.toLowerCase();
    if (names.has(lower)) return fail(`This name is already on line ${names.get(lower)}.`);
    if (ids.has(id)) return fail(`This ID is already on line ${ids.get(id)}.`);
    names.set(lower, line);
    ids.set(id, line);
    students.push({ name, id });
  });
  return { students, errors };
}

// The only form of a student ID that is ever stored.
export async function hashId(salt, id) {
  const bytes = new TextEncoder().encode(`${salt}:${id.trim()}`);
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('');
}

// Key of a new roster entry. Random, so it says nothing about the student.
export const studentKey = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => (b % 36).toString(36)).join('');

export const gradeFor = (right, goal = 20) => Math.min(100, Math.round((100 * right) / goal));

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
