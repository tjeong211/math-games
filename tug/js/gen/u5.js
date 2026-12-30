// STUB: one simple type per category so the framework can be tested. Task 5 replaces this file
// with the real Unit 5 types, keeping the export: TYPES = { b: [...], r: [...], h: [...] }.
import { F, add, mul, toDecimal } from '../frac.js';
import { int, amodel, bars } from './util.js';

const answer = (v) => ({ show: toDecimal(v, 3), kind: 'num', v });
const tenths = (k) => toDecimal(F(k, 10), 1);
const two = (r) => ({ a: int(r, 11, 99), b: int(r, 11, 99) });

const STUB = [
  {
    id: 'stub-add', cat: 0,
    make(r) {
      const p = two(r);
      return { text: `${tenths(p.a)} + ${tenths(p.b)} = ?`, pic: null, answer: answer(add(F(p.a, 10), F(p.b, 10))), p };
    },
    check: ({ a, b }) => answer(F(a + b, 10)),
  },
  {
    id: 'stub-multiply', cat: 1,
    make(r) {
      const p = two(r);
      return { text: `${tenths(p.a)} × ${tenths(p.b)} = ?`, pic: null, answer: answer(mul(F(p.a, 10), F(p.b, 10))), p };
    },
    check: ({ a, b }) => answer(F(a * b, 100)),
  },
  {
    id: 'stub-divide', cat: 2,
    make(r) {
      const q = int(r, 2, 30);
      const d = int(r, 2, 9);
      return { text: `${q * d} ÷ ${d} = ?`, pic: null, answer: answer(F(q)), p: { n: q * d, d } };
    },
    check: ({ n, d }) => answer(F(n, d)),
  },
  {
    id: 'stub-divide-decimal', cat: 3,
    make(r) {
      const q = int(r, 2, 30);
      const d = int(r, 2, 9);
      return { text: `${tenths(q * d)} ÷ ${tenths(d)} = ?`, pic: null, answer: answer(F(q)), p: { n: q * d, d } };
    },
    check: ({ n, d }) => answer(F(n, d)),
  },
  {
    id: 'stub-distribute', cat: 4,
    make(r) {
      const [a, b, c] = [int(r, 2, 9), int(r, 2, 9) * 10, int(r, 1, 9)];
      return {
        text: `${a} × (${b} + ${c}) = ?`,
        pic: amodel(a, [b, c], String(a), [String(b), String(c)]),
        answer: answer(F(a * (b + c))),
        p: { a, b, c },
      };
    },
    check: ({ a, b, c }) => answer(F(a * b + a * c)),
  },
  {
    id: 'stub-word', cat: 5,
    make(r) {
      const p = two(r);
      const [x, y] = [F(p.a, 10), F(p.b, 10)];
      return {
        text: `A red ribbon is ${tenths(p.a)} m long and a blue ribbon is ${tenths(p.b)} m. How long are they together, in meters?`,
        pic: bars([['red', x, `${tenths(p.a)} m`], ['blue', y, `${tenths(p.b)} m`]]),
        answer: answer(add(x, y)),
        p,
      };
    },
    check: ({ a, b }) => answer(F(a + b, 10)),
  },
];

export const TYPES = { b: STUB, r: STUB, h: STUB };
