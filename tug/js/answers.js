// Turns what a student typed into an Answer and compares it exactly.
// Answer = { show, kind: 'num' | 'ratio' | 'rem', v: F | [a, b] | [quotient, remainder] }
import { F, eq, fromDecimalString } from './frac.js';

const MAX_LENGTH = 40; // same cap as the Firestore rule for submissions

// One trailing unit word: "cm", "sq.", "²", "cm^2" or "in2" (length units only, so "r4" stays), "/h".
const UNIT = /\/?\s*(?:(?<![a-z])(?:mm|cm|km|m|in|ft|yd|mi|units?)\^?[23]|(?<![a-z²³])([a-z²³]+))\.?$/;

function normalize(text) {
  const s = text.toLowerCase().trim()
    .replace(/[\u2212\u2013]/g, '-') // minus sign, en dash
    .replace(/\$/g, '')
    .replace(/(\d),(?=\d{3}(?!\d))/g, '$1') // thousands separators only
    .replace(/\.+$/, '') // sentence period (iPad double space)
    .replace(/(\d)\s*(?:remainder|r\.)\s*(?=\d)/, '$1 r ')
    .replace(/%$/, '')
    .trim();
  // Drop units, only when a number is left. A lone "r" is not a unit.
  let rest = s;
  let unit;
  while ((unit = UNIT.exec(rest)) && unit[1] !== 'r') rest = rest.slice(0, unit.index).trimEnd();
  return /\d\.?$/.test(rest) ? rest : s;
}

// Every string here is all digits; null if any is too big to be exact.
function ints(...strings) {
  const out = strings.map(Number);
  return out.every(Number.isSafeInteger) ? out : null;
}

function parseNumber(s) {
  const sign = s.startsWith('-') ? -1 : 1;
  const body = sign < 0 ? s.slice(1).trim() : s;
  const frac = /^(?:(\d+)\s+)?(\d+)\s*\/\s*(\d+)$/.exec(body); // "3/2" or "1 1/2"
  if (frac) {
    const parts = ints(frac[1] || '0', frac[2], frac[3]);
    if (!parts) return null;
    const [whole, n, d] = parts;
    const top = whole * d + n;
    return d && Number.isSafeInteger(top) ? F(sign * top, d) : null;
  }
  if (!/^[\d.]+$/.test(body)) return null;
  return fromDecimalString(sign < 0 ? `-${body}` : body);
}

export function parseInput(text) {
  if (typeof text !== 'string' || text.length > MAX_LENGTH) return null;
  const s = normalize(text);
  let m;
  if ((m = /^(\d+)\s*(?::|to)\s*(\d+)$/.exec(s))) {
    const v = ints(m[1], m[2]);
    return v && { kind: 'ratio', v };
  }
  if ((m = /^(\d+)\s*r\s*(\d+)$/.exec(s))) {
    const v = ints(m[1], m[2]);
    return v && { kind: 'rem', v };
  }
  const v = parseNumber(s);
  return v && { kind: 'num', v };
}

// Same kind and same value. Ratios are not reduced: 6:14 is not 3:7.
export function answersEqual(a, b) {
  if (a.kind !== b.kind) return false;
  if (a.kind === 'num') return eq(a.v, b.v);
  return a.v[0] === b.v[0] && a.v[1] === b.v[1];
}

export function isCorrect(text, answer) {
  try {
    const typed = parseInput(text);
    return !!typed && answersEqual(typed, answer);
  } catch {
    return false;
  }
}
