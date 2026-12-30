// A whole Tug of War game: the teacher screen and four iPads (two per team), from Create to Finish.
// Run with: npm run test:e2e. Port 8773 must be free. Also saves the screenshots tests/out/final-*.png.
import assert from 'node:assert/strict';
import { doc, getDoc, updateDoc, getDocs, collection } from 'firebase/firestore';
import { makeDeck, makeQuestion, qSeed } from '../tug/js/gen/index.js';
import { chromium, OUT, until, step, serve, watch, user } from './e2e-helpers.mjs';

const PORT = 8773;
const BASE = `http://127.0.0.1:${PORT}/tug/`;
const HOST = BASE + 'index.html?emu=1&testSignIn=1';

// A seed whose questions in the screenshots (A's third, B's second) have pictures.
function pictureSeed(level) {
  for (let seed = 1; ; seed++) {
    const deck = makeDeck(5, level, seed);
    const pic = (team, qn) => makeQuestion(5, level, deck[qn], qSeed(seed, team, qn)).pic;
    if (pic('A', 2) && pic('B', 1)) return seed;
  }
}

// The emulator's admin view: it skips the rules, so it still sees what is left after the game is gone.
async function left(path) {
  const r = await fetch(`http://127.0.0.1:8080/v1/projects/demo-tug/databases/(default)/documents/${path}`,
    { headers: { Authorization: 'Bearer owner' } });
  if (r.status === 404) return 0;
  assert.equal(r.status, 200, `${path}: HTTP ${r.status}`);
  const body = await r.json();
  return body.fields ? 1 : (body.documents || []).length;
}

