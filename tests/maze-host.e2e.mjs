// Math Maze teacher screen (maze/index.html) against the emulators. Run with: npm run test:e2e. Port 8772 must be free.
// Names and IDs here are made up.
import assert from 'node:assert/strict';
import { doc, getDoc, getDocs, collection, setDoc } from 'firebase/firestore';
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
  const twoTap = async (sel) => { await page.click(sel); await page.click(sel) };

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
  assert.match(await page.locator('#setup').innerText(), /Coming next/);
  await page.click('#top a[href="#home"]');
  step('sign in, home, New game says coming next');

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
  await page.click(`#roster tr[data-key="${otter}"] .rm`);
  assert.equal((await roster()).students.length, 4, 'one tap only arms');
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
  await page.click('#bDelRec');
  assert.equal((await getDoc(doc(t.db, 'records', students[0].key))).exists(), true);
  await page.click('#bDelRec');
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
  await twoTap('#bDelClass');
  await page.waitForSelector('#classes:not([hidden])');
  assert.deepEqual(await rosters(), []);
  assert.equal((await getDocs(collection(t.db, 'records'))).size, 0);
  step('delete class: roster and records gone');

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
