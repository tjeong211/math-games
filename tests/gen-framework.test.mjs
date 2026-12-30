import { test } from 'node:test';
import assert from 'node:assert/strict';
import { F } from '../tug/js/frac.js';
import * as u from '../tug/js/gen/util.js';
import { UNITS_READY, typesFor, makeDeck, makeQuestion, qSeed, studentPic } from '../tug/js/gen/index.js';
import { checkType, checkPic } from './gen-harness.mjs';

const LEVELS = ['b', 'r', 'h'];
const take = (seed, n = 20) => { const r = u.rng(seed); return Array.from({ length: n }, r); };

test('rng is deterministic per seed', () => {
  assert.deepEqual(take(7), take(7));
  assert.notDeepEqual(take(7), take(8));
  assert.ok(take(123, 1000).every((x) => x >= 0 && x < 1));
});

test('int, pick, dec stay inside their limits', () => {
  const r = u.rng(1);
  const seen = new Set();
  for (let i = 0; i < 500; i++) {
    const n = u.int(r, 2, 5);
    seen.add(n);
    assert.ok([10, 20].includes(u.pick(r, [10, 20])));
    const f = u.dec(r, 0.1, 0.3, 2);
    assert.ok(Number.isInteger((f.n * 100) / f.d) && f.n / f.d >= 0.1 && f.n / f.d <= 0.3, `${f.n}/${f.d}`);
  }
  assert.deepEqual([...seen].sort(), [2, 3, 4, 5]);
});

test('money', () => {
  assert.equal(u.money(F(9, 5)), '$1.80');
  assert.equal(u.money(F(12)), '$12.00');
  assert.equal(u.money(F(1, 20)), '$0.05');
  assert.throws(() => u.money(F(1, 3)));
});

test('picture builders draw, and poly areas check out', () => {
  const pics = [
    u.rectShape(4.5, 3.2, { lw: '4.5 m', lh: '3.2 m' }),
    u.rectShape(4.5, 3.2, { hole: { x: 2.8, y: 1.6, w: 1.5, h: 1.2, lw: '1.5 m', lh: '1.2 m' } }),
    u.para(7.5, 4, '7.5 cm', '4 cm'),
    u.para(6, 5, 'base', 'height', { diag: true, areaLabel: '30 cm²' }),
    u.tri(12, 7, '12 m', '7 m', { areaLabel: '?' }),
    u.tri(12, 5, '12 m', '5 m', { right: true, lhyp: '13 m' }),
    u.box(3, 2, 1, '3 ft', '2 ft', '1 ft'),
    u.amodel(6, [40, 7], '6', ['40', '7']),
    u.bars([['red', F(5, 2), '2.5 m'], ['blue', 1.5, '1.5 m']]),
    u.objs([['$0.50 each', '🧃', 6]]),
    u.table([['Hours', 1, 2], ['Pay', '$5', '?']]),
    u.tape([['Red', 3], ['Blue', 1]], { tot: '20', note: 'n' }),
    u.dnl('feet', 'inches', [[0, 0, 0], [1, 1, 12], [2, 2, '?']]),
    u.pct([[0, null, 0], [25, null, '?'], [100, null, 20]]),
    u.fbar(2, 4, [5], '5/4'),
    u.hgrid(30),
  ];
  pics.forEach((p, i) => checkPic(p, `picture ${i}`));
  assert.equal(u.rectShape(4, 3).areaCheck, 12);
  assert.equal(u.rectShape(4, 3, { hole: { x: 1, y: 1, w: 2, h: 1 } }).areaCheck, 10);
  assert.equal(u.para(6, 5, '', '', { diag: true }).areaCheck, 30);
  assert.equal(u.tri(6, 5, '', '').areaCheck, 15);
  assert.deepEqual(u.pct([[0, null, 0], [25, null, '?']]).p[1], [25, '25%', '?']);
  assert.throws(() => u.fbar(1, 4, [5]));
});

test('typesFor: every level of unit 5 covers all six categories', () => {
  assert.equal(UNITS_READY[5], true);
  for (const level of LEVELS) {
    const types = typesFor(5, level);
    assert.deepEqual([...new Set(types.map((t) => t.cat))].sort(), [0, 1, 2, 3, 4, 5]);
    assert.equal(new Set(types.map((t) => t.id)).size, types.length, 'ids must be unique');
  }
  assert.throws(() => typesFor(99, 'b'));
  assert.throws(() => typesFor(5, 'x'));
});

test('makeDeck returns the same order for the same seed and both teams use one deck', () => {
  for (const level of LEVELS) {
    const deck = makeDeck(5, level, 42);
    assert.deepEqual(deck, makeDeck(5, level, 42));
    assert.notDeepEqual(deck, makeDeck(5, level, 43));
    assert.ok(deck.length >= 300);
    const ids = typesFor(5, level).map((t) => t.id);
    for (let i = 0; i + ids.length <= deck.length; i += ids.length) {
      assert.deepEqual(deck.slice(i, i + ids.length).sort(), [...ids].sort(), 'each pass uses every type once');
    }
  }
});

test('deck covers all 6 categories in the first 12 items', () => {
  for (const level of LEVELS) {
    const cats = Object.fromEntries(typesFor(5, level).map((t) => [t.id, t.cat]));
    for (let seed = 0; seed < 50; seed++) {
      assert.equal(new Set(makeDeck(5, level, seed).slice(0, 12).map((id) => cats[id])).size, 6);
    }
  }
});