const server = await serve(PORT);
let browser, failed = false;
try {
  browser = await chromium.launch();
  const errors = [];
  const open = async (who, options) => {
    const ctx = await browser.newContext({ deviceScaleFactor: 2, colorScheme: 'light', ...options });
    await ctx.route('**/*github.io*/**', (r) => r.abort());
    const page = await ctx.newPage();
    watch(page, who, errors);
    return page;
  };
  const shot = async (page, name) => {
    await page.waitForTimeout(500); // rope animation
    await page.screenshot({ path: `${OUT}final-${name}.png` });
  };
  const onScreen = (page, name) => until(`${name} screen`, async () => (await page.locator('body').getAttribute('data-screen')) === name);

  // 1. The teacher creates a game. Win by 4: A's 5 right answers against B's 1 end it.
  const host = await open('host', { viewport: { width: 1280, height: 800 } });
  await host.goto(HOST);
  await host.click('#bSignIn');
  await host.waitForSelector('#setup:not([hidden])');
  await host.click('.lvl[data-l="b"]');
  await host.click('#mDown');
  await host.click('#bCreate');
  await host.waitForSelector('#lobby:not([hidden]) #qr svg');
  const code = (await host.locator('#code').innerText()).trim();
  const link = await host.locator('#link').innerText();
  const { db } = await user(true);
  const G = async () => (await getDoc(doc(db, 'games', code))).data();
  const subs = async () => (await getDocs(collection(db, 'games', code, 'subs'))).docs.map((d) => d.data());

  // 2. Four iPads join, one after the other: teams alternate.
  const ipads = {};
  for (const name of ['Seat 4', 'Tiger', 'Seat 7', 'Panda Bear Seat Number 2']) {
    const p = ipads[name] = await open(name, { viewport: { width: 820, height: 1180 }, hasTouch: true });
    await p.goto(link);
    await onScreen(p, 'join');
    await p.fill('#nick', name);
    await p.press('#nick', 'Enter');
    await onScreen(p, 'wait');
    await until(`${name} on the teacher screen`, async () => await host.locator('.rosters .nick', { hasText: name }).count() > 0);
  }
  assert.deepEqual(await host.locator('#teamA .nick').allInnerTexts(), ['Seat 4', 'Seat 7']);
  assert.deepEqual(await host.locator('#teamB .nick').allInnerTexts(), ['Tiger', 'Panda Bear Seat Number 2']);
  await shot(host, 'lobby');
  step('4 iPads join: Seat 4 and Seat 7 on A, Tiger and Panda Bear Seat Number 2 on B');

  const seed = pictureSeed('b');
  await updateDoc(doc(db, 'games', code), { seed });
  await host.click('#bStart');
  await host.waitForSelector('#play:not([hidden])');
  await until('playing', async () => (await G()).status === 'playing');
  const deck = makeDeck(5, 'b', seed);

  // The named student types an answer on their iPad once their team's question is on it.
  const answer = async (name, team, text) => {
    const p = ipads[name], g = await G(), qn = g.cur[team].qn, prevAt = g.last[team]?.at;
    await onScreen(p, 'turn');
    await until(`${name} sees question ${qn}`, async () => (await p.locator('#qtext').innerText()).trim() === g.cur[team].text);
    await until(`${name} can submit`, () => p.locator('#bSubmit').isEnabled());
    await p.fill('#ans', text ?? makeQuestion(5, 'b', deck[qn], qSeed(seed, team, qn)).answer.show);
    await p.press('#ans', 'Enter');
    return async () => until(`${name}'s answer checked`, async () => { const l = (await G()).last[team]; return l && l.at !== prevAt && l });
  };
  const send = async (name, team, text) => (await answer(name, team, text))();

  // 3. B: wrong, then right. A: right twice.
  assert.equal((await send('Tiger', 'B', 'nonsense')).ok, false);
  assert.equal((await send('Tiger', 'B')).ok, true); // waits out the 2 s lock
  assert.equal((await send('Seat 4', 'A')).ok, true);
  assert.equal((await send('Seat 7', 'A')).ok, true);
  const mid = await G();
  assert.deepEqual([mid.rope, mid.score.A, mid.score.B], [1, 2, 1]);
  assert.ok(mid.cur.A.pic && mid.cur.B.pic, 'picture questions on screen');
  step('mid-game: B wrong then right, A right twice; rope 1');

  await until('host shows the score', async () => (await host.locator('#scoreA').innerText()).trim() === '2');
  await host.waitForSelector('#qA .fig > *');
  await shot(host, 'play');
  await host.emulateMedia({ colorScheme: 'dark' });
  await shot(host, 'play-dark');
  await host.emulateMedia({ colorScheme: 'light' });
  await onScreen(ipads['Seat 4'], 'turn');
  await ipads['Seat 4'].waitForSelector('#qpic > *');
  await ipads['Seat 4'].evaluate(() => document.activeElement.blur());
  await shot(ipads['Seat 4'], 'student-my-turn');
  await onScreen(ipads['Seat 7'], 'watch');
  await shot(ipads['Seat 7'], 'student-not-my-turn');

  // 4. Reload the teacher screen: same score, and no sub is applied twice.
  const allSeen = async (n) => {
    await until(`${n} subs, all marked seen`, async () => { const s = await subs(); return s.length === n && s.every((x) => x.seen === true) }, 5000);
  };
  await allSeen(4);
  const before = await G();
  await host.reload();
  await host.waitForSelector('#play:not([hidden])');
  await host.waitForTimeout(2500);
  const after = await G();
  for (const k of ['rope', 'score', 'turn', 'cur', 'last', 'status']) assert.deepEqual(after[k], before[k], `${k} changed by the reload`);
  assert.equal((await host.locator('#scoreA').innerText()).trim(), '2');
  assert.equal((await host.locator('#scoreB').innerText()).trim(), '1');
  step('teacher reload mid-game: score, turn and questions unchanged');

  // 4b. An answer sent while the teacher screen is away counts exactly once when it is back.
  await host.goto('about:blank');
  const checked = await answer('Seat 4', 'A');
  await allSubs(5);
  assert.equal((await G()).score.A, 2);
  await host.goto(HOST);
  await host.waitForSelector('#play:not([hidden])');
  assert.equal((await checked()).ok, true);
  await host.waitForTimeout(1500);
  assert.deepEqual([(await G()).score.A, (await G()).rope], [3, 2]);
  await allSeen(5);
  step('answer sent while the teacher screen was away: counted once');

  // 5. A reaches its end of the rope.
  assert.equal((await send('Seat 7', 'A')).ok, true);
  assert.equal((await G()).status, 'playing');
  assert.equal((await send('Seat 4', 'A')).ok, true);
  await host.waitForSelector('#end:not([hidden])');
  const end = await G();
  assert.deepEqual([end.status, end.winner, end.rope, end.score.A, end.score.B], ['over', 'A', 4, 5, 1]);
  assert.match(await host.locator('#winner').innerText(), /Team A wins/);
  for (const p of Object.values(ipads)) await onScreen(p, 'end');
  assert.match(await ipads['Seat 7'].locator('#end').innerText(), /Your team wins!/);
  assert.match(await ipads['Panda Bear Seat Number 2'].locator('#end').innerText(), /Team A wins!/);
  await allSeen(7);
  await shot(host, 'end');
  step('A wins at rope 4 (A 5 right, B 1): end screen on the teacher screen and all iPads');

  // 6. Finish: nothing is left.
  assert.deepEqual([await left(`games/${code}`), await left(`games/${code}/players`), await left(`games/${code}/subs`)], [1, 4, 7]);
  await host.click('#bFinish');
  await host.waitForSelector('#setup:not([hidden])');
  await until('game deleted', async () => !(await left(`games/${code}`)));
  assert.equal(await left(`games/${code}/players`), 0);
  assert.equal(await left(`games/${code}/subs`), 0);
  for (const p of Object.values(ipads)) await onScreen(p, 'note');
  step('Finish: game, players and answers deleted');

  assert.deepEqual(errors, [], errors.join('\n'));
  step('no page errors');

  async function allSubs(n) { await until(`${n} subs`, async () => (await subs()).length === n) }
} catch (e) {
  failed = true;
  console.log('FAIL ' + (e.stack || e));
} finally {
  await browser?.close();
  server.kill();
}
process.exit(failed ? 1 : 0);
