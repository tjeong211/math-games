// Student screen (tug/join.html) against the emulators, with the real teacher screen as host.
// Run with: npm run test:e2e. Port 8771 must be free.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { initializeApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, signInWithCredential, GoogleAuthProvider } from 'firebase/auth';
import { getFirestore, connectFirestoreEmulator, doc, getDoc, getDocs, collection } from 'firebase/firestore';
import { makeDeck, makeQuestion, qSeed } from '../tug/js/gen/index.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = fileURLToPath(new URL('..', import.meta.url));
const PORT = 8771;
const BASE = `http://127.0.0.1:${PORT}/tug/`;
const OUT = root + 'tests/out/';
mkdirSync(OUT, { recursive: true });
const FORBIDDEN = /games\.js|\/gen\/|answers\.js|game\.js|host(-view)?\.js/;

const until = async (what, fn, ms = 15000) => {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > end) throw new Error(`timed out: ${what}`);
    await new Promise((r) => setTimeout(r, 150));
  }
};
const step = (s) => console.log('ok  ' + s);

// The test teacher reads Firestore in Node (same fake Google account as the host page).
async function teacher() {
  const app = initializeApp({ projectId: 'demo-tug', apiKey: 'demo-key' }, 'teacher');
  const auth = getAuth(app), db = getFirestore(app);
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  await signInWithCredential(auth, GoogleAuthProvider.credential('{"sub":"teacher1","email":"t@example.com","email_verified":true}'));
  return db;
}

