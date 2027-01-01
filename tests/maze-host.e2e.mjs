// Math Maze teacher screen (maze/index.html) against the emulators. Run with: npm run test:e2e. Port 8772 must be free.
// Names and IDs here are made up.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { doc, getDoc, getDocs, collection, setDoc, addDoc, query, where, serverTimestamp, Timestamp } from 'firebase/firestore';
import { hashId, mergeGame } from '../maze/js/records.js';
import { chromium, OUT, until, step, serve, user, watch } from './e2e-helpers.mjs';

const PORT = 8772;
const URL0 = `http://127.0.0.1:${PORT}/maze/index.html?emu=1&testSignIn=1`;
const IDS = ['000123', '000124', '000125', '000777', '000888', '000999'];

const server = await serve(PORT);
let browser, failed = false;
try {
  browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
  await ctx.route('**/*github.io*/**', (r) => r.abort());
  const page = await ctx.newPage(), errors = [];
  watch(page, 'host', errors);
  const t = await user(true);
  const rosters = async () => (await getDocs(collection(t.db, 'rosters'))).docs.map((d) => ({ id: d.id, ...d.data() }));
  const roster = async () => (await rosters())[0];
  const names = () => page.locator('#roster .nm').allInnerTexts();
  const shot = async (name) => {
    await page.screenshot({ path: `${OUT}${name}.png` });
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.screenshot({ path: `${OUT}${name}-dark.png` });
    await page.emulateMedia({ colorScheme: 'light' });
  };
  // The second tap of a two-tap button only counts after half a second.
  const twoTap = async (sel) => { await page.click(sel); await page.waitForTimeout(600); await page.click(sel) };

  // 1. Signed out, every address shows the sign-in screen.
  await page.goto(URL0 + '#records');
  await page.waitForSelector('#signin:not([hidden])');
  assert.equal(await page.locator('#records').isHidden(), true);
  assert.equal(await page.locator('a.home[href="../index.html"]').isVisible(), true);
  await page.evaluate(() => { location.hash = '' });
  await page.click('#bSignIn');
  await page.waitForSelector('#home:not([hidden])');
  await shot('maze-home');
  await page.click('#bNew');
  await page.waitForSelector('#setup:not([hidden])');
  assert.match(await page.locator('#topics').innerText(), /Unit 1[\s\S]*Grids & Parallelograms[\s\S]*Unit 5/);
  assert.equal(await page.locator('#bCreate').isDisabled(), true, 'no topic and no class yet');
  await page.click('#top a[href="#home"]');
  step('sign in, home, New game opens set up');

  // 2. New class, then a messy paste: the errors are listed and nothing is saved.
  await page.click('#bClasses');
  await page.waitForSelector('#classes:not([hidden])');
  await page.fill('#newName', 'Period 1');
  await page.click('#bNewClass');
  await page.waitForSelector('#klass:not([hidden])');
  const r0 = await roster();
  assert.equal(r0.name, 'Period 1');
  assert.match(r0.salt, /^[0-9a-f]{32}$/);
  assert.deepEqual(r0.students, []);
  await page.fill('#paste', '\nPanda, 000123\n  Koala \t 000124 \n"Fox, Red",000125\nJust A Name\npanda, 000777\nOtter, 000123\n');
  await page.click('#bPaste');
  await page.waitForSelector('#errors:not([hidden]) li');
  const errs = await page.locator('#errors li').allInnerTexts();
  assert.deepEqual(errs.map((e) => e.split(':')[0]), ['Line 5', 'Line 6', 'Line 7']);
  assert.match(errs[1], /already on line 2/);
  assert.deepEqual((await roster()).students, []);
  await shot('maze-classes-errors');
  step('messy paste: three clear line errors, nothing saved, text kept');

  // 3. Fix and save: hashes only.
  await page.fill('#paste', 'Panda, 000123\nKoala\t000124\n"Fox, Red",000125\n');
  await page.click('#bPaste');
  await until('three students', async () => (await names()).length === 3);
  assert.equal(await page.inputValue('#paste'), '');
  assert.equal(await page.locator('#errors').isHidden(), true);
  const r1 = await roster();
  assert.equal(r1.salt, r0.salt);
  assert.deepEqual(r1.students.map((s) => s.name), ['Panda', 'Koala', 'Fox, Red']);
  assert.equal(r1.students[0].hash, await hashId(r1.salt, '000123'));
  assert.equal(new Set(r1.students.map((s) => s.key)).size, 3);
  for (const s of r1.students) assert.deepEqual(Object.keys(s).sort(), ['hash', 'key', 'name']);
  step('fixed paste saved with hashes');

  // 4. Add one, refuse a taken ID, give a new ID, remove.
  const add = async (name, id) => { await page.fill('#addName', name); await page.fill('#addId', id); await page.click('#bAdd') };
  await add('Otter', '000124');
  await until('taken ID refused', async () => /belongs to Koala/.test(await page.locator('#errors').innerText()));
  await add('koala', '000888');
  await until('taken name refused', async () => /already in this class/.test(await page.locator('#errors').innerText()));
  await add('Otter', '000777');
  await until('added', async () => (await names()).includes('Otter'));
  const panda = r1.students[0].key;
  await page.click(`#roster tr[data-key="${panda}"] .reid`);
  await page.fill(`#roster tr[data-key="${panda}"] input`, '000999');
  await page.click(`#roster tr[data-key="${panda}"] .save`);
  const wantHash = await hashId(r1.salt, '000999');
  await until('new ID saved', async () => (await roster()).students.find((s) => s.key === panda).hash === wantHash);
  const otter = (await roster()).students.find((s) => s.name === 'Otter').key;
  await page.dblclick(`#roster tr[data-key="${otter}"] .rm`);
  await page.waitForTimeout(700);
  assert.equal((await roster()).students.length, 4, 'a double tap only arms');
  await page.click(`#roster tr[data-key="${otter}"] .rm`);
  await until('removed', async () => (await roster()).students.length === 3);
  step('add one, new ID, remove (two taps)');

  // 5. More than 50 students is refused.
  await page.fill('#paste', Array.from({ length: 48 }, (_, i) => `Seal ${i + 1}, ${100000 + i}`).join('\n'));
  await page.click('#bPaste');
  await until('limit message', async () => /at most 50 students.*51/.test(await page.locator('#errors').innerText()));
  assert.equal((await roster()).students.length, 3);
  await page.fill('#paste', '');
  await page.fill('#cName', 'Period 1 Math');
  await page.click('#bRename');
  await until('renamed', async () => (await roster()).name === 'Period 1 Math');
  const stored = JSON.stringify(await rosters());
  for (const id of IDS) assert.ok(!stored.includes(id), `plain ID ${id} is stored`);
  step('51 students refused, rename, no plain ID in the roster doc');

  // A new name with a taken ID is a rename: shown first, saved only if agreed.
  const before = (await roster()).students;
  await page.fill('#paste', 'Walrus, 000124\nLynx, 200001\nLee, Annie');
  await page.click('#bPaste');
  await until('no ID', async () => /Line 3: No student ID on this line/.test(await page.locator('#errors').innerText()));
  await page.fill('#paste', 'Walrus, 000124\nLynx, 200001');
  await page.click('#bPaste');
  await page.waitForSelector('#renames[open]');
  assert.deepEqual(await page.locator('#renList li').allInnerTexts(), ['Koala → Walrus (same ID)']);
  await shot('maze-renames');
  await page.click('#renames button[value=""]');
  await until('cancelled', async () => /Nothing was saved/.test(await page.locator('#note').innerText()));
  assert.deepEqual((await roster()).students, before);
  assert.match(await page.inputValue('#paste'), /Walrus/);
  await page.click('#bPaste');
  await page.click('#bRenYes');
  await until('renamed student', async () => (await names()).includes('Walrus'));
  const after = (await roster()).students;
  assert.equal(after.find((s) => s.name === 'Walrus').key, before.find((s) => s.name === 'Koala').key);
  assert.equal(after.length, before.length + 1);
  await page.fill('#paste', 'Koala, 000124'); // and back
  await page.click('#bPaste');
  await page.click('#bRenYes');
  await until('renamed back', async () => (await names()).includes('Koala'));
  const lynx = after.find((s) => s.name === 'Lynx').key;
  await twoTap(`#roster tr[data-key="${lynx}"] .rm`);
  await until('back to three', async () => (await roster()).students.length === 3);
  step('rename by ID: listed, cancel saves nothing, confirm keeps the key');

  await page.fill('#paste', ['Lynx, 200001', 'Gecko, 200002', 'Heron, 200003', 'Bison, 200004', 'Moose, 200005', 'Newt, 200006'].join('\n'));
  await page.click('#bPaste');
  await until('nine students', async () => (await names()).length === 9);
  await shot('maze-classes');
  await page.click('#klass a[href="#classes"]');
  await page.waitForSelector('#classList a');
  assert.match(await page.locator('#classList').innerText(), /Period 1 Math[\s\S]*9 students/);
  await shot('maze-classlist');

  // 6. Seeded records show on Records; Copy gives a tab-separated table.
  const classId = (await roster()).id, students = (await roster()).students;
  const game = (topicId, over) => ({ topicId, date: '2027-01-05', right: 18, tried: 21, escaped: 2, stars: 5, level: 3, goal: 20, best: { 1: 3, 2: 2 }, ...over });
  const seed = (s, ...games) => setDoc(doc(t.db, 'records', s.key), { ...games.reduce(mergeGame, { key: s.key, name: s.name, topics: {}, history: [] }), classId });
  await seed(students[0], game('u1a', { right: 12 }), game('u1a', { date: '2027-01-12', level: 5, best: { 3: 3, 4: 3, 5: 3 } }), game('u3b', { right: 9, stars: 2, level: 2, best: { 1: 2 } }));
  await seed(students[1], game('u1a'));
  await seed(students[3], game('u2c', { right: 24, level: 4 }), game('u5a'));
  await seed({ key: 'gonekey00000', name: 'Walrus' }, game('u1a'));
  await page.click('#top a[href="#home"]');
  await page.click('#bRecords');
  await page.waitForSelector('#recTable tbody tr');
  assert.equal(await page.locator('#recTable tbody tr').count(), 10);
  const row = page.locator(`#recTable tr[data-key="${students[0].key}"]`);
  assert.match(await row.innerText(), /Panda[\s\S]*Lv 5[\s\S]*★ 14[\s\S]*90%[\s\S]*Badge/);
  assert.match(await page.locator('#recTable tr[data-key="gonekey00000"]').innerText(), /Walrus[\s\S]*not on the roster/);
  assert.match(await page.locator('#recTable thead').innerText(), /Unit 1[\s\S]*Grids & Parallelograms/);
  await shot('maze-records');
  await page.click('#bCopy');
  const tsv = await until('copied', async () => { const s = await page.evaluate(() => navigator.clipboard.readText()); return s.startsWith('Name\t') && s });
  const lines = tsv.split('\n').map((l) => l.split('\t'));
  assert.equal(lines.length, 11);
  assert.equal(lines[0][1], 'Unit 1 · Grids & Parallelograms: Level');
  assert.ok(lines.every((l) => l.length === lines[0].length));
  assert.deepEqual(lines.find((l) => l[0] === 'Panda').slice(1, 5), ['5', '14', 'Yes', '90']);
  step('records table and Copy text');

  // 7. History of one student, then delete those records (two taps).
  await row.locator('.who').click();
  await page.waitForSelector('#history[open]');
  assert.equal(await page.locator('#history tbody tr').count(), 3);
  assert.match(await page.locator('#history tbody tr').first().innerText(), /Jan 5|Jan 12/);
  await shot('maze-history');
  await page.dblclick('#bDelRec');
  await page.waitForTimeout(700);
  assert.equal((await getDoc(doc(t.db, 'records', students[0].key))).exists(), true, 'a double tap only arms');
  // Rules that refuse the delete: the message must show inside the dialog.
  const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
  const useRules = async (content) => {
    const r = await fetch('http://127.0.0.1:8080/emulator/v1/projects/demo-tug:securityRules', { method: 'PUT', body: JSON.stringify({ rules: { files: [{ content }] } }) });
    assert.ok(r.ok, `rules: ${r.status}`);
  };
  const locked = rules.replace(/(match \/records\/\{studentKey\} \{\s*)allow read, write:/, '$1allow read:');
  assert.notEqual(locked, rules);
  await useRules(locked);
  await twoTap('#bDelRec');
  await page.waitForSelector('#history[open] #histError:not([hidden])');
  assert.match(await page.locator('#histError').innerText(), /Could not delete: permission-denied/);
  await useRules(rules);
  await twoTap('#bDelRec');
  await until('record deleted', async () => !(await getDoc(doc(t.db, 'records', students[0].key))).exists());
  await until('row emptied', async () => !/Lv/.test(await row.innerText()));
  step('history list and delete records');

  // 8. Reload keeps the teacher signed in on the same screen; a wide projector too.
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.reload();
  await page.waitForSelector('#recTable tbody tr');
  await page.screenshot({ path: `${OUT}maze-records-1920.png` });
  await page.setViewportSize({ width: 1280, height: 800 });
  step('reload stays on records');

  // 9. Deleting a class deletes its roster and records.
  await page.goto(URL0 + '#classes/' + classId);
  await page.waitForSelector('#klass:not([hidden])');
  await page.dblclick('#bDelClass');
  await page.waitForSelector('#delClass[open]');
  assert.match(await page.locator('#delClass').innerText(), /3 students in this class have records[\s\S]*Copy the Records table first/);
  assert.equal(await page.locator('#bDelYes').isDisabled(), true);
  await page.fill('#delName', 'period 1 math');
  assert.equal(await page.locator('#bDelYes').isDisabled(), true, 'the name must be exact');
  await page.press('#delName', 'Enter');
  await page.click('#bDelCancel');
  assert.equal((await rosters()).length, 1);
  await page.click('#bDelClass');
  await page.fill('#delName', 'Period 1 Math');
  await shot('maze-delete-class');
  await page.click('#bDelYes');
  await page.waitForSelector('#classes:not([hidden])');
  assert.deepEqual(await rosters(), []);
  assert.equal((await getDocs(collection(t.db, 'records'))).size, 0);
  step('delete class: roster and records gone');

  await playGame(page, t, shot);

  assert.deepEqual(errors, [], errors.join('\n'));
  step('no page errors');

  // 10. A Google account that is not the teacher's is told so and signed out.
  const other = await (await browser.newContext()).newPage();
  await other.route('**/*github.io*/**', (r) => r.abort());
  await other.goto(URL0.replace('testSignIn=1', 'testSignIn=2'));
  await other.click('#bSignIn');
  await until('refused', async () => /not allowed/.test(await other.locator('#msg').innerText()));
  assert.equal(await other.locator('#signin').isVisible(), true);
  step('other account refused');
} catch (e) {
  failed = true;
  console.log('FAIL ' + (e.stack || e));
} finally {
  await browser?.close();
  server.kill();
}
process.exit(failed ? 1 : 0);

// ---------- a whole game: set up, joining (IDs checked), play, teacher reload, end, records ----------
async function playGame(page, t, shot) {
  const ANIMALS = ['Panda', 'Koala', 'Fox', 'Otter', 'Lynx', 'Gecko', 'Heron', 'Bison', 'Moose', 'Newt', 'Seal', 'Wren',
    'Yak', 'Ibis', 'Mole', 'Crab', 'Dove', 'Hare', 'Kiwi', 'Lark', 'Orca', 'Puma', 'Mink', 'Pika', 'Vole', 'Swan', 'Toad'];
  const salt = 'ab'.repeat(16);
  const students = await Promise.all(ANIMALS.map(async (name, i) => ({ key: `key${String(i).padStart(4, '0')}abcd`, name, hash: await hashId(salt, String(300100 + i)) })));
  const idOf = (name) => String(300100 + ANIMALS.indexOf(name));
  const S = Object.fromEntries(students.map((s) => [s.name, s]));
  await setDoc(doc(t.db, 'rosters', 'class2'), { name: 'Period 2', salt, students });
  // Koala reached Lv 3 of this topic in an earlier game: this game starts there.
  const before = mergeGame({ key: S.Koala.key, name: 'Koala', topics: {}, history: [] },
    { topicId: 'u1b', date: '2027-01-02', right: 15, tried: 20, escaped: 2, stars: 5, level: 3, goal: 20, best: { 1: 3, 2: 2 } });
  await setDoc(doc(t.db, 'records', S.Koala.key), { ...before, classId: 'class2' });

  // Set up.
  await page.goto(URL0 + '#home');
  await page.waitForSelector('#home:not([hidden])');
  assert.equal(await page.locator('#newTitle').innerText(), 'New game');
  await page.click('#bNew');
  await page.waitForSelector('#setup:not([hidden]) .topic');
  assert.equal(await page.locator('.unitcol').count(), 5);
  assert.deepEqual(await page.locator('.unitcol h3').allInnerTexts(), ['Unit 1', 'Unit 2', 'Unit 3', 'Unit 4', 'Unit 5']);
  await page.click('.topic[data-t="u1b"]');
  await page.click('#classPick button[data-c="class2"]');
  assert.equal(await page.locator('#tVal').innerText(), '40');
  for (let i = 0; i < 5; i++) await page.click('#tUp');
  assert.equal(await page.locator('#tVal').innerText(), '45');
  assert.equal(await page.locator('#tUp').isDisabled(), true);
  await page.click('#tDown');
  for (let i = 0; i < 10; i++) await page.click('#gDown');
  assert.equal(await page.locator('#gVal').innerText(), '10');
  await shot('maze-setup');
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.screenshot({ path: `${OUT}maze-setup-1920.png` });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.click('#bCreate');
  await page.waitForSelector('#lobby:not([hidden])');
  const code = (await page.locator('#code').innerText()).trim();
  const gref = doc(t.db, 'mazes', code);
  const G = async () => (await getDoc(gref)).data();
  const g0 = await G();
  assert.equal(g0.status, 'lobby');
  assert.equal(g0.topicId, 'u1b');
  assert.equal(g0.goal, 10);
  assert.equal(g0.minutes, 44);
  assert.equal(g0.salt, salt);
  assert.deepEqual(g0.names.map((n) => Object.keys(n).sort().join()), students.map(() => 'key,name'), 'no hashes in the game doc');
  assert.match(await page.locator('#link').innerText(), /^127\.0\.0\.1:8772\n\/maze\/join\.html$/);
  assert.equal(await page.locator('#qr svg').count(), 1);
  step('set up: topic by unit, class, time 35-45, goal; game created with names only');

  // Students, driven straight through Firestore (join.html is not built yet).
  const { expireAt } = g0;
  const P = async (u) => (await getDoc(doc(t.db, 'mazes', code, 'players', u.uid))).data();
  const join = async (name) => {
    const u = await user(false);
    u.key = S[name].key;
    await setDoc(doc(u.db, 'mazes', code, 'players', u.uid), { key: u.key, at: serverTimestamp(), expireAt });
    return u;
  };
  const prove = async (u, id) => {
    const chk = (await P(u))?.chk ?? 0;
    await setDoc(doc(u.db, 'mazes', code, 'auth', u.uid), { key: u.key, hash: await hashId(salt, id), at: serverTimestamp(), expireAt });
    return until('ID checked', async () => { const p = await P(u); return p && (p.chk ?? 0) > chk && p });
  };
  const authLeft = async () => (await getDocs(collection(t.db, 'mazes', code, 'auth'))).size;

  const panda = await join('Panda');
  let p = await prove(panda, '999999');
  assert.equal(p.err, 'wrongId');
  assert.equal(p.ok, undefined);
  p = await prove(panda, idOf('Panda'));
  assert.equal(p.ok, true);
  assert.equal(p.err, null);
  assert.equal(p.nick, 'Panda');
  assert.equal(p.state.level, 1);
  assert.deepEqual(Object.keys(p.q).sort(), ['pic', 'qn', 'text']);
  assert.equal(p.q.qn, 0);
  assert.equal(p.view.cell, p.state.cell);
  const koala = await join('Koala');
  p = await prove(koala, idOf('Koala'));
  assert.equal(p.ok, true);
  assert.equal(p.state.level, 3, 'Koala goes on at Lv 3');
  assert.equal(await authLeft(), 0);
  step('join: wrong ID refused, right ID admitted with first question, saved level resumes');

  // Panda on a second device: refused until the teacher moves them.
  const panda2 = await join('Panda');
  p = await prove(panda2, idOf('Panda'));
  assert.equal(p.err, 'taken');
  await page.waitForSelector('#alertsL .alert >> text=Move here');
  // Fox types a wrong ID five times: locked, even with the right one, until Approve.
  const fox = await join('Fox');
  for (let i = 1; i <= 5; i++) assert.equal((await prove(fox, '000000')).err, i < 5 ? 'wrongId' : 'locked');
  assert.equal((await prove(fox, idOf('Fox'))).err, 'locked');
  assert.equal((await G()).tries[S.Fox.key], 5);
  await page.waitForSelector('#alertsL .alert >> text=Approve');
  // More of the class joins, so the screens look like a real lesson.
  const crowd = [];
  for (const name of ANIMALS.slice(3, 24)) {
    const u = await join(name);
    crowd.push(u);
    await prove(u, idOf(name));
  }
  await until('lobby list', async () => /23 of 27/.test(await page.locator('#joinCount').innerText()));
  await shot('maze-lobby');
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.screenshot({ path: `${OUT}maze-lobby-1920.png` });
  await page.setViewportSize({ width: 1280, height: 800 });
  const pandaState = (await P(panda)).state;
  await page.click('#alertsL .alert:has-text("Panda") button');
  p = await until('moved', async () => { const x = await P(panda2); return x?.ok && x });
  assert.deepEqual(p.state, pandaState);
  assert.equal(await P(panda), undefined, 'the old device is let go');
  await page.click('#alertsL .alert:has-text("Fox") button');
  p = await until('approved', async () => { const x = await P(fox); return x?.ok && x });
  assert.equal(p.err, null);
  assert.equal((await G()).tries[S.Fox.key], 0);
  await until('alerts gone', async () => page.locator('#alertsL').isHidden());
  assert.match(await page.locator('#joinCount').innerText(), /24 of 27/);
  step('second device: Move here; five wrong IDs: locked, then Approve');

  // A classmate types wrong IDs for Koala, who is already playing: only Dismiss; Koala keeps their game.
  const koalaBefore = await P(koala);
  const prank = await join('Koala');
  for (let i = 1; i <= 5; i++) assert.equal((await prove(prank, '000000')).err, i < 5 ? 'wrongId' : 'locked');
  const kAlert = page.locator('#alertsL .alert:has-text("Koala")');
  await kAlert.waitFor();
  assert.deepEqual(await kAlert.locator('button').allInnerTexts(), ['Dismiss'], 'no Approve or Move here');
  assert.match(await kAlert.innerText(), /already playing/);
  await kAlert.locator('button').click();
  await until('dismissed', async () => page.locator('#alertsL').isHidden());
  assert.equal((await G()).waiting[S.Koala.key], null);
  assert.equal((await P(prank)).ok, undefined, 'the guessing device is not let in');
  assert.deepEqual(await P(koala), koalaBefore, 'Koala keeps their game on their own device');
  assert.equal(koalaBefore.hadBadge, false, 'no badge in the record yet');
  step('five wrong IDs for a name already playing: only Dismiss, the real student keeps their game');

  // Start, then answer.
  await page.click('#bStart');
  await page.waitForSelector('#board:not([hidden])');
  assert.equal((await G()).status, 'playing');
  assert.equal(await page.locator('#clock').isVisible(), true);
  assert.match(await page.locator('#timer').innerText(), /^4[34]:\d\d$/);
  const answer = (u) => page.evaluate((uid) => window.__mazeTest.answer(uid), u.uid);
  const send = async (u, right = true, over = {}) => {
    const x = await P(u);
    const text = right ? await answer(u) : 'nope';
    await addDoc(collection(u.db, 'mazes', code, 'subs'), { uid: u.uid, key: u.key, qn: x.q.qn, dir: x.view.open[0], text, at: serverTimestamp(), expireAt, ...over });
    return x;
  };
  const play = async (u, right = true) => {
    const x = await send(u, right);
    return until('answer applied', async () => { const y = await P(u); return y.ev === x.ev + 1 && y });
  };
  p = await play(panda2);
  assert.equal(p.right, true);
  assert.equal(p.state.stats.right, 1);
  assert.equal(p.events.at(-1).t === 'walk' || p.events.some((e) => ['back', 'newMaze'].includes(e.t)), true);
  p = await play(panda2, false);
  assert.equal(p.right, false);
  assert.equal(p.events[0].t, 'random');
  assert.equal(p.state.stats.tried, 2);
  for (let i = 0; i < 3; i++) await play(koala);
  await Promise.all(crowd.map(async (u, i) => { for (let k = 0; k < (i % 4) + 1; k++) await play(u, k % 3 !== 2) }));
  await play(fox);
  assert.equal((await getDocs(collection(t.db, 'mazes', code, 'subs'))).size, 0, 'processed answers are deleted');
  step('answers: right goes the tapped way, wrong goes a random way; subs deleted');

  // The whole class taps Go at the same moment: all applied well within the student's wait (15 s).
  const everyone = [panda2, koala, fox, ...crowd];
  assert.equal(everyone.length, 24);
  const ready = [];
  for (const u of everyone) { const x = await P(u); if (x.q) ready.push({ u, x, text: await answer(u) }) }
  assert.ok(ready.length >= 20, `${ready.length} students have a question`);
  const cost0 = await page.evaluate(() => window.__mazeTest.cost());
  const t0 = Date.now();
  await Promise.all(ready.map(({ u, x, text }) => addDoc(collection(u.db, 'mazes', code, 'subs'),
    { uid: u.uid, key: u.key, qn: x.q.qn, dir: x.view.open[0], text, at: serverTimestamp(), expireAt })));
  await until('burst applied', async () => (await Promise.all(ready.map(async ({ u, x }) => (await P(u)).ev === x.ev + 1))).every(Boolean));
  const burstMs = Date.now() - t0;
  assert.ok(burstMs < 15000, `burst took ${burstMs} ms`);
  await until('burst subs deleted', async () => (await getDocs(collection(t.db, 'mazes', code, 'subs'))).size === 0);
  const cost1 = await until('counted', async () => { const c = await page.evaluate(() => window.__mazeTest.cost()); return c.deletes - cost0.deletes === ready.length && c });
  assert.equal(cost1.writes - cost0.writes, 2 * ready.length, 'each answer: the student\'s sub and the host\'s player update');
  assert.equal(cost1.deletes - cost0.deletes, ready.length, 'each answer: one delete');
  step(`burst: ${ready.length} answers sent at once, all applied in ${burstMs} ms; 2 writes + 1 delete per answer`);

  // A stale qn does nothing.
  const k0 = await P(koala);
  await addDoc(collection(koala.db, 'mazes', code, 'subs'), { uid: koala.uid, key: koala.key, qn: k0.q.qn - 1, dir: k0.view.open[0], text: '1', at: serverTimestamp(), expireAt });
  await until('stale sub removed', async () => (await getDocs(collection(t.db, 'mazes', code, 'subs'))).size === 0);
  assert.equal((await P(koala)).ev, k0.ev);

  // The teacher page goes away; Panda taps Go twice meanwhile. After the reload it counts once.
  const before2 = await P(panda2);
  const right2 = await answer(panda2);
  await page.goto('about:blank');
  for (let i = 0; i < 2; i++) {
    await addDoc(collection(panda2.db, 'mazes', code, 'subs'), { uid: panda2.uid, key: panda2.key, qn: before2.q.qn, dir: before2.view.open[0], text: right2, at: serverTimestamp(), expireAt });
  }
  assert.equal((await P(panda2)).ev, before2.ev);
  await page.goto(URL0);
  await page.waitForSelector('#board:not([hidden])');
  await until('applied after reload', async () => (await P(panda2)).ev === before2.ev + 1);
  await until('both subs gone', async () => (await getDocs(collection(t.db, 'mazes', code, 'subs'))).size === 0);
  p = await P(panda2);
  assert.equal(p.ev, before2.ev + 1, 'applied once');
  assert.equal(p.state.stats.tried, before2.state.stats.tried + 1);
  step('teacher page reload: game resumes, a double submission counts once');

  // Board.
  await until('tiles', async () => (await page.locator('#tiles .tile').count()) === 24);
  const tiles = await page.locator('#tiles .tile .nm').allInnerTexts();
  assert.deepEqual(tiles, [...tiles].sort((a, b) => a.localeCompare(b)), 'tiles in name order, no ranking');
  assert.match(await page.locator('#tiles .tile:has-text("Koala")').innerText(), /Lv 3/);
  assert.match(await page.locator('#totals').innerText(), /24\s*Playing/);
  await shot('maze-board');
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.screenshot({ path: `${OUT}maze-board-1920.png` });
  await page.setViewportSize({ width: 1280, height: 800 });
  step('board: tiles by name with level and stars, no hearts');

  // End game (two taps): records saved once, everything deleted.
  assert.equal(await authLeft(), 0);
  const finalP = {};
  for (const u of [panda2, koala, fox, ...crowd]) finalP[u.key] = await P(u);
  await page.dblclick('#bEnd');
  await page.waitForTimeout(700);
  assert.equal((await G()).status, 'playing', 'a double tap only arms');
  await page.click('#bEnd');
  await page.waitForSelector('#end:not([hidden])');
  await until('game deleted', async () => !(await getDoc(gref)).exists());
  // Nothing under the game can be read by the rules once the game doc is gone: ask the emulator directly.
  for (const name of ['players', 'auth', 'subs']) {
    const res = await fetch(`http://127.0.0.1:8080/v1/projects/demo-tug/databases/(default)/documents/mazes/${code}/${name}`, { headers: { Authorization: 'Bearer owner' } });
    assert.deepEqual(await res.json(), {}, `${name} deleted`);
  }
  const rec = async (key) => (await getDoc(doc(t.db, 'records', key))).data();
  for (const [key, fp] of Object.entries(finalP)) {
    const r = await rec(key);
    const st = fp.state.stats;
    assert.equal(r.classId, 'class2');
    assert.equal(r.name, students.find((s) => s.key === key).name);
    const h = r.history.at(-1);
    assert.deepEqual([h.topicId, h.right, h.tried, h.escaped, h.stars, h.level, h.grade],
      ['u1b', st.right, st.tried, st.escaped, st.stars, fp.state.level, Math.min(100, Math.round(100 * st.right / 10))]);
    assert.equal(r.history.length, key === S.Koala.key ? 2 : 1, 'saved once');
    assert.equal(r.topics.u1b.games, key === S.Koala.key ? 2 : 1);
  }
  assert.equal((await rec(S.Koala.key)).topics.u1b.level, 3);
  assert.equal(await rec(S.Toad.key), undefined, 'students who did not join get no record');
  const rows = await page.locator('#endTable tbody tr').count();
  assert.equal(rows, 24);
  const costText = await page.locator('#costNote').innerText();
  assert.match(costText, /^Firebase use by this game: about [\d,]+ writes and [\d,]+ deletes \(the free plan allows 20,000 of each a day\)\.$/);
  const names = await page.locator('#endTable tbody th').allInnerTexts();
  assert.deepEqual(names, [...names].sort((a, b) => a.localeCompare(b)));
  const pr = finalP[S.Panda.key].state.stats;
  assert.deepEqual((await page.locator('#endTable tbody tr:has-text("Panda") td').allInnerTexts()),
    [pr.right, pr.tried, pr.escaped, pr.stars, `Lv ${finalP[S.Panda.key].state.level}`, `${Math.min(100, Math.round(100 * pr.right / 10))}%`].map(String));
  await shot('maze-end');
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.screenshot({ path: `${OUT}maze-end-1920.png` });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.click('#bEndCopy');
  const tsv = await until('copied', async () => { const s = await page.evaluate(() => navigator.clipboard.readText()); return s.startsWith('Name\tRight') && s });
  assert.equal(tsv.split('\n').length, 25);
  await page.click('#bDone');
  await page.waitForSelector('#home:not([hidden])');
  assert.equal(await page.locator('#newTitle').innerText(), 'New game');
  const left = await getDocs(query(collection(t.db, 'mazes'), where('host', '==', '9Uk1l8bPqTWGGXX8so8V4B1b50m1')));
  assert.equal(left.size, 0);
  step(`end: records saved once with right totals, table + Copy, game data deleted; ${costText.replace(/^Firebase use by this game: /, '').replace(/ \(.*$/, '')} counted since the reload`);

  // Time up while the teacher page is away: an answer sent after the time is not counted; records saved once.
  await page.click('#bNew');
  await page.waitForSelector('#setup:not([hidden]) .topic[aria-pressed="true"]');
  await page.click('#bCreate');
  await page.waitForSelector('#lobby:not([hidden])');
  const code2 = (await page.locator('#code').innerText()).trim();
  const g2ref = doc(t.db, 'mazes', code2);
  const exp2 = (await getDoc(g2ref)).data().expireAt;
  const u2 = await user(false);
  u2.key = S.Toad.key;
  const P2 = async () => (await getDoc(doc(t.db, 'mazes', code2, 'players', u2.uid))).data();
  // Toad gets a new ID under Classes while the game is open: the new one works at once.
  const toadId = 'NEW777';
  await setDoc(doc(t.db, 'rosters', 'class2'), { name: 'Period 2', salt, students: await Promise.all(students.map(async (s) => s.name === 'Toad' ? { ...s, hash: await hashId(salt, toadId) } : s)) });
  await setDoc(doc(u2.db, 'mazes', code2, 'players', u2.uid), { key: u2.key, at: serverTimestamp(), expireAt: exp2 });
  await setDoc(doc(u2.db, 'mazes', code2, 'auth', u2.uid), { key: u2.key, hash: await hashId(salt, 'new777'), at: serverTimestamp(), expireAt: exp2 });
  await until('Toad in', async () => (await P2())?.ok);
  // The same device sends its ID again (a reloaded page): it is answered (chk goes up), nothing else changes.
  const chk0 = (await P2()).chk;
  await setDoc(doc(u2.db, 'mazes', code2, 'auth', u2.uid), { key: u2.key, hash: await hashId(salt, toadId), at: serverTimestamp(), expireAt: exp2 });
  await until('re-check answered', async () => (await P2()).chk === chk0 + 1);
  assert.equal((await P2()).ev, 0);
  await page.click('#bStart');
  await page.waitForSelector('#board:not([hidden])');
  const x2 = await P2();
  const right3 = await page.evaluate((uid) => window.__mazeTest.answer(uid), u2.uid);
  await addDoc(collection(u2.db, 'mazes', code2, 'subs'), { uid: u2.uid, key: u2.key, qn: x2.q.qn, dir: x2.view.open[0], text: right3, at: serverTimestamp(), expireAt: exp2 });
  await until('counted', async () => (await P2()).ev === 1);
  const counted = (await P2()).state.stats;
  await page.goto('about:blank');
  await setDoc(g2ref, { endsAt: Timestamp.fromMillis(Date.now() - 1000) }, { merge: true });
  const x3 = await P2();
  await addDoc(collection(u2.db, 'mazes', code2, 'subs'), { uid: u2.uid, key: u2.key, qn: x3.q.qn, dir: x3.view.open[0], text: 'late', at: serverTimestamp(), expireAt: exp2 });
  // As if the teacher page had written 'finished' and then closed before saving and cleaning up.
  await setDoc(g2ref, { status: 'finished' }, { merge: true });
  await page.goto(URL0);
  await page.waitForSelector('#end:not([hidden])');
  assert.equal(await page.locator('#endTitle').innerText(), 'Time’s up!');
  await until('game 2 deleted', async () => !(await getDoc(g2ref)).exists());
  const toad = await rec(S.Toad.key);
  assert.equal(toad.history.length, 1, 'saved once');
  assert.equal(toad.history[0].tried, counted.tried, 'the late answer is not counted');
  assert.equal(toad.history[0].tried, 1);
  assert.match(await page.locator('#endTable tbody').innerText(), /Toad\s+1\s+1/);
  await page.click('#bDone');
  await page.waitForSelector('#home:not([hidden])');
  step('time up while away, ending left half done: resumed on load, late answer ignored, records saved once');

  // A day-old game is cleaned up at sign-in (its unsaved records first).
  const oldCode = 'ZZZZ';
  await setDoc(doc(t.db, 'mazes', oldCode), { host: '9Uk1l8bPqTWGGXX8so8V4B1b50m1', status: 'lobby', topicId: 'u1a', classId: 'class2', className: 'Period 2', salt, names: [], goal: 20, minutes: 40, seed: 1, endsAt: null, tries: {}, waiting: {}, saved: false, expireAt: Timestamp.fromMillis(Date.now() - 1000) });
  await page.reload();
  await until('old game deleted', async () => !(await getDoc(doc(t.db, 'mazes', oldCode))).exists());
  step('day-old game deleted at sign-in');
}
