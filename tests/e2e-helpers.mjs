// Shared by the Tug of War browser tests (they run under the emulators).
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { initializeApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, signInAnonymously, signInWithCredential, GoogleAuthProvider } from 'firebase/auth';
import { getFirestore, connectFirestoreEmulator } from 'firebase/firestore';

export const { chromium } = createRequire(import.meta.url)('playwright');
export const root = fileURLToPath(new URL('..', import.meta.url));
export const OUT = root + 'tests/out/';
mkdirSync(OUT, { recursive: true });

export const until = async (what, fn, ms = 15000) => {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > end) throw new Error(`timed out: ${what}`);
    await new Promise((r) => setTimeout(r, 150));
  }
};
export const step = (s) => console.log('ok  ' + s);

// The rules let only this uid host. Create it in the Auth emulator, tied to the fake Google account "teacher1".
const TEACHER_UID = '9Uk1l8bPqTWGGXX8so8V4B1b50m1';
async function createTeacher() {
  const r = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/projects/demo-tug/accounts:batchCreate', {
    method: 'POST',
    headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
    body: JSON.stringify({ users: [{ localId: TEACHER_UID, email: 't@example.com', emailVerified: true,
      providerUserInfo: [{ providerId: 'google.com', rawId: 'teacher1', email: 't@example.com' }] }] }),
  });
  if (!r.ok) throw new Error(`teacher account: ${r.status} ${await r.text()}`);
  const { uid } = await user(true);
  if (uid !== TEACHER_UID) throw new Error(`teacher signed in as ${uid}`);
}

// The shared setup: the teacher account, then a static server for the repo; resolves once it answers.
export async function serve(port) {
  await createTeacher();
  const server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: root, stdio: 'ignore' });
  for (let i = 0; ; i++) {
    try { await fetch(`http://127.0.0.1:${port}/tug/join.html`); return server } catch (e) {
      if (i > 50) { server.kill(); throw e }
      await new Promise((r) => setTimeout(r, 100));
    }
  }
}

// Page errors and console errors go into `errors`. The Class Hub requests are aborted on purpose.
export function watch(page, who, errors) {
  page.on('pageerror', (e) => errors.push(`${who}: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !m.location().url.includes('github.io')) errors.push(`${who} console: ${m.text()} ${m.location().url}`) });
}

// A separate Firebase app per fake user (each has its own sign-in). teacher = the host page's account.
let apps = 0;
export async function user(teacher) {
  const app = initializeApp({ projectId: 'demo-tug', apiKey: 'demo-key' }, `u${apps++}`);
  const auth = getAuth(app), db = getFirestore(app);
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  const cred = teacher
    ? await signInWithCredential(auth, GoogleAuthProvider.credential('{"sub":"teacher1","email":"t@example.com","email_verified":true}'))
    : await signInAnonymously(auth);
  return { db, uid: cred.user.uid };
}
