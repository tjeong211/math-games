// Test-only checker for question types (used by gen-framework and Task 5 tests).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { answersEqual, isCorrect } from '../tug/js/answers.js';
import { toDecimal } from '../tug/js/frac.js';
import { rng } from '../tug/js/gen/util.js';

const win = {};
vm.runInNewContext(readFileSync(new URL('../js/pic.js', import.meta.url), 'utf8'), { window: win });
export const renderPic = win.pic;

// Shoelace area: fill 0 is an outline (ignored), fill 9 is a hole (subtracted).
function polyArea(pic) {
  let area = 0;
  let perimeter = 0;
  for (const [pts, fill] of pic.s) {
    if (fill === 0) continue;
    let twice = 0;
    pts.forEach(([x, y], i) => {
      const [x2, y2] = pts[(i + 1) % pts.length];
      twice += x * y2 - x2 * y;
      perimeter += Math.hypot(x2 - x, y2 - y);
    });
    area += (fill === 9 ? -1 : 1) * Math.abs(twice) / 2;
  }
  return { area, slack: perimeter * 0.001 + 1e-9 }; // coordinates are rounded to 3 places
}

// Does this writing show the answer, as the whole label or as one of the numbers in it?
function givesAway(label, answer) {
  if (label.includes(answer.show) && answer.kind !== 'num') return true;
  if (label === answer.show || isCorrect(label, answer)) return true;
  const numbers = label.replace(/\^\d/g, '').match(/\d+ \d+\/\d+|\d+\/\d+|\d+(?:,\d{3})*(?:\.\d+)?|\.\d+/g);
  return (numbers || []).some((n) => isCorrect(n, answer));
}

// Every piece of writing in a picture.
function labels(s) {
  const out = {
    poly: () => (s.l || []).map((l) => l[2]),
    dnl: () => [s.a, s.b, ...s.p.flatMap((p) => [p[1], p[2]])],
    table: () => s.r.flat(),
    tape: () => [...s.r.flatMap((r) => [r[0], ...(r[2] || []), r[3]]), s.tot, s.note],
    objs: () => s.r.map((r) => r[0]),
    bars: () => s.r.flatMap((r) => [r[0], r[2]]),
    fbar: () => [s.l],
    hgrid: () => [],
  }[s.t];
  assert.ok(out, `unknown picture type ${s.t}`);
  return out().filter((v) => v !== undefined && v !== '').map(String);
}

export function checkPic(pic, where = 'pic') {
  assert.deepEqual(JSON.parse(JSON.stringify(pic)), pic, `${where}: picture is not plain JSON`);
  let html;
  try {
    html = renderPic(pic);
  } catch (e) {
    assert.fail(`${where}: picture fails to draw: ${e.message}`);
  }
  assert.ok(typeof html === 'string' && html.length > 0, `${where}: picture fails to draw (empty)`);
  for (const label of labels(pic)) assert.doesNotMatch(label, /\d\.\d{4}/, `${where}: long decimal in label "${label}"`);
  assert.doesNotMatch(html, /NaN|undefined|Infinity/, `${where}: broken picture`);
  if (pic.areaCheck !== undefined) {
    const { area, slack } = polyArea(pic);
    assert.ok(Math.abs(area - pic.areaCheck) <= slack, `${where}: areaCheck ${pic.areaCheck} but shapes cover ${area}`);
  }
}

export function checkType(type, level, runs = 2000) {
  assert.ok(['b', 'r', 'h'].includes(level), `bad level ${level}`);
  for (let seed = 0; seed < runs; seed++) {
    const { text, pic, answer, p } = type.make(rng(seed));
    const where = `${type.id} seed ${seed} (${text})`;
    assert.ok(typeof text === 'string' && text, `${where}: no text`);
    assert.doesNotMatch(text, /NaN|undefined|Infinity/, `${where}: broken text`);
    const second = type.check(p);
    assert.ok(answersEqual(answer, second), `${where}: check() disagrees: ${JSON.stringify(answer.v)} vs ${JSON.stringify(second.v)}`);
    assert.ok(isCorrect(answer.show, answer), `${where}: show "${answer.show}" is not accepted`);
    if (answer.kind === 'num' && !answer.show.includes('/')) {
      assert.notEqual(toDecimal(answer.v, 3), null, `${where}: answer needs more than 3 decimal places`);
    }
    assert.doesNotMatch(answer.show, /\.\d{4}/, `${where}: show has more than 3 decimal places`);
    if (level === 'b') {
      for (const m of text.match(/\d+(?:,\d{3})*(?:\.\d+)?/g) || []) {
        assert.ok(Number(m.replaceAll(',', '')) <= 1000, `${where}: ${m} is over 1000`);
      }
    }
    assert.notEqual(pic, undefined, `${where}: pic must be a spec or null`);
    if (pic === null) continue;
    checkPic(pic, where);
    for (const label of labels(pic)) {
      assert.ok(!givesAway(label, answer), `${where}: picture label "${label}" gives the answer away`);
    }
  }
}
