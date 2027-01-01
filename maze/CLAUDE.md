# Math Maze (`maze/`)
- The teacher opens `maze/index.html`; students join on `maze/join.html`.
- Files in `maze/js/`: `host*.js`, `classes.js`, `records-view.js` (teacher), `engine.js` (maze rules), `referee.js` (checks submissions), `topics.js`, `records.js`, `join.js` (student), `draw.js` (shared).
- `maze/join.html` must never load `engine.js`, `topics.js`, `records.js`, `referee.js`, `tug/js/gen/`, `tug/js/answers.js`, `tug/js/game.js` or `data/games.js`.
- Student IDs are stored only as salted SHA-256 hashes: in `rosters/` and, during a game, in the join request.
- Unlike Tug of War, class rosters (`rosters/`) and records (`records/`) are kept until the teacher deletes them (his choice, 2026-12-31), and only he can read them. Game, player, auth and sub docs are deleted when the game is finished or a day old.
- Free plan budget: about 2 writes and 1 delete per answer, so about 3 games a day. Do not add writes per answer without checking README "How many games a day?".
- At most 50 students per class (`MAX_CLASS` in `records.js` and `firestore.rules`).
