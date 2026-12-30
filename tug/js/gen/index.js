// Teacher screen only: question types, deck order and question making.
import { rng, int } from './util.js';
import { TYPES as u1 } from './u1.js';
import { TYPES as u2 } from './u2.js';
import { TYPES as u3 } from './u3.js';
import { TYPES as u4 } from './u4.js';
import { TYPES as u5 } from './u5.js';

const UNITS = { 1: u1, 2: u2, 3: u3, 4: u4, 5: u5 };
export const UNITS_READY = { 1: true, 2: true, 3: true, 4: true, 5: true };
const DECK_LENGTH = 300; // far more than one team can answer in a game

export function typesFor(unit, level) {
  const types = UNITS[unit]?.[level];
  if (!types) throw new RangeError(`no questions for unit ${unit} level ${level}`);
  return types;
}

function shuffle(r, arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = int(r, 0, i);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Round-robin over the categories (in a new order each round) until every list is used up.
function roundRobin(r, lists) {
  const out = [];
  for (let i = 0; lists.some((list) => i < list.length); i++) {
    for (const list of shuffle(r, lists)) if (i < list.length) out.push(list[i].id);
  }
  return out;
}

// Type ids in playing order; both teams use the same deck. The first pass goes easy to hard
// (the order types are listed within their category); later passes are reshuffled.
export function makeDeck(unit, level, seed) {
  const r = rng(seed);
  const byCat = [0, 1, 2, 3, 4, 5].map((cat) => typesFor(unit, level).filter((t) => t.cat === cat));
  const deck = roundRobin(r, byCat);
  while (deck.length < DECK_LENGTH) {
    const pass = roundRobin(r, byCat.map((list) => shuffle(r, list)));
    if (pass[0] === deck.at(-1)) [pass[0], pass[1]] = [pass[1], pass[0]]; // no repeat where passes join
    deck.push(...pass);
  }
  return deck;
}

// murmur3 finaliser: a one-to-one scramble of 32 bits.
function mix(x) {
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return (x ^ (x >>> 16)) >>> 0;
}

// Seed for one team's question number qn, so the teams get different numbers.
export function qSeed(seed, team, qn) {
  if (team !== 'A' && team !== 'B') throw new RangeError(`bad team ${team}`);
  return mix(mix(mix(seed) ^ (team === 'A' ? 1 : 2)) ^ qn);
}

// What students may see of a picture. areaCheck is for tests only, and on many questions it is the answer.
export function studentPic(pic) {
  if (!pic) return null;
  const { areaCheck, ...drawing } = pic;
  return drawing;
}

export function makeQuestion(unit, level, typeId, seed) {
  const type = typesFor(unit, level).find((t) => t.id === typeId);
  if (!type) throw new RangeError(`no question type ${typeId}`);
  const { text, pic, answer } = type.make(rng(seed));
  return { cat: type.cat, text, pic: studentPic(pic), answer };
}
