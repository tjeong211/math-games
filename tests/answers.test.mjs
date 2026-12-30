import { test } from 'node:test';
import assert from 'node:assert/strict';
import { F, add, sub, mul, div, eq, fromDecimalString, toMixed, toDecimal } from '../tug/js/frac.js';
import { parseInput, isCorrect, answersEqual } from '../tug/js/answers.js';

const num = (v, show) => ({ show, kind: 'num', v });
function check(answer, right, wrong = []) {
  for (const s of right) assert.equal(isCorrect(s, answer), true, `should accept ${JSON.stringify(s)}`);
  for (const s of wrong) assert.equal(isCorrect(s, answer), false, `should reject ${JSON.stringify(s)}`);
}

test('F reduces and keeps d > 0', () => {
  assert.deepEqual(F(6, 4), { n: 3, d: 2 });
  assert.deepEqual(F(3, -6), { n: -1, d: 2 });
  assert.deepEqual(F(0, -5), { n: 0, d: 1 });
  assert.deepEqual(F(7), { n: 7, d: 1 });
});

test('fraction arithmetic', () => {
  assert.deepEqual(add(F(1, 2), F(1, 3)), F(5, 6));
  assert.deepEqual(sub(F(1, 2), F(1, 3)), F(1, 6));
  assert.deepEqual(mul(F(2, 3), F(3, 4)), F(1, 2));
  assert.deepEqual(div(F(1, 2), F(1, 4)), F(2));
  assert.equal(eq(F(2, 4), F(1, 2)), true);
  assert.equal(eq(F(1, 3), F(1, 2)), false);
});

test('fromDecimalString, toMixed, toDecimal', () => {
  assert.deepEqual(fromDecimalString('1.50'), F(3, 2));
  assert.deepEqual(fromDecimalString('.5'), F(1, 2));
  assert.deepEqual(fromDecimalString('-0.25'), F(-1, 4));
  for (const s of ['', '.', 'abc', '1.2.3', '9'.repeat(30), '0.' + '1'.repeat(30)])
    assert.equal(fromDecimalString(s), null, s);
  assert.equal(toMixed(F(5, 2)), '2 1/2');
  assert.equal(toMixed(F(-3, 2)), '-1 1/2');
  assert.equal(toMixed(F(-1, 2)), '-1/2');
  assert.equal(toMixed(F(4)), '4');
  assert.equal(toDecimal(F(3, 2), 2), '1.5');
  assert.equal(toDecimal(F(-1, 8), 3), '-0.125');
  assert.equal(toDecimal(F(1, 8), 2), null);
  assert.equal(toDecimal(F(1, 3), 6), null);
  assert.equal(toDecimal(F(12), 0), '12');
});

test('num: fraction, mixed, decimal, unit', () => {
  check(num(F(3, 2), '3/2'), ['3/2', '1 1/2', '1.5', ' 1.50 ', '1.5 cm'], ['3', '2/3', 'abc', '']);
});

test('num: commas, money, units', () => {
  check(num(F(2400), '2400'), ['2,400', '2400', '2400 m']);
  check(num(F(12), '$12'), ['$12', '12.00', '12 dollars']);
  check(num(F(8), '8 cm²'), ['8 cm²', '8cm²', '8 sq cm', '8 m³']);
});

test('num: percent', () => {
  check(num(F(25), '25%'), ['25%', '25', '25 %', '25 percent'], ['0.25', '.25', '1/4']);
});

test('num: decimals and negatives', () => {
  check(num(F(1, 2), '0.5'), ['.5', '0.5', '1/2']);
  check(num(F(-3), '-3'), ['-3', '-3.0'], ['3']);
  check(num(F(-1, 2), '-1/2'), ['-1/2', '-.5'], ['1/2']);
  check(num(F(-3, 2), '-1 1/2'), ['-1 1/2', '-3/2'], ['-1/2', '1 1/2']);
});