test('qSeed differs by team and by qn; same inputs same output', () => {
  const seen = new Set();
  for (const seed of [0, 1, -5, 2 ** 31, 123456789]) {
    for (const team of ['A', 'B']) {
      for (let qn = 0; qn < 300; qn++) {
        const s = qSeed(seed, team, qn);
        assert.equal(s, qSeed(seed, team, qn));
        assert.ok(Number.isInteger(s) && s >= 0 && s < 2 ** 32);
        seen.add(s);
      }
      assert.notEqual(qSeed(seed, 'A', 3), qSeed(seed, 'B', 3));
      assert.notEqual(qSeed(seed, team, 3), qSeed(seed, team, 4));
    }
  }
  assert.ok(seen.size > 2990);
  assert.throws(() => qSeed(1, 'C', 0));
});

test('makeQuestion is deterministic for (typeId, seed)', () => {
  for (const level of LEVELS) {
    for (const type of typesFor(5, level)) {
      const q = makeQuestion(5, level, type.id, 99);
      assert.deepEqual(q, makeQuestion(5, level, type.id, 99));
      assert.deepEqual(Object.keys(q).sort(), ['answer', 'cat', 'pic', 'text']);
      assert.equal(q.cat, type.cat);
    }
  }
  assert.throws(() => makeQuestion(5, 'b', 'nope', 1));
});

test('studentPic removes areaCheck (often the answer) and changes nothing else', () => {
  const spec = u.rectShape(2, 3);
  assert.equal(spec.areaCheck, 6);
  const { areaCheck, ...drawing } = spec;
  assert.deepEqual(studentPic(spec), drawing);
  assert.equal(spec.areaCheck, 6, 'the original is left alone');
  assert.equal(studentPic(null), null);
});

test('makeDeck never plays one type twice in a row, including where passes join', () => {
  for (let seed = 0; seed < 200; seed++) {
    const deck = makeDeck(5, 'b', seed);
    deck.forEach((id, i) => assert.notEqual(id, deck[i - 1], `seed ${seed} item ${i}`));
  }
});

test('pct never prints a long float', () => {
  const spec = u.pct([[0, null, 0], [100 / 3, null, '?'], [F(200, 3), null, '?'], [12.5, null, '?'], [100, null, 6]]);
  assert.deepEqual(spec.p.map((q) => q[1]), ['0%', '33 1/3%', '66 2/3%', '12.5%', '100%']);
  checkPic(spec);
});

test('every unit 5 type passes the harness', () => {
  for (const level of LEVELS) for (const type of typesFor(5, level)) checkType(type, level, 200);
});

test('harness catches bad types', () => {
  const good = { show: '7', kind: 'num', v: F(7) };
  const type = (over, check = () => good) => ({ id: 't', cat: 0, check, make: () => ({ text: 'x', pic: null, answer: good, p: {}, ...over }) });
  checkType(type({}), 'b', 3);
  assert.throws(() => checkType(type({}, () => ({ show: '8', kind: 'num', v: F(8) })), 'b', 1), /disagrees/);
  assert.throws(() => checkType(type({ text: 'NaN apples' }), 'b', 1), /broken text/);
  assert.throws(() => checkType(type({ text: 'add 1,001 and 6' }), 'b', 1), /over 1000/);
  checkType(type({ text: 'add 1,001 and 6' }), 'r', 1);
  assert.throws(() => checkType(type({ pic: u.table([['a', '?', '$7.00']]) }), 'b', 1), /gives the answer away/);
  assert.throws(() => checkType(type({ pic: { ...u.rectShape(2, 3), areaCheck: 7 } }), 'b', 1), /areaCheck/);
  const answered = (answer) => type({ answer }, () => answer);
  assert.throws(() => checkType(answered({ show: '0.0625', kind: 'num', v: F(1, 16) }), 'b', 1), /answer needs more than 3 decimal places/);
  assert.throws(() => checkType(answered({ show: '7.0000', kind: 'num', v: F(7) }), 'b', 1), /show has more than 3 decimal places/);
  assert.throws(() => checkType(answered({ show: 'seven', kind: 'num', v: F(7) }), 'b', 1), /is not accepted/);
  assert.throws(() => checkType(type({ pic: { t: 'table' } }), 'b', 1), /fails to draw/);
  assert.throws(() => checkType(type({ pic: u.dnl('a', 'b', [[1, 100 / 3, 'x']]) }), 'b', 1), /long decimal/);
});

test('harness finds the answer number inside picture text', () => {
  const answer = { show: '7', kind: 'num', v: F(7) };
  const withPic = (pic) => ({ id: 't', cat: 0, check: () => answer, make: () => ({ text: 'x', pic, answer, p: {} }) });
  const leaks = [
    u.tape([['a', 1]], { note: 'Area = 7' }),
    u.tri(3, 4, 'x = 7', 'h', { areaLabel: 'A' }),
    u.bars([['total 7', 2, 'm']]),
    u.bars([['a', 2, '7.0 cm']]),
    u.table([['a', '?', '7 cups']]),
    u.fbar(1, 2, [1], 'there are 7, so'),
    u.tape([['a', 1]], { tot: '14/2' }),
  ];
  for (const pic of leaks) assert.throws(() => checkType(withPic(pic), 'b', 1), /gives the answer away/);
  for (const text of ['17', '0.7', '70', '7.5 m', '1/7', '7/2', '2 7/8', '1,007']) {
    checkType(withPic(u.tape([['a', 1]], { note: `total ${text}` })), 'b', 1);
  }
});
