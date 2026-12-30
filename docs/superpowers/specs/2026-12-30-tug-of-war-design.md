# Math Tug of War: design

Date: 2026-12-30 · Status: waiting for Mr. Jeong's approval

## Why

A second review game for 6th-grade math, next to the Jeopardy board. In Jeopardy a few
quick students answer most questions. In Tug of War every student gets a turn on their own
iPad. Their team depends on them, and they can't just guess.

## What it is

Two teams race like a relay. The teacher's screen on the projector shows a rope. Each team
works through its own list of questions, one student at a time:

- The student whose turn it is sees a question on their iPad and types the answer.
- **Right:** the rope moves one step toward their team, and the next teammate gets the next question.
- **Wrong:** the same student keeps the same question until they get it right. Teammates
  may help out loud, but only the student whose turn it is can submit. While they are stuck,
  the other team keeps moving.
- **Win:** a team pulls the rope to its end (default: 5 more correct answers than the other
  team), or the time runs out (default: 10 minutes) and the team that pulled further wins.
  The same number of correct answers at the end is a tie. The teacher can change both numbers.

## Goals

- Every student answers on their own turn, in join order, and the turns go around the team again.
- Typed answers, so guessing doesn't work.
- Lots of practice: questions are made fresh with new numbers every time, using the question
  types from the Jeopardy games (5 units × Beginner/Intermediate/Expert). A class can play many
  times and keep seeing new numbers.
- Works on the students' school iPads and on the teacher's computer at the projector.
- Same look as the Jeopardy site and the Class Hub: cream paper, monthly theme, Fredoka/Lexend.

## Non-goals (v1)

- No grades, scores or records kept after a game.
- More than two teams.
- The escape room. That is a separate game and will get its own design.
- Spanish screens. The questions are in English. The few words on the student screens are short
  and simple.

## Anti-goals (a failure even if it works)

- Any student's real name stored online. Students join with a nickname or seat number only.
- Answers reaching the students' iPads, where a student could read them.
- A link to this game from the student Class Hub. It is teacher-run, like Jeopardy.
- A turn that takes so long the rope feels slow. A correct answer should show on the
  projector within about a second.

## Approaches considered

Questions: (a) **generate them live on the teacher screen, chosen** (endless new numbers, the
point of the game is lots of practice); (b) pre-make a fixed bank of, say, 20 versions per type
with a script (easy to print, but students would start to see repeats).

Connection:

1. **Google Firebase (Cloud Firestore), chosen.** A free live database from Google. The game
   pages stay on GitHub Pages. Updates arrive in under a second. The teacher sets it up once
   with their personal Google account. Risk: the school network may block it, so test it first.
2. **Google Sheets + Apps Script.** Familiar to the teacher (POD archive). Rejected because it
   is too slow: a 2–3 second delay on every answer, and Google's usage limits with 30 iPads.
3. **Supabase.** Works like Firebase but needs a new non-Google account, and is no better here.
   Rejected.

Also rejected: a claude.ai artifact, because students can't sign in to claude.ai, and direct
iPad-to-computer (peer-to-peer) links, which school networks often block.

## How it works

### Pages (all in this repo, served by GitHub Pages)

- `tug/index.html`: the **teacher screen** (host). The teacher signs in with Google. It is
  the referee: it holds the answers and checks every submission. It must stay open during the game.
- `tug/join.html`: the **student screen**. Students open it from a QR code. It never loads
  `data/games.js`, so it has no answers.

### Game flow

1. **Set up (teacher):** pick a unit and level, the win margin (5) and the time limit (10 min).
   Then press "Create game". The screen shows a big QR code, a 4-letter game code and the join link.
2. **Join (students):** scan the QR code and type a nickname or seat number (max 12 characters,
   with a reminder not to use a full name). Students go to the two teams in turn, alternating.
   Their place in the team order is the order they joined. The teacher screen lists both teams.
   The teacher can move a student to the other team, remove a student, or change the order.
   A student who joins late goes to the smaller team, at the end of its order.
3. **Play:** the teacher presses Start. Each team's first student gets question 1 of that team's
   list. Both teams get the same question order, picked at random from the chosen game when the
   game starts. Then each team goes at its own speed. Both teams get the same question types in
   the same order, with different numbers, so the race is fair.
   - Student iPad, my turn: the category, the question, its picture if there is one, a large
     answer box and a Submit button. Wrong answer: the box shakes, "Try again", and Submit is
     locked for 2 seconds.
   - Student iPad, not my turn: "Rosa's turn. Help your teammate!" and the rope position.
   - Teacher screen: the rope (animated), the two students whose turn it is, correct counts,
     and the timer. Buttons: Pause, Skip student (for someone absent or stuck on a broken
     iPad: the next teammate gets the same question), End game.
