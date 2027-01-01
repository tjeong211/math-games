# Math Playground: rules for Claude

Review games Mr. Jeong runs in his 6th grade math classes. Reply to him in **Korean**, short and plain; he is new to programming.

## Every game
- The question files hold the answers, so **never link this site from the student Class Hub**, and never put the "← Games" link on a student page.
- No student names, IDs or grades in the repo or in tests.
- Check every answer with code before committing, then run `npm test`.
- Adding a game = a new folder + a card on the home page `index.html` + a "← Games" link on its teacher screen.
- After any change to `firestore.rules`, he must paste the whole file into the Firebase console and publish it. The console and the file must match. The file holds his teacher uid, never his email.
- Look: cream paper and monthly pastel colours, loaded live from the Class Hub (`themes/themes.js` and stickers). `themes/`, `doodles/` and `fonts/` here are backup copies. Fonts here are Fredoka headings and Lexend body.

## Questions (`data/games.js`)
- Each unit has three levels: Beginner (`uNb`, small numbers, one step), Intermediate (`uN`, the One Pager strategy in 1-2 steps), Expert (`uNh`, multi-step, work-backward, "explain why"). A level with no game shows "Coming soon".
- 6 categories x 7 questions (100-700) + a Final. Question = [question, answer, how-to steps]. Categories are the unit's lessons; fill a missing one with "Word Problems".
- New unit: a `UNITS` card + one `GAMES` entry per level, each with a new unique `key`.
- Pictures are in `data/pictures.js`: `PICS[game id]["category.question"]`, counted from 0, or `"F"`. A picture must not give the answer away; check shape areas with code.

## Tug of War (`tug/`)
- The teacher opens `tug/index.html`; students join on `tug/join.html`.
- `tug/join.html` must never load `data/games.js`, `tug/js/gen/`, `tug/js/answers.js` or `tug/js/game.js`.
- Question makers are in `tug/js/gen/`; every type must pass `tests/gen-harness.mjs`.
- Students type a nickname or full name, up to 12 characters. Names are deleted when the game is finished or a day old. The free plan has no automatic cleanup, so the teacher screen does it at sign-in.

## Math Maze (`maze/`)
- The teacher opens `maze/index.html`; students join on `maze/join.html`.
- Files in `maze/js/`: `host*.js`, `classes.js`, `records-view.js` (teacher), `engine.js` (maze rules), `referee.js` (checks submissions), `topics.js`, `records.js`, `join.js` (student), `draw.js` (shared).
- `maze/join.html` must never load `engine.js`, `topics.js`, `records.js`, `referee.js`, `tug/js/gen/`, `tug/js/answers.js`, `tug/js/game.js` or `data/games.js`.
- Student IDs are stored only as salted SHA-256 hashes: in `rosters/` and, during a game, in the join request.
- Unlike Tug of War, class rosters (`rosters/`) and records (`records/`) are kept until the teacher deletes them (his choice, 2026-12-31), and only he can read them. Game, player, auth and sub docs are deleted when the game is finished or a day old.
- Free plan budget: about 2 writes and 1 delete per answer, so about 3 games a day. Do not add writes per answer without checking README "How many games a day?".
- At most 50 students per class (`MAX_CLASS` in `records.js` and `firestore.rules`).

First-time Firebase setup is in README.md.
