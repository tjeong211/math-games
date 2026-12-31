# Mr. Jeong's Math Playground

Classroom review games for Mr. Jeong's 6th grade math: https://tjeong211.github.io/math-games/

The home page (`index.html`) lists the games:

| Game | Folder | Address |
| --- | --- | --- |
| Jeopardy | `jeopardy/` | https://tjeong211.github.io/math-games/jeopardy/ |
| Tug of War | `tug/` | https://tjeong211.github.io/math-games/tug/ |
| Math Maze | `maze/` | https://tjeong211.github.io/math-games/maze/ |
| Escape Room | (coming soon) | |

Teacher use only: the questions and answers are in this repository.

## Jeopardy

Pick a unit and a level (Beginner, Intermediate or Expert) on the start screen, then play on the projector.

- `jeopardy/index.html` — the game screen (start menu, board, team scores, timer, Final Jeopardy).
- `data/games.js` — all the questions. Add a unit here; the screen does not need to change.

## Math Tug of War

Two teams, one rope; every student answers on their own iPad.

1. Open `tug/` on the teacher computer and sign in with Google.
2. Pick the unit, level, win margin and time, then **Create game**.
3. Students scan the QR code and type a nickname or their full name (up to 12 characters). Press **Start** when both teams have players.
4. Press **Finish** at the end to delete the game's data. In the lobby, **Cancel game** does the same.

Anonymous student sign-ins pile up in Firebase Authentication, and `tug/test.html` leaves `pings/` entries that are never deleted. Neither holds personal data.

### First-time Firebase setup (once)

Claude will walk you through this.

1. At console.firebase.google.com, sign in with your personal Google account and create a project (free Spark plan).
2. Turn on **Cloud Firestore**.
3. In **Authentication**, turn on **Anonymous** and **Google** sign-in.
4. Add `tjeong211.github.io` as an authorized domain.
5. Paste the web config into `tug/js/firebase-config.js`.
6. Done: only your account can create games. Your user ID (uid, not email) is in `isTeacher` in `firestore.rules`. To change teacher, replace that uid (find it under Authentication > Users) and publish the rules again in the console.
7. Publish `firestore.rules`.
8. Optional, paid (Blaze) plan only: automatic cleanup (TTL) on the field `expireAt` for the collection groups `games`, `players` and `subs`. Without it, the teacher screen deletes your day-old games when you sign in.
9. On a school iPad on school Wi-Fi, open `tug/test.html` to check the connection.

## Math Maze

Each student escapes their own mazes by answering a question at each turn.

1. **Publish the rules** (once, and again whenever `firestore.rules` changes): paste the whole file into the Firebase console (Firestore > Rules) and press **Publish**. Without this the maze pages are refused.
2. **Add a class:** open `maze/`, sign in with Google, choose **Classes**, add a class and paste one `Name, ID` line per student (at most 50). The IDs are scrambled before saving and cannot be shown again.
3. **Start a game:** choose **New game**, then a topic, class, time and goal. Press **Create game**, then **Start**.
4. **Students** scan the QR code, pick their name and type their student ID. If someone is stuck (wrong ID too many times, or a second iPad), you can let them in from your screen.
5. **End:** the game ends when time is up, or press **End game**. **Copy table** copies the results.
6. **Records** shows each student's level, stars, badges and best grade across games. It is kept until you delete it; only your account can see it.

Tests: `npm install`, then `npm test` (unit, Firestore rules and browser tests; needs Java for the Firebase emulators, Playwright and Python 3).

After changing the shared look files (`js/`, `css/`), run `node tests/jeopardy-same.mjs before` on `main`, then `node tests/jeopardy-same.mjs` on your branch.