test('ordinary unit spellings are ignored', () => {
  check(num(F(12), '12'), ['12 cm2', '12 cm^2', '12 in.', '12 ft.', '12 cm.', '12 cm..', '12.', '12 units^2', '12m3']);
  check(num(F(8), '8 in²'), ['8 in2', '8 sq. cm', '8 sq. in.']);
  check(num(F(60), '60 km/h'), ['60 km/h', '60 km / h', '60 miles/hour', '60 km/h.']);
  check(num(F(3), '$3/lb'), ['$3/lb', '$3 / lb.', '3.', '$3.']);
  check(num(F(25), '25%'), ['25%.']);
  check(num(F(1, 2), '1/2'), ['.5', '.5.', '1/2 cm', '1/2 in2']);
  check(num(F(3, 7), '3/7'), ['3/7'], ['3/7/h2', '3 7']);
  check({ show: '3:7', kind: 'ratio', v: [3, 7] }, ['3:7.']);
  check(num(F(12), '12'), [], ['12 r4', '12 r4.', '12 r.', '12 remainder 4', '12 x2', '12 m4']);
});

test('unicode minus and en dash', () => {
  check(num(F(-3), '-3'), ['\u22123', '\u20133'], ['3']);
});

test('commas only as thousands separators', () => {
  check(num(F(2400), '2400'), ['2,400']);
  check(num(F(1234567), '1234567'), ['1,234,567']);
  check(num(F(15), '15'), [], ['1,5']);
  check(num(F(123), '123'), [], ['1,2,3']);
});

test('num: remainder, ratio and junk are wrong', () => {
  check(num(F(12), '12'), [], ['12 r4', '12r4', '12 r', '12:1', 'cm 12', '1/0', '12 1', 'twelve']);
});

test('ratio', () => {
  check({ show: '3:7', kind: 'ratio', v: [3, 7] }, ['3:7', '3 : 7', '3 to 7', '3 TO 7'], ['6:14', '7:3', '3/7', '3']);
});

test('rem', () => {
  check({ show: '12 R4', kind: 'rem', v: [12, 4] }, ['12 R4', '12r4', '12 R 4', '12 remainder 4', '12 R. 4', '12r.4', '12 R4.'], ['12', '12 R3', '12.4', '12 r']);
});

test('over 40 characters is wrong', () => {
  check(num(F(1), '1'), [' '.repeat(39) + '1'], [' '.repeat(40) + '1']);
});

test('huge numbers are wrong, not thrown', () => {
  const big = '9'.repeat(30);
  for (const s of [big, `${big}/2`, `1/${big}`, `${big} 1/2`, `9007199254740991 1/2`, `${big}:1`, `1 r${big}`])
    assert.equal(parseInput(s), null, s);
});

test('parseInput and answersEqual', () => {
  assert.deepEqual(parseInput('1 1/2'), { kind: 'num', v: F(3, 2) });
  assert.deepEqual(parseInput('3 to 7'), { kind: 'ratio', v: [3, 7] });
  assert.deepEqual(parseInput('12 r4'), { kind: 'rem', v: [12, 4] });
  assert.equal(parseInput('nope'), null);
  assert.equal(answersEqual(num(F(2, 4)), num(F(1, 2))), true);
  assert.equal(answersEqual({ kind: 'ratio', v: [3, 7] }, { kind: 'rem', v: [3, 7] }), false);
});

test('never throws', () => {
  const answers = [num(F(3, 2), '3/2'), { show: '3:7', kind: 'ratio', v: [3, 7] }, { show: '1 R1', kind: 'rem', v: [1, 1] }];
  const chars = '0123456789 ./:-,$%rtoabcm²³\n\u0000é😀^\u2212\u2013';
  const pool = [...chars];
  let seed = 1;
  const rand = n => (seed = (seed * 48271) % 2147483647) % n;
  for (let i = 0; i < 2000; i++) {
    const s = Array.from({ length: rand(45) }, () => pool[rand(pool.length)]).join('');
    assert.doesNotThrow(() => parseInput(s), s);
    for (const a of answers) assert.equal(typeof isCorrect(s, a), 'boolean', s);
  }
  for (const s of [undefined, null, 5, {}]) {
    assert.equal(parseInput(s), null);
    assert.equal(isCorrect(s, answers[0]), false);
  }
  assert.equal(isCorrect('1', null), false);
});

test('long unit-like junk returns quickly', () => {
  const t = Date.now();
  for (let i = 0; i < 100; i++) isCorrect('1 ' + 'a'.repeat(36) + '!', num(F(1), '1'));
  for (let i = 0; i < 100; i++) parseInput('1' + ' /'.repeat(19) + '!');
  assert.ok(Date.now() - t < 1000);
});
