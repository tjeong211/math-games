// Teacher screen only: maze topics and question picking. The student page must never load this.
import { typesFor, makeQuestion } from '../../tug/js/gen/index.js';
import { rng, int, pick } from '../../tug/js/gen/util.js';

// cats are the unit's lessons, as the question generators number them.
export const TOPICS = [
  ['u1a', 'Grids & Parallelograms', [0, 1]],
  ['u1b', 'Triangles & Composite Shapes', [2, 3]],
  ['u1c', 'Nets & Surface Area', [4, 5]],
  ['u2a', 'Ratios, GCF & LCM', [0, 1]],
  ['u2b', 'Equivalent Ratios & Ratio Tables', [2, 3]],
  ['u2c', 'Unit Rates & Tape Diagrams', [4, 5]],
  ['u3a', 'Rates & Conversions', [0, 1, 2]],
  ['u3b', 'Percents', [3, 4, 5]],
  ['u4a', 'Division Meanings & Reciprocals', [0, 1]],
  ['u4b', 'Mixed Numbers & Missing Numbers', [2, 3]],
  ['u4c', 'Comparing & Volume', [4, 5]],
  ['u5a', 'Adding, Subtracting & Multiplying Decimals', [0, 1]],
  ['u5b', 'Long Division & Dividing Decimals', [2, 3]],
  ['u5c', 'Distributive Property & Word Problems', [4, 5]],
].map(([id, name, cats]) => ({ id, unit: Number(id[1]), name, cats }));

export const topicLabel = (t) => `Unit ${t.unit} · ${t.name}`;

// Percent of Beginner / Intermediate / Expert questions at each maze level.
export const MIX = { 1: [70, 30, 0], 2: [45, 45, 10], 3: [25, 50, 25], 4: [10, 45, 45], 5: [5, 30, 65] };
const DIFFS = ['b', 'r', 'h'];

export function pickQuestion(topicId, mazeLevel, seed) {
  const topic = TOPICS.find((t) => t.id === topicId);
  if (!topic || !MIX[mazeLevel]) throw new RangeError(`no questions for ${topicId} level ${mazeLevel}`);
  const r = rng(seed);
  let roll = r() * 100;
  const want = MIX[mazeLevel].findIndex((share) => (roll -= share) < 0);
  // The wanted difficulty, else the nearest one that has types for this topic (easier first).
  for (const diff of [...DIFFS].sort((a, b) => Math.abs(DIFFS.indexOf(a) - want) - Math.abs(DIFFS.indexOf(b) - want))) {
    // Lesson first, then a type in it, so every lesson of the topic comes up equally often.
    const lessons = topic.cats
      .map((cat) => typesFor(topic.unit, diff).filter((t) => t.cat === cat))
      .filter((types) => types.length);
    if (!lessons.length) continue;
    const type = pick(r, pick(r, lessons));
    const { text, pic, answer, cat } = makeQuestion(topic.unit, diff, type.id, int(r, 0, 0x7fffffff));
    return { text, pic, answer, diff, cat };
  }
  throw new RangeError(`no question types for ${topicId}`);
}
