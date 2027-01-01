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

## Game folders
Each game's own rules are in its folder. Read that file before changing the game or its part of `firestore.rules`:
- Tug of War: `tug/CLAUDE.md`
- Math Maze: `maze/CLAUDE.md`

Student pages (`join.html`) must never load the question files, question makers or answer checkers. The exact lists are in those files.

## Saving usage
- For code, use the `ponytail` skill if it is available: the smallest change that fully works.
- Read only the files the task needs. Search first, and read long files in parts.
- Do small changes directly. For a big one, plan it, give the building to the `builder` agent and repetitive work to `helper`, then check the result yourself before showing him.
- The hard parts stay with you: plans, security rules, saved-data changes, math answers, final check.

First-time Firebase setup is in README.md.