4. **End:** a winner screen. "Play again" keeps the teams. "Finish" deletes the game data.
   Games left open are deleted the next time the teacher opens the teacher screen, once they are a day old (the free plan has no automatic deletion).

### Question generators (new numbers every time)

- Each Jeopardy question becomes a **question type**: the same wording and strategy, with
  numbers picked at random within limits that fit the level. For example, "A parallelogram has a
  base of b cm and a height of h cm. What is its area?" uses b, h from 2–12 for Beginner and
  decimals or fractions for Expert. Each type is a small piece of code that makes the question,
  its picture (same picture kinds as Jeopardy) and the answer.
- Numbers are chosen so the answer is clean for the level. For example, Beginner divisions come
  out even, percent questions use friendly percents, and a decimal answer has at most 2–3 places.
- Types are grouped like the Jeopardy board: unit → level → category (the unit's lessons). The
  teacher picks a unit and level; the game mixes types from all six categories, easy to hard.
- Only types with one answer a student can type are used. That leaves out concept questions
  ("What is surface area?") and two-part answers ("12 bags · 3 apples and 4 oranges each").
- **Checking with code:** an automatic test runs every type thousands of times. Each time it
  works out the answer a second way, checks the answer is clean, checks the picture (for example
  a shape's area), and checks that the accepted answers below are marked right.
- The generators run only on the teacher screen. The student page never gets them, because
  they contain the answers.

### Answer checking (on the teacher screen only)

- Each question comes with a list of accepted answers. For example, `$12` accepts 12, 12.0, 12.00 and $12;
  `3/2 or 1 1/2` accepts 3/2, 1 1/2 and 1.5; `3 : 7` accepts 3:7 and 3 : 7; `12 R4` accepts
  12 R4 and 12r4. Units are optional: "8" and "8 cm" are both right for "8 cm²".
- A student types into a normal text box (numbers, `/`, `.`, `:`, `$`, `%`, `R`). Before checking,
  the teacher screen trims spaces, ignores case and units, and treats commas in numbers as
  nothing (2,400 = 2400).

### Data in Firestore (no answers, no real names)

- `games/{code}`: unit, level, settings, status (lobby/playing/paused/over), rope position,
  each team's current question number and current player, start time.
- `games/{code}/players/{id}`: nickname, team, order.
- `games/{code}/submissions/{id}`: player, question number, the typed answer, time. The
  teacher screen reads each new submission, checks it and updates the game.
- Question text and picture for each team's current question are copied into the game document.
  The questions are not secret. The answers are never written anywhere.

### Security

- Students sign in anonymously in the background (Firebase anonymous sign-in). The teacher signs
  in with Google.
- Firestore rules: only the teacher who created a game can change it. A student can create only
  their own player entry and submissions in a game that is open, and can't change anything else.
- The Firebase web config in the page is public by design. The rules are what protect the data.

### Teacher's one-time setup (about 10 minutes, step by step with Claude)

Create a Firebase project with the personal Google account. Turn on Firestore, anonymous
sign-in and Google sign-in. Add `tjeong211.github.io` as an allowed domain. Paste the web config
into a file Claude names. Claude provides the security rules to paste.

## Constraints

- Static hosting only (GitHub Pages). No server code. The teacher screen is the referee.
- The Firebase library is copied into the repo (not loaded from Google's CDN). Firestore talks
  to `firestore.googleapis.com`, which school filters are more likely to allow than other Firebase
  hosts.
- Touch targets ≥ 44 px, dark mode, `prefers-reduced-motion` (rope moves without animation).
- Free Firebase plan (the Spark plan, which needs no credit card). One class of about 30 players
  is far inside its limits.

## Order of work

The game itself (both screens, Firebase, rope, joining) plus the question types for **Unit 5**,
the current unit, come first. Units 1–4 follow one unit at a time. Each unit is about 60–90
question types across the three levels. A unit without types yet shows "Coming soon", like
Jeopardy.

## First step before building the game

A tiny test page: the teacher opens it on a school iPad on school Wi-Fi. If it can't reach
Firebase, we stop and rethink before building anything else.

## Note for the teacher

Students use this site on school iPads with no account, only a nickname. Some districts want new
student-facing websites approved first. Mr. Jeong may want to check with the school before
using it in class.

## Left to the builder

File layout inside `tug/`, the exact rope art and animation, QR code library (copied into the
repo), the accepted-answer script, how the teacher screen recovers if it reloads mid-game
(state lives in Firestore, so it can resume), what happens if a team uses up the question
list (start the list again in a new random order), and tests using the Firebase local emulator.
