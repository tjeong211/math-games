# Math Maze Escape — design

Teacher-run review game in `maze/`, same site and Firebase project as Tug of War. All screens in English.

## Why
Solo practice that lasts a whole period (35–40 min), with many problems per student, rising difficulty, and records the teacher can grade from across several games.

## Decisions (teacher, 2026-12-31)
- Solo play; each student gets their own mazes. Fog: only walked cells are drawn; the shape outline and the exit are always visible.
- Maze shapes: square, circle, heart, star, hexagon, triangle, diamond (grid with a shape mask; engine on branch `claude/maze-engine`).
- Intersection: tap a direction, type the answer, Go (one step). Right → go the tapped way. Wrong → a random open way, never straight back and never the tapped way when another exists.
- Dead end → nothing is lost: a short "Dead end! Back to the last turn." and the student jumps back to the last intersection. There are no lives or hearts. (Changed by the teacher on 2027-01-01; before, a dead end cost 1 of 3 lives and running out gave a new maze.)
- Levels 1–5 per topic, about 10 / 15 / 20 / 25 / 30 intersections. Escaping moves up a level.
- Difficulty mix (Beginner / Intermediate / Expert question types of the topic): Lv1 70/30/0, Lv2 45/45/10, Lv3 25/50/25, Lv4 10/45/45, Lv5 5/30/65. Questions come from the Tug generators (`tug/js/gen/`), filtered by the topic's categories.
- Stars per escaped maze, from the wrong answers in that maze: 0–1 wrong → 3 stars, 2–3 wrong → 2 stars, 4 or more → 1 star. The count starts again with each new maze. (Changed by the teacher on 2027-01-01; before, stars were the lives left.)
- Topic badge (extra credit) when a student escapes Lv5 of a topic.
- Progress carries over: next game on the same topic starts at the student's highest unlocked level.
- Look 1 "raised walls" (draft artifact), monthly Class Hub colours.
- Projector during play: class progress (escapes, stars, who is playing), no live ranking. Ranking/scores only at the end.
- Grade per game: right answers toward a goal set by the teacher (default 20 = 100%). End screen: Name · Right · Tried · Escapes · Stars · Level · Grade, with Copy.

## Topics (2–3 per unit, shown as "Unit N · Topic")
Category indices are the unit's lessons (cat 0–5 in the generators).
- Unit 1: Grids & Parallelograms (0,1) · Triangles & Composite Shapes (2,3) · Nets & Surface Area (4,5)
- Unit 2: Ratios, GCF & LCM (0,1) · Equivalent Ratios & Ratio Tables (2,3) · Unit Rates & Tape Diagrams (4,5)
- Unit 3: Rates & Conversions (0,1,2) · Percents (3,4,5)
- Unit 4: Division Meanings & Reciprocals (0,1) · Mixed Numbers & Missing Numbers (2,3) · Comparing & Volume (4,5)
- Unit 5: Adding, Subtracting & Multiplying Decimals (0,1) · Long Division & Dividing Decimals (2,3) · Distributive Property & Word Problems (4,5)

## Students and records
- Teacher keeps class rosters (period name; each student: name + student ID) on the teacher screen. Pasted as lines "Name, ID". The page stores only a SHA-256 hash of salt + ID, never the ID itself. Roster and records are readable and writable only by the teacher's uid.
- At game start the teacher picks a class. The game doc carries the roster names (and the salt) only while the game runs.
- Student joins: picks their name from the list, types their student ID. The hash goes to a host-only subcollection; the teacher screen checks it. 5 wrong tries → the teacher can approve by hand.
- Records (teacher-only, kept across games): per student per topic: highest level, best stars per level, badge, totals; plus one history line per game (date, topic, right, tried, escapes, stars, grade). A Records page shows each student's best grade, highest level, stars and badges per topic, with Copy.
- This replaces, for Maze only, the Tug rule "names stay only until the game ends": names and scores stay in teacher-only Firestore. Game docs and player docs are still deleted when the game ends or is a day old. Nothing about students goes in the repo or tests.

## Architecture
Same referee model as Tug: the teacher screen makes questions, checks answers and moves players; the student page (`maze/join.html`) never loads generators or answers. Student sends {dir, text} per intersection; the host writes the player's new state (compact engine state) and next question text/picture. About 2 writes per intersection.

## Left to the builder
Animations, exact layout, sounds (none by default), the teacher Records/Roster page layout, Firestore rule details following the above, test design.
