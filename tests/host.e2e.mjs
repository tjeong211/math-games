// Teacher screen (tug/index.html) against the emulators. Run with: npm run test:e2e. Port 8769 must be free.
// Fake students and a few test-only changes go through the Firebase SDK in Node.
import assert from 'node:assert/strict';
import { doc, getDoc, getDocs, collection, setDoc, addDoc, updateDoc, serverTimestamp, onSnapshot, Timestamp } from 'firebase/firestore';
import { makeDeck, makeQuestion, qSeed, UNITS_READY } from '../tug/js/gen/index.js';
import { chromium, OUT, until, step, serve, user } from './e2e-helpers.mjs';

const PORT = 8769;
const URL0 = `http://127.0.0.1:${PORT}/tug/index.html?emu=1&testSignIn=1`;

const server = await serve(PORT);
let browser, failed = false;
try {
  browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
  await ctx.route('**/*github.io*/**', (r) => r.abort());
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // The Class Hub requests are aborted on purpose (the fallback theme is used).
  page.on('console', (m) => { if (m.type() === 'error' && !m.location().url.includes('github.io')) errors.push(`console: ${m.text()} ${m.location().url}`) });
  const shot = async (name) => {
    for (const scheme of ['light', 'dark']) {
      await page.emulateMedia({ colorScheme: scheme });
      await page.waitForTimeout(350); // rope animation
      await page.screenshot({ path: `${OUT}host-${name}-${scheme}.png` });
    }
    await page.emulateMedia({ colorScheme: 'light' });
  };

  // 1. Sign in, set up, create.
  await page.goto(URL0);
  await page.click('#bSignIn');
  await page.waitForSelector('#setup:not([hidden])');
  assert.equal(await page.locator('.unit[data-u="5"]').isEnabled(), true);
  for (const n of [1, 2, 3, 4, 5]) {
    if (UNITS_READY[n]) assert.equal(await page.locator(`.unit[data-u="${n}"]`).isEnabled(), true);
    else assert.match(await page.locator(`.unit[data-u="${n}"]`).innerText(), /Coming soon/);
  }
  await page.click('.lvl[data-l="b"]');
  await page.click('#bCreate');
  await page.waitForSelector('#lobby:not([hidden]) #qr svg');
  const code = (await page.locator('#code').innerText()).trim();
  assert.match(code, /^[A-HJ-NP-Z]{4}$/);
  const link = await page.locator('#link').innerText();
  assert.equal(link, `http://127.0.0.1:${PORT}/tug/join.html?g=${code}&emu=1`);
  assert.equal(await page.locator('#bStart').isDisabled(), true);
  step(`create game: code ${code}, QR shown, link ${link}, Start disabled`);

  // 2. Two fake players. Both say team A; the host puts the second one on B.
  const t = await user(true);
  const g0 = (await getDoc(doc(t.db, 'games', code))).data();
  assert.equal(g0.status, 'lobby');
  assert.equal(typeof g0.seed, 'number');
  assert.ok(g0.expireAt?.toMillis() > Date.now() + 23 * 3600e3);
  const s1 = await user(false), s2 = await user(false);
  const join = (s, nick) => setDoc(doc(s.db, 'games', code, 'players', s.uid), { nick, team: 'A', at: serverTimestamp(), expireAt: g0.expireAt });
  await join(s1, ' Seat 4 ');
  await until('first player in A', () => page.locator('#teamA .nick').count());
  await join(s2, '<b>Owl</b>');
  await until('second player in B', () => page.locator('#teamB .nick').count());
  assert.deepEqual(await page.locator('#teamA .nick').allInnerTexts(), ['Seat 4']);
  assert.deepEqual(await page.locator('#teamB .nick').allInnerTexts(), ['<b>Owl</b>']);
  assert.equal(await page.locator('#teamB b').count(), 0, 'nickname must not become HTML');
  await until('Start enabled', () => page.locator('#bStart').isEnabled());
  const p2 = await until('player 2 team rewritten', async () => {
    const d = (await getDoc(doc(t.db, 'games', code, 'players', s2.uid))).data();
    return d.team === 'B' && d;
  });
  assert.equal(p2.team, 'B');
  const g1 = (await getDoc(doc(t.db, 'games', code))).data();
  assert.deepEqual(g1.order, { A: [s1.uid], B: [s2.uid] });
  assert.equal(g1.expireAt.toMillis(), g0.expireAt.toMillis());
  step('two players appear in A and B, nick shown as text, Start enabled, team rewritten');
  // 2b. A third student: ⇄ moves them to B, ✕ removes them. No error message on the screen.
  const msgHidden = () => page.locator('#msg').isHidden();
  const s3 = await user(false);
  await join(s3, 'Seat 9');
  await until('third player listed', () => page.locator(`li[data-uid="${s3.uid}"]`).count());
  const team3 = (await getDoc(doc(t.db, 'games', code))).data().order.A.includes(s3.uid) ? 'A' : 'B';
  await page.click(`li[data-uid="${s3.uid}"] .mv`);
  await until('moved', async () => (await getDoc(doc(t.db, 'games', code))).data().order[team3 === 'A' ? 'B' : 'A'].includes(s3.uid));
  await until('moved doc team', async () => (await getDoc(doc(t.db, 'games', code, 'players', s3.uid))).data().team !== team3);
  await page.waitForTimeout(800);
  assert.notEqual((await getDoc(doc(t.db, 'games', code, 'players', s3.uid))).data().team, team3, 'team must not flip back');
  assert.ok(await msgHidden(), 'no message after ⇄: ' + await page.locator('#msg').innerText());
  await page.click(`li[data-uid="${s3.uid}"] .rm`);
  await until('removed from list', async () => !(await page.locator(`li[data-uid="${s3.uid}"]`).count()));
  await until('doc deleted', async () => !(await getDoc(doc(t.db, 'games', code, 'players', s3.uid))).exists());
  await page.waitForTimeout(1500);
  const g1b = (await getDoc(doc(t.db, 'games', code))).data();
  assert.deepEqual(g1b.order, { A: [s1.uid], B: [s2.uid] });
  assert.ok(await msgHidden(), 'no message after ✕: ' + await page.locator('#msg').innerText());
  step('⇄ moves a student (team stays moved), ✕ removes them, no error message');
  await shot('lobby');

  // 3. Start. The game doc gets the questions, never the answers.
  await page.click('#bStart');
  await page.waitForSelector('#play:not([hidden])');
  const g2 = await until('playing', async () => { const d = (await getDoc(doc(t.db, 'games', code))).data(); return d.status === 'playing' && d });
  assert.equal(g2.turn.A, s1.uid);
  assert.equal(g2.turn.B, s2.uid);
  assert.equal(g2.cur.A.qn, 0);
  const deck = makeDeck(g2.unit, g2.level, g2.seed);
  const qA0 = makeQuestion(g2.unit, g2.level, deck[0], qSeed(g2.seed, 'A', 0));
  assert.equal(g2.cur.A.text, qA0.text);
  assert.ok(!JSON.stringify(g2.cur).includes('"answer"'));
  assert.equal(await page.locator('#qA .qtext').innerText(), qA0.text);
  assert.match(await page.locator('#upA').innerText(), /Seat 4/);
  step('start: turns, cur A matches the deck, question shown');

  // 4. Subs: wrong, then right. Each is marked seen and counted once.
  const sub = (s, team, qn, text) => addDoc(collection(s.db, 'games', code, 'subs'), { uid: s.uid, team, qn, text, at: serverTimestamp(), expireAt: g0.expireAt });
  const r1 = await sub(s1, 'A', 0, 'nonsense');
  const g3 = await until('wrong counted', async () => { const d = (await getDoc(doc(t.db, 'games', code))).data(); return d.last.A && d });
  assert.equal(g3.last.A.ok, false);
  assert.equal(g3.rope, 0);
  assert.equal((await getDoc(doc(t.db, r1.path))).data().seen, true);
  await new Promise((r) => setTimeout(r, 2100)); // wrong-answer lock
  await sub(s1, 'A', 0, qA0.answer.show);
  const g4 = await until('right counted', async () => { const d = (await getDoc(doc(t.db, 'games', code))).data(); return d.rope === 1 && d });
  assert.equal(g4.score.A, 1);
  assert.equal(g4.cur.A.qn, 1);
  await until('rope shows A score', async () => (await page.locator('#scoreA').innerText()).trim() === '1');
  step('wrong sub: last.ok false; right sub: rope 1, score 1, next question; subs seen');
  await shot('play');

  // 4b. Pause, Resume, Skip.
  await page.click('#bPause');
  await until('paused', async () => (await getDoc(doc(t.db, 'games', code))).data().status === 'paused');
  await until('Resume label', async () => (await page.locator('#bPause').innerText()).trim() === 'Resume');
  await page.click('#bPause');
  await until('resumed', async () => (await getDoc(doc(t.db, 'games', code))).data().status === 'playing');
  await page.click('#bSkipA');
  await until('skipped', async () => (await getDoc(doc(t.db, 'games', code))).data().last.A === null);
  const g4b = (await getDoc(doc(t.db, 'games', code))).data();
  assert.equal(g4b.turn.A, s1.uid); // only one player on A
  assert.equal(g4b.cur.A.qn, 1);
  assert.ok(await msgHidden());
  step('pause, resume, skip');

  // 5. Reload the host: nothing counted twice, still playing.
  await page.reload();
  await page.waitForSelector('#play:not([hidden])');
  await page.waitForTimeout(1500);
  const g5 = (await getDoc(doc(t.db, 'games', code))).data();
  assert.equal(g5.rope, 1);
  assert.equal(g5.score.A, 1);
  // A right answer for A's question 1 after the reload: answers rebuilt from the seed.
  const qA1 = makeQuestion(g2.unit, g2.level, deck[1], qSeed(g2.seed, 'A', 1));
  // A has one player, so the same student goes again.
  await sub(s1, 'A', 1, qA1.answer.show);
  await until('right after reload', async () => (await getDoc(doc(t.db, 'games', code))).data().rope === 2);
  step('host reload: resumes, no double count, answers rebuilt');

  // 6. Time out: move the start back 20 minutes; the host ends the game.
  await updateDoc(doc(t.db, 'games', code), { startedAt: g2.startedAt - 20 * 60e3 });
  await page.waitForSelector('#end:not([hidden])');
  const g6 = (await getDoc(doc(t.db, 'games', code))).data();
  assert.equal(g6.status, 'over');
  assert.equal(g6.winner, 'A');
  assert.match(await page.locator('#winner').innerText(), /Team A/);
  step('time up: status over, winner A, end screen');

  // 7. Play again: subs gone, new seed, same teams.
  await page.click('#bAgain');
  await page.waitForSelector('#play:not([hidden])');
  const g7 = await until('playing again', async () => { const d = (await getDoc(doc(t.db, 'games', code))).data(); return d.status === 'playing' && d });
  assert.notEqual(g7.seed, g2.seed);
  assert.equal(g7.rope, 0);
  assert.deepEqual(g7.order, g1.order);
  assert.equal(g7.expireAt.toMillis(), g0.expireAt.toMillis());
  assert.equal((await getDocs(collection(t.db, 'games', code, 'subs'))).size, 0);
  step('play again: new seed, rope 0, same teams, subs deleted');

  // 8. End game (two taps), then Finish deletes everything.
  await page.click('#bEnd');
  await page.click('#bEnd');
  await page.waitForSelector('#end:not([hidden])');
  assert.match(await page.locator('#winner').innerText(), /tie/i);
  await page.click('#bFinish');
  await page.waitForSelector('#setup:not([hidden])');
  await until('game deleted', async () => !(await getDoc(doc(t.db, 'games', code))).exists());
  assert.equal((await getDocs(collection(t.db, 'games', code, 'players'))).size, 0);
  step('end game and finish: game and players deleted, back to set up');

  // 9. Cancel game in the lobby: one tap only arms it, the second deletes the game.
  await page.click('#bCreate');
  await page.waitForSelector('#lobby:not([hidden])');
  const c2 = (await page.locator('#code').innerText()).trim();
  const g9 = (await getDoc(doc(t.db, 'games', c2))).data();
  await setDoc(doc(s1.db, 'games', c2, 'players', s1.uid), { nick: 'Tiger', team: 'A', at: serverTimestamp(), expireAt: g9.expireAt });
  await until('player listed', () => page.locator('#teamA .nick').count());
  await page.click('#bCancel');
  assert.equal(await page.locator('#bCancel').innerText(), 'Tap again to cancel');
  assert.equal((await getDoc(doc(t.db, 'games', c2))).exists(), true);
  const statuses = [];
  const stop = onSnapshot(doc(t.db, 'games', c2), (s) => { if (s.exists()) statuses.push(s.data().status) });
  await until('listening', () => statuses.length);
  await page.click('#bCancel');
  await page.waitForSelector('#setup:not([hidden])');
  await until('cancelled game deleted', async () => !(await getDoc(doc(t.db, 'games', c2))).exists());
  assert.equal((await getDocs(collection(t.db, 'games', c2, 'players'))).size, 0);
  stop();
  assert.equal(statuses.at(-1), 'over', 'closed to new players before deleting');
  step('cancel game in the lobby (two taps): closed, game and players deleted, back to set up');

  // 10. Day-old games are deleted when the teacher screen signs in, even the saved one; fresh ones stay.
  const seed = async (c, expireAt) => {
    await setDoc(doc(t.db, 'games', c), {
      host: t.uid, status: 'playing', order: { A: [s1.uid], B: [] }, turn: { A: s1.uid, B: null }, expireAt,
    });
    await setDoc(doc(s1.db, 'games', c, 'players', s1.uid), { nick: 'Old', team: 'A', at: serverTimestamp(), expireAt });
    await addDoc(collection(s1.db, 'games', c, 'subs'), { uid: s1.uid, team: 'A', qn: 0, text: '1', at: serverTimestamp(), expireAt });
  };
  // The rules hide the subs of a deleted game, so count as the emulator's admin.
  const count = async (path) => {
    const r = await fetch(`http://127.0.0.1:8080/v1/projects/demo-tug/databases/(default)/documents/${path}`, { headers: { Authorization: 'Bearer owner' } });
    assert.ok(r.ok, `count ${path}: ${r.status}`);
    return (await r.json()).documents?.length ?? 0;
  };
  const past = Timestamp.fromMillis(Date.now() - 1000);
  await seed('ZZZA', past); // old
  await seed('ZZZB', past); // old, and saved as this screen's open game
  await seed('ZZZC', Timestamp.fromMillis(Date.now() + 3600e3)); // fresh
  assert.equal(await count('games/ZZZA/subs'), 1);
  await page.evaluate(() => localStorage.setItem('tug-host-game', 'ZZZB'));
  await page.reload();
  await page.waitForSelector('#setup:not([hidden])');
  for (const c of ['ZZZA', 'ZZZB']) {
    await until(`${c} deleted`, async () => !(await getDoc(doc(t.db, 'games', c))).exists());
    assert.equal(await count(`games/${c}/players`), 0);
    assert.equal(await count(`games/${c}/subs`), 0);
  }
  assert.equal((await getDoc(doc(t.db, 'games', 'ZZZC'))).data().status, 'playing');
  assert.equal(await count('games/ZZZC/players'), 1);
  assert.equal(await count('games/ZZZC/subs'), 1);
  step('sign-in: old games with players and subs deleted, fresh game kept');

  assert.ok(await msgHidden(), 'no message at the end');
  assert.deepEqual(errors, [], errors.join('\n'));
  step('no page errors');
} catch (e) {
  failed = true;
  console.log('FAIL ' + (e.stack || e));
} finally {
  await browser?.close();
  server.kill();
}
process.exit(failed ? 1 : 0);
