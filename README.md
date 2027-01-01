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
8. Optional, paid (Blaze) plan only: automatic cleanup (TTL) on the field `expireAt` for the collection groups `games`, `players`, `subs`, `mazes` and `auth`. Without it, the teacher screen deletes your day-old games when you sign in.
9. On a school iPad on school Wi-Fi, open `tug/test.html` to check the connection.

## Math Maze

Each student escapes their own mazes by answering a question at each turn. A wrong answer sends them a random way. A dead end costs nothing: they go back to the last turn. Stars for each escaped maze: 3 for 0–1 wrong answers in that maze, 2 for 2–3, 1 for 4 or more. There are no hearts.

1. **Publish the rules** (once, and again whenever `firestore.rules` changes): paste the whole file into the Firebase console (Firestore > Rules) and press **Publish**. Without this the maze pages are refused.
2. **Add a class:** open `maze/`, sign in with Google, choose **Classes**, add a class and paste one `Name, ID` line per student (at most 50). The IDs are scrambled before saving and cannot be shown again.
3. **Create a game:** choose **New game**, then a topic, class, time and goal, and press **Create game**. The lobby shows a QR code.
4. **Students** scan the QR code, pick their name and type their student ID. The lobby counts who is in. If someone is stuck (wrong ID too many times, or a second iPad), you can let them in from your screen. If someone types wrong IDs for a name that is already playing, you can only dismiss it: the real student keeps their game.
5. **Start:** press **Start** once students are in (it stays grey until the first one joins).
6. **End:** the game ends when time is up, or press **End game**. **Copy table** copies the results.
7. **Records** shows each student's level, stars, badges and best grade across games. It is kept until you delete it; only your account can see it.

### How many games a day?

The free (Spark) plan allows 20,000 writes, 20,000 deletes and 50,000 reads a day, for Tug of War and Math Maze together. It resets around midnight Pacific time.

- Each answer costs 2 writes (the student's answer and the teacher screen's reply), 1 delete and about 3 reads. Joining and ending add about 150 writes for a class of 30.
- A 40-minute game with 30 students at 2 to 3 answers a minute each (about 35 minutes of play) is about 2,100 to 3,150 answers: **about 4,500 to 6,500 writes**.
- So the free plan allows **about 3 Math Maze games a day** (4 if answers are slower), fewer if Tug of War is played the same day.
- The end screen shows how many writes and deletes the game used, so you can check the real numbers.
- If the limit runs out, both screens say "Today's free Firebase limit is used up." The game cannot go on until the next day. Records not saved yet are saved the next time you sign in.
- Firebase also has a pay-as-you-go plan (Blaze) with higher limits.

## Tests

`npm install`, then `npm test` (unit, Firestore rules and browser tests; needs Java for the Firebase emulators, Playwright and Python 3).

After changing the shared look files (`js/`, `css/`), run `node tests/jeopardy-same.mjs before` on `main`, then `node tests/jeopardy-same.mjs` on your branch.
