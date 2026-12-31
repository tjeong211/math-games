// Math Maze teacher screen (maze/index.html): start up, sign in, and the screens behind each #address.
import { initFirebase, signInTeacher, signInWithCredential, signOut, GoogleAuthProvider, collection, getDocs } from '../../tug/js/fb.js';
import { $, msg, report } from './ui.js';
import { initClasses } from './classes.js';
import { initRecords } from './records-view.js';
import { initGame } from './host-game.js';

const params = new URLSearchParams(location.search);
const EMU = location.hostname === 'localhost' || params.get('emu') === '1';
const SCREENS = ['signin', 'home', 'setup', 'lobby', 'board', 'end', 'classes', 'klass', 'records'];
let db, auth, ready = false, routes, game;

export function show(id, title = '') {
  for (const s of SCREENS) $(s).hidden = s !== id;
  const big = id === 'signin' || id === 'home';
  $('hero').hidden = !big;
  $('top').hidden = big;
  $('topTitle').textContent = title;
  $('topSub').textContent = 'Math Maze';
  $('clock').hidden = id !== 'board';
  document.body.dataset.screen = id;
}

// '#classes/abc' -> routes.classes('abc'). Nothing but the sign-in screen until the teacher is known.
function route() {
  if (!ready) return;
  msg('');
  document.querySelectorAll('dialog[open]').forEach((d) => d.close());
  const [name, arg] = location.hash.slice(1).split('/');
  Promise.resolve((routes[name] ?? routes.home)(arg)).catch(report);
}

async function signedIn() {
  try {
    await getDocs(collection(db, 'rosters'));
  } catch (e) {
    if (e.code !== 'permission-denied') throw e;
    await signOut(auth);
    show('signin');
    return msg('This Google account is not allowed to use the teacher screen. Sign in with the teacher account.');
  }
  ready = true;
  if (await game.resume().catch((e) => { report(e); return false })) location.hash = 'game';
  route();
}

async function boot() {
  try {
    ({ db, auth } = initFirebase({ emulator: EMU }));
  } catch (e) {
    show('signin');
    $('bSignIn').hidden = true;
    return msg(e.message === 'NO_CONFIG' ? 'Not set up yet: the Firebase settings are missing (tug/js/firebase-config.js).' : `Could not start: ${e.message}`);
  }
  game = initGame({ db, auth, show, emu: EMU });
  routes = {
    home: () => { game.homeCard(); show('home') },
    setup: game.setup,
    game: game.game,
    classes: initClasses({ db, show }),
    records: initRecords({ db, show }),
  };
  window.addEventListener('hashchange', route);
  await auth.authStateReady();
  if (auth.currentUser?.providerData.some((p) => p.providerId === 'google.com')) return signedIn();
  show('signin');
}

$('bSignIn').onclick = async () => {
  msg('');
  try {
    // Test-only sign-in with a fake Google account. It needs EMU and testSignIn, and EMU points the page at
    // the local emulator, which alone accepts this fake credential, so it can't be used on the real site.
    const test = EMU && params.get('testSignIn');
    if (test) {
      await signInWithCredential(auth, GoogleAuthProvider.credential(`{"sub":"teacher${Number(test)}","email":"t${Number(test) > 1 ? Number(test) : ''}@example.com","email_verified":true}`));
    } else await signInTeacher();
    await signedIn();
  } catch (e) { report(e) }
};

boot().catch(report);
