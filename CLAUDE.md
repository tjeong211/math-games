# Rules for this repo

- Teacher-only review games. Answers are in the files, so never link this site from the student Class Hub.
- The home page `index.html` lists the games. Jeopardy is in `jeopardy/`, Tug of War in `tug/`, Math Maze in `maze/`. To add a game: a new folder plus a card on the home page, with a "← Games" link on its teacher screen. Never put that link on a student page, and still never link any of it from the Class Hub.
- Each unit has three levels: Beginner (id `uNb`), Intermediate (id `uN`) and Expert (id `uNh`). A level with no game yet shows "Coming soon". Categories = the unit's lessons (from the unit One Pager); fill a missing category with "Word Problems".
- 6 categories x 7 questions (100-700) + a Final. Question = [question, answer, how-to steps]. Beginner uses small numbers and one step; Intermediate uses the One Pager strategy in 1-2 steps; Expert adds multi-step, work-backward and "explain why" questions.
- Pictures: `data/pictures.js` (`PICS[game id]["category.question"]`, counted from 0, or `"F"`) holds shapes, 3D solids, nets, area models, emoji counts, tape diagrams, ratio tables, double number lines, hundred grids, fraction bars and comparison bars; the page draws them. A picture must not give the answer away; check shape areas with code.
- Check every answer with code before committing. No student names or grades.
- To add a unit: add a `UNITS` card and `GAMES` entries (one per level) in `data/games.js`, each with a new unique `key`.
- Look = the Class Hub's. The home page and the game pages load the Class Hub's live `themes/themes.js` and stickers from https://tjeong211.github.io/class-hub/, so theme changes there show here automatically. `themes/`, `doodles/` and `fonts/` here are backup copies used only when the Class Hub site can't be reached; refresh them from tjeong211/class-hub `site/` now and then. Fredoka headings, Lexend body, cream paper, monthly pastel colours.

## Tug of War (`tug/`)

- Teacher-run: the teacher opens `tug/index.html`; students join on `tug/join.html`. Never link `tug/` from the Class Hub.
- `tug/join.html` must never load `data/games.js`, `tug/js/gen/`, `tug/js/answers.js` or `tug/js/game.js` (answers stay on the teacher screen).
- Question makers are in `tug/js/gen/`. Every question type must pass the harness (`tests/gen-harness.mjs`): run `npm test`.
- `firestore.rules` holds the teacher's uid; the rules published in the Firebase console must match the file.
- Students type a nickname or their full name (teacher's choice, 2026-12-30), up to 12 characters. Names stay in Firestore only until the game is finished or a day old. Never put student names in the repo or tests.
- Real Firebase setup: follow "First-time Firebase setup" in README.md (includes limiting game creation in `firestore.rules` to the teacher's uid, not email). The free plan has no TTL, so the teacher screen deletes day-old games at sign-in; TTL on `expireAt` is optional (paid plan only).

## Math Maze (`maze/`)

- Teacher-run: the teacher opens `maze/index.html`; students join on `maze/join.html`. Never link `maze/` from the Class Hub.
- Files: `maze/js/host*.js` (teacher screen), `classes.js`, `records-view.js`, `engine.js` (maze rules), `referee.js` (checks submissions), `topics.js`, `records.js`, `join.js` (student), `draw.js` (drawing, shared).
- `maze/join.html` must never load `maze/js/engine.js`, `topics.js`, `records.js`, `referee.js`, `tug/js/gen/`, `tug/js/answers.js`, `tug/js/game.js` or `data/games.js`.
- Student IDs are never stored, only salted SHA-256 hashes, in `rosters/` (and, during a game, in the join request the teacher screen checks).
- Class rosters (`rosters/`, names and ID hashes) and maze records (`records/`) are teacher-only and kept across games until the teacher deletes them (teacher's choice, 2026-12-31). This replaces the Tug name-deletion rule for Maze only. Game, player, auth and sub docs are deleted when the game is finished or a day old.
- Free plan budget: about 2 writes and 1 delete per answer, so about 3 games a day (README "How many games a day?"). Do not add writes per answer without checking that budget. Never put student names or IDs in the repo or tests.
- At most 50 students per class (`MAX_CLASS` in `records.js`, and `firestore.rules`).
- After any change to `firestore.rules`, the teacher must paste the whole file into the Firebase console and publish it again.
