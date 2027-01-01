# Tug of War (`tug/`)
- The teacher opens `tug/index.html`; students join on `tug/join.html`.
- `tug/join.html` must never load `data/games.js`, `tug/js/gen/`, `tug/js/answers.js` or `tug/js/game.js`.
- Question makers are in `tug/js/gen/`; every type must pass `tests/gen-harness.mjs`.
- Students type a nickname or full name, up to 12 characters. Names are deleted when the game is finished or a day old. The free plan has no automatic cleanup, so the teacher screen does it at sign-in.
