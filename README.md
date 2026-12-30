# Math 6 Jeopardy

Classroom review games for Mr. Jeong's 6th grade math. Pick a unit and a level (Beginner, Intermediate or Expert) on the start screen, then play on the projector.

- `index.html` — the game screen (start menu, board, team scores, timer, Final Jeopardy).
- `data/games.js` — all the questions. Add a unit here; the screen does not need to change.

Teacher use only: the questions and answers are in this repository.

## Math Tug of War

Two teams, one rope; every student answers on their own iPad.

1. Open `tug/` on the teacher computer and sign in with Google.
2. Pick the unit, level, win margin and time, then **Create game**.
3. Students scan the QR code and type a nickname or seat number. Press **Start** when both teams have players.
4. Press **Finish** at the end to delete the game's data.

Tests: `npm install`, then `npm test` (unit, Firestore rules and browser tests; needs Java for the Firebase emulators, Playwright and Python 3).