const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: root, stdio: 'ignore' });
let browser, failed = false;
try {
  for (let i = 0; ; i++) {
    try { await fetch(BASE + 'join.html'); break } catch (e) { if (i > 50) throw e; await new Promise((r) => setTimeout(r, 100)) }
  }
  browser = await chromium.launch();
  const errors = [], requests = [];
  const watch = (page, who) => {
    page.on('pageerror', (e) => errors.push(`${who}: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error' && !m.location().url.includes('github.io')) errors.push(`${who} console: ${m.text()} ${m.location().url}`) });
  };

  // Teacher screen in its own browser context (its own sign-in).
  const hctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await hctx.route('**/*github.io*/**', (r) => r.abort());
  const host = await hctx.newPage();
  watch(host, 'host');

  // Each student is a separate iPad: own context, own anonymous sign-in.
  const ipad = async (who) => {
    const ctx = await browser.newContext({ viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2, hasTouch: true });
    await ctx.route('**/*github.io*/**', (r) => r.abort());
    const page = await ctx.newPage();
    watch(page, who);
    page.on('request', (r) => requests.push(r.url()));
    return page;
  };
  const screen = (page) => page.locator('body').getAttribute('data-screen');
  const onScreen = (page, name) => until(`${name} screen`, async () => (await screen(page)) === name);
  const shot = async (page, name) => {
    for (const scheme of ['light', 'dark']) {
      await page.emulateMedia({ colorScheme: scheme });
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${OUT}join-${name}-${scheme}.png` });
    }
    await page.emulateMedia({ colorScheme: 'light' });
  };

  // 0. Bad code: a friendly message.
  const s1 = await ipad('s1');
  await s1.goto(BASE + 'join.html?g=ZZZZ&emu=1');
  await onScreen(s1, 'note');
  assert.equal((await s1.locator('#note').innerText()).trim(), 'Game not found. Check the code.');
  step('unknown game: "Game not found. Check the code."');

  // 1. Teacher creates a Beginner Unit 5 game.
  await host.goto(BASE + 'index.html?emu=1&testSignIn=1');
  await host.click('#bSignIn');
  await host.waitForSelector('#setup:not([hidden])');
  await host.click('.lvl[data-l="b"]');
  await host.click('#bCreate');
  await host.waitForSelector('#lobby:not([hidden]) #qr svg');
  const code = (await host.locator('#code').innerText()).trim();
  const link = await host.locator('#link').innerText();
  const db = await teacher();
  const G = async () => (await getDoc(doc(db, 'games', code))).data();

  // 2. Three students join: A, B, A.
  await s1.goto(link);
  await onScreen(s1, 'join');
  const nick = s1.locator('#nick');
  assert.equal(await nick.getAttribute('maxlength'), '12');
  assert.match(await s1.locator('#join').innerText(), /Nickname or seat number/);
  assert.match(await s1.locator('#join').innerText(), /Not your full name/);
  await shot(s1, 'join');
  await s1.click('#bJoin'); // empty nickname: stays on join
  await s1.waitForTimeout(300);
  assert.equal(await screen(s1), 'join');
  await nick.fill('  Seat 4  ');
  await s1.click('#bJoin');
  await onScreen(s1, 'wait');
  await until('s1 on Team A', async () => /Team A/.test(await s1.locator('#wait').innerText()));
  const s2 = await ipad('s2'), s3 = await ipad('s3');
  for (const [p, n] of [[s2, '<b>Rosa</b>'], [s3, 'Seat 9']]) {
    await p.goto(link);
    await onScreen(p, 'join');
    await p.fill('#nick', n);
    await p.press('#nick', 'Enter');
    await onScreen(p, 'wait');
    await until(`${n} listed by host`, async () => (await G()).order.A.length + (await G()).order.B.length >= (p === s2 ? 2 : 3));
  }
  const g1 = await G();
  const uid = async (p) => p.evaluate(() => document.body.dataset.uid);
  const [u1, u2, u3] = [await uid(s1), await uid(s2), await uid(s3)];
  assert.deepEqual(g1.order, { A: [u1, u3], B: [u2] });
  const p1 = (await getDoc(doc(db, 'games', code, 'players', u1))).data();
  assert.equal(p1.nick, 'Seat 4');
  assert.equal(p1.expireAt.toMillis(), g1.expireAt.toMillis());
  await until('s2 on Team B', async () => /Team B/.test(await s2.locator('#wait').innerText()));
  assert.match(await s3.locator('#wait').innerText(), /Team A/);
  step('join: nickname trimmed, max 12, wait screen shows the host-given team');
  await shot(s2, 'wait');

  // 3. Start. Whose turn it is sees the question; the teammate sees "Help your teammate".
  await host.click('#bStart');
  await onScreen(s1, 'turn');
  const g2 = await G();
  assert.equal((await s1.locator('#qtext').innerText()).trim(), g2.cur.A.text);
  assert.equal((await s1.locator('#qcat').innerText()).trim(), g2.cats[g2.cur.A.cat]);
  assert.equal(await s1.locator('#ans').getAttribute('inputmode'), 'decimal');
  await onScreen(s3, 'watch');
  assert.equal((await s3.locator('#watchMsg').innerText()).trim(), "Seat 4's turn. Help your teammate!");
  assert.equal(await s3.locator('#rope').isVisible(), true);
  await onScreen(s2, 'turn');
  step('start: the player on turn sees the question, the teammate sees "Help your teammate"');
  await shot(s3, 'watch');

  // 4. Reload (sleep): back to the same screen, no join form.
  await s3.reload();
  await onScreen(s3, 'watch');
  assert.equal(await s3.locator('#join').isHidden(), true);
  await s1.reload();
  await onScreen(s1, 'turn');
  assert.equal(await s1.locator('#join').isHidden(), true);
  step('reload: same player, same screen, no join form');

  // 5. Keypad buttons, then a wrong answer: shake, "Try again", locked 2 s.
  await s1.click('#ans');
  await s1.keyboard.type('3');
  await s1.click('.keys button[data-k=" "]');
  await s1.keyboard.type('1');
  await s1.click('.keys button[data-k="/"]');
  await s1.keyboard.type('2');
  assert.equal(await s1.inputValue('#ans'), '3 1/2');
  for (const k of [':', '$', ' R ']) assert.equal(await s1.locator(`.keys button[data-k="${k}"]`).count(), 1, `key ${k}`);
  await s1.fill('#ans', 'nonsense');
  await s1.press('#ans', 'Enter');
  await until('try again', async () => /Try again/.test(await s1.locator('#fb').innerText()));
  assert.equal(await s1.locator('#bSubmit').isDisabled(), true);
  assert.equal((await G()).last.A.ok, false);
  await shot(s1, 'tryagain');
  await until('unlocked', () => s1.locator('#bSubmit').isEnabled(), 4000);
  // A reload during the lock keeps the lock (when the page is back in time to see it).
  const prevAt = (await G()).last.A.at;
  await s1.fill('#ans', 'nonsense2');
  await s1.press('#ans', 'Enter');
  const wrongAt = await until('second wrong', async () => { const l = (await G()).last.A; return l.at !== prevAt && l.at });
  await s1.reload();
  await onScreen(s1, 'turn');
  if (Date.now() - wrongAt < 1600) assert.equal(await s1.locator('#bSubmit').isDisabled(), true, 'still locked after reload');
  else console.log('note: reload took too long to check the lock');
  await until('unlocked after reload', () => s1.locator('#bSubmit').isEnabled(), 4000);
  step('keypad inserts / : $ R and space; wrong answer: "Try again", Submit locked, then unlocked');

  // 6. Right answer: "Correct!", then the turn passes to the teammate.
  const deck = makeDeck(g2.unit, g2.level, g2.seed);
  const answer = (team, qn) => makeQuestion(g2.unit, g2.level, deck[qn], qSeed(g2.seed, team, qn)).answer.show;
  await s1.fill('#ans', answer('A', 0));
  await s1.click('#bSubmit');
  await until('correct', async () => /Correct!/.test(await s1.locator('#fb, #ok').allInnerTexts().then((a) => a.join(' '))), 5000);
  await onScreen(s1, 'watch');
  assert.equal((await s1.locator('#watchMsg').innerText()).trim(), "Seat 9's turn. Help your teammate!");
  await onScreen(s3, 'turn');
  assert.equal((await G()).rope, 1);
  step('right answer: "Correct!", the turn moves to the teammate');

  // 7. Team B answers until a picture question comes up (for the screenshot).
  let g = await G();
  for (let i = 0; !g.cur.B.pic && i < 4; i++) {
    const qn = g.cur.B.qn;
    // Wait for the question on screen (after the "Correct!" hold), as a student would.
    await until('B question shown', async () => (await s2.locator('#qtext').innerText()).trim() === g.cur.B.text);
    await s2.fill('#ans', answer('B', qn));
    await s2.click('#bSubmit');
    await until('B next question', async () => (g = await G()).cur.B.qn === qn + 1);
  }
  await until('B question shown', async () => (await s2.locator('#qtext').innerText()).trim() === g.cur.B.text);
  if (g.cur.B.pic) {
    await s2.waitForSelector('#qpic svg, #qpic .objs, #qpic .tape, #qpic table');
    step('picture question drawn');
  } else console.log('note: no picture question in the first 5 for team B');
  await shot(s2, 'turn');

  // 8. Pause: a one-line message, then back.
  await host.click('#bPause');
  await onScreen(s3, 'note');
  assert.equal((await s3.locator('#note').innerText()).trim(), 'Paused. Wait for your teacher.');
  await host.click('#bPause');
  await onScreen(s3, 'turn');
  step('pause: "Paused. Wait for your teacher.", then back');

  // 9. The teacher removes a student (✕): their screen shows the join form again.
  await host.click('#play details.who summary');
  await host.click(`#playA li[data-uid="${u3}"] .rm`);
  await onScreen(s3, 'join');
  await until('turn passes back to s1', async () => (await G()).turn.A === u1);
  await onScreen(s1, 'turn');
  step('removed by the teacher: join form again; turn passes on');

  // 10. Team B pulls ahead (so there is a winner), then End game.
  // The first answer also checks the "Correct!" hold: B has one player, so the next question is
  // theirs too, but Enter during the hold must send nothing.
  g = await G();
  for (let first = true; first || g.rope >= 0; first = false) {
    const qn = g.cur.B.qn;
    await until('B question shown', async () => (await s2.locator('#qtext').innerText()).trim() === g.cur.B.text);
    await s2.fill('#ans', answer('B', qn));
    await s2.click('#bSubmit');
    await until('B next question', async () => (g = await G()).cur.B.qn === qn + 1);
    if (!first) continue;
    await until('correct shown', async () => /Correct!/.test(await s2.locator('#fb').innerText()), 3000);
    await s2.fill('#ans', 'nonsense');
    await s2.press('#ans', 'Enter');
    assert.equal(await s2.locator('#bSubmit').isDisabled(), true, 'Submit locked during "Correct!"');
    await s2.waitForTimeout(1500);
    const gh = await G();
    assert.ok(!gh.last.B || gh.last.B.ok, 'nothing sent during the hold');
    const subsB = (await getDocs(collection(db, 'games', code, 'subs'))).docs.map((d) => d.data()).filter((d) => d.uid === u2 && d.qn === qn + 1);
    assert.equal(subsB.length, 0, 'no sub for the next question during the hold');
    await until('next question after the hold', async () => (await s2.locator('#qtext').innerText()).trim() === gh.cur.B.text);
    assert.equal(await s2.inputValue('#ans'), '');
    step('"Correct!" hold: Submit locked, Enter sends nothing, then the next question');
  }
  await host.click('#bEnd');
  await host.click('#bEnd');
  await onScreen(s1, 'end');
  await onScreen(s2, 'end');
  const w = (await G()).winner;
  const endA = (await s1.locator('#end').innerText()), endB = (await s2.locator('#end').innerText());
  assert.equal(w, 'B');
  assert.match(endB, /Your team wins!/);
  assert.match(endA, /Team B wins!/);
  assert.match(endA, /Good try!/);
  assert.equal(await s1.locator('#rope').isVisible(), true);
  step(`end screen (winner ${w}), rope shown`);
  await shot(s1, 'end');
  await shot(s2, 'end2');

  // 10b. Play again while a student is at question 0: the new question, an empty box, no feedback.
  await host.click('#bAgain');
  const ga = await until('playing again', async () => { const d = await G(); return d.status === 'playing' && d });
  await onScreen(s1, 'turn');
  await until('A question 0 shown', async () => (await s1.locator('#qtext').innerText()).trim() === ga.cur.A.text);
  await s1.fill('#ans', 'nonsense');
  await s1.press('#ans', 'Enter');
  await until('try again (2nd game)', async () => /Try again/.test(await s1.locator('#fb').innerText()));
  await s1.fill('#ans', 'half typed');
  await host.click('#bEnd');
  await host.click('#bEnd');
  await onScreen(s1, 'end');
  await host.click('#bAgain');
  const gb = await until('playing a third time', async () => { const d = await G(); return d.status === 'playing' && d.seed !== ga.seed && d });
  assert.equal(gb.cur.A.qn, 0);
  await onScreen(s1, 'turn');
  assert.equal((await s1.locator('#qtext').innerText()).trim(), gb.cur.A.text, 'new question after Play again');
  assert.equal(await s1.inputValue('#ans'), '', 'answer box cleared');
  assert.equal((await s1.locator('#fb').innerText()).trim(), '', 'feedback cleared');
  assert.equal(await s1.locator('#bSubmit').isEnabled(), true);
  // And it counts against the new question.
  const deckB = makeDeck(gb.unit, gb.level, gb.seed);
  await s1.fill('#ans', makeQuestion(gb.unit, gb.level, deckB[0], qSeed(gb.seed, 'A', 0)).answer.show);
  await s1.click('#bSubmit');
  await until('right in new game', async () => (await G()).score.A === 1);
  step('Play again: new question shown, box and feedback cleared, answer counts');

  // 11. No answers on the student page: page source and network requests.
  const studentReqs = requests.filter((u) => u.startsWith(`http://127.0.0.1:${PORT}/`));
  const bad = studentReqs.filter((u) => FORBIDDEN.test(new URL(u).pathname));
  assert.deepEqual(bad, [], 'student page loaded ' + bad.join(', '));
  assert.ok(studentReqs.some((u) => u.endsWith('/tug/js/join.js')), 'join.js loaded');
  for (const f of ['tug/join.html', 'tug/js/join.js']) {
    const src = readFileSync(root + f, 'utf8');
    assert.doesNotMatch(src, FORBIDDEN, `${f} mentions a teacher-only file`);
  }
  const imports = [...readFileSync(root + 'tug/js/join.js', 'utf8').matchAll(/(?:import|from)\s*\(?\s*['"]([^'"]+)['"]/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(imports)], ['./fb.js']);
  const modules = new Set(studentReqs.map((u) => new URL(u).pathname).filter((p) => p.startsWith('/tug/')));
  step(`no games.js, gen/ or answers.js (student loaded: ${[...modules].join(' ')})`);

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
