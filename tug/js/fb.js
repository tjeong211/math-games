/* Firebase set-up and sign-in. Teacher and student pages import everything Firebase from here. */
import { initializeApp, getAuth, connectAuthEmulator, signInAnonymously, signInWithPopup, GoogleAuthProvider, getFirestore, connectFirestoreEmulator } from '../vendor/firebase.js';
import { firebaseConfig } from './firebase-config.js';
export * from '../vendor/firebase.js';

// The local emulators need no real project.
const DEMO = { projectId: 'demo-tug', apiKey: 'demo-key', authDomain: 'demo-tug.firebaseapp.com' };
let fb;

export function initFirebase({ emulator = location.hostname === 'localhost' || new URLSearchParams(location.search).get('emu') === '1' } = {}) {
  if (fb) return fb;
  const config = emulator ? DEMO : firebaseConfig;
  if (!config) throw new Error('NO_CONFIG');
  const app = initializeApp(config), auth = getAuth(app), db = getFirestore(app);
  if (emulator) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(db, '127.0.0.1', 8080);
  }
  return fb = { db, auth };
}

// Keeps whoever is already signed in: the sign-in is shared by all tabs, so a new
// anonymous one would sign the teacher out of the host screen in the same browser.
export async function signInStudent() {
  const { auth } = initFirebase();
  await auth.authStateReady();
  return (auth.currentUser || (await signInAnonymously(auth)).user).uid;
}

// Call from a button tap (the popup needs it), after auth.authStateReady() on page load.
export async function signInTeacher() {
  const { auth } = initFirebase(), u = auth.currentUser;
  if (u?.providerData.some(p => p.providerId === 'google.com')) return u.uid;
  return (await signInWithPopup(auth, new GoogleAuthProvider())).user.uid;
}
