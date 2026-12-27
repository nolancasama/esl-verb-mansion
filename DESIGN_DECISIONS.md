# Design Decisions

This file records meaningful product, UX, visual, architectural, or behavioral decisions for this project.

For each significant decision, record:

- Date
- What was decided or changed
- Why
- Previous approach, if relevant
- Rejected alternatives, if useful

Only record decisions that may be useful to understand later.

Do NOT record:
- trivial UI adjustments
- routine bug fixes
- formatting changes
- mechanical refactors with no design consequence
- every individual code modification

Git is the source of truth for detailed code-change history.

A useful rule:

> If a future developer or AI could reasonably ask, "Why is it designed this way?", record the answer here.

## 2026-12-04 - Changes to the original prototype plan
The user's plan was accepted as the base (see `SPEC.md`). These points were added or changed:

- **Submitting a command gives movement back immediately.** WASD are also letters, so typing and walking must be
  two clear modes. Enter switches in and out; otherwise students would have to click between every command.
- **Japanese IME is handled explicitly.** Classroom machines often have it on: Enter during conversion must not submit,
  full-width letters are accepted, kana gets a "type in English" hint instead of "unknown word".
- **Strict typo rules.** Many target verbs are one letter apart (look/cook, sit/hit, like/hike). Only longer words are
  corrected and only when a single verb is closest. The correction is shown so the right spelling is learned.
- **Noun labels are shown, verbs never.** "push box" needs the noun, and nouns do not give away the answer.
- **Box puzzle uses fixed real measurements** (box 0.9, climb 1.1, platform 1.8 m) and steps of 0.6 m. The box can't enter the
  doorway zone, and can be pulled from corners, so the room can't be made unwinnable. Two solutions: climb
  box then platform, or reach the key from a box placed close to it.
- **Doors open automatically on approach.** Typing "open" for every passage would be a chore. The locked hallway
  door is the one that needs the word, and opening it is the hallway's hidden discovery.
- **Dog follows the player's trail** instead of general path-finding: it passes every door the player passed.
- **Verbs like "like" and "love" keep their own gestures** (heart-hands vs. hug), since both are state verbs
  and can only be told apart by the picture.
- **No saving across reloads** in the prototype: Chromebooks are shared between students.
- **No verb list, hints or remarks containing the answer in English.** Rejected: a "nearby verbs" helper.
- Visual quality is deliberately deferred (user, 2026-12-04: "rough prototype, don't worry about visuals yet").

## 2026-12-04 - Prototype implementation boundaries

- The simulation owns fixed 60 Hz movement, action phases, object state, reactions
  and discoveries. Rendering, UI and audio consume detached snapshots and events;
  no DOM or three.js types enter the simulation. This makes the same puzzle usable
  in headless tests and in the browser.
- Rooms and capabilities live in shared data. One verb registry and target,
  eligibility, approach, timeline and discovery pipeline serve every area. A small
  A* grid routes local approaches around furniture; movement cancels an approach.
- A following dog consumes actual player breadcrumbs with a per-step speed budget.
  It has no blocking collision against the player and steps aside at close range,
  preventing doorway traps without visible catch-up teleports.
- The key sits toward the platform's front edge, rather than its exact centre, so
  a player standing on the edge of a correctly placed box can reach it within the
  specified 0.8 m horizontal hand reach. Climbing onto the platform remains the
  other solution. Box travel is validated incrementally for partial moves.
- Semantic action state (verb, target, phase and progress), dog mode, discoveries,
  door state, and renderer counters are exposed through a detached JSON snapshot.
  Only `?test=1` adds player placement and fixed-step fast-forward. Helpers cannot
  grant discoveries or move puzzle objects.

## 2026-12-04 - After the first browser review
- **Turned camera, world-axis movement.** The first head-on view hid the dog behind the player and flattened the box/platform heights.
  The camera is now turned about 20 degrees and lower. Movement keys stay on the room's axes, so pushing the box in straight lines and
  walking through doors stays easy. Rejected: rotating input to match the screen.
- **Partners stand side by side.** Actions on the dog or a person approach from the left or right, so the camera sees both.
- **A bare verb is about the nearest thing** (within 2 m) even if it can't do it: "eat" by the box, "kick" by the dog. A suitable
  target still wins. The nearest object's noun label is shown, so the player knows what a verb will be about.
- **Every known verb has its own lines and a gesture.** Generic "can't do that" lines made experimenting dull. Walking interrupts a gesture.
- **speak = talk, see = look** count as the same deed, so a correct synonym is not punished.
- **Hallway camera follows the player**; door signs are pictures, so they don't give words away.

## 2026-12-07 - Room expansion (five rooms)
- **Rooms now, play-test later.** The user chose to add rooms before the planned play-test. The play-test now covers all eight.
- **Layout: both sides of one hallway.** Study goes west on the north side, and four rooms go on the south side, all with door centres
  at x -8/0/8/16. The camera still always looks north. A south room's far wall holds the door, and its near wall is cut low.
  Rejected: a second floor or second hallway. Both need stairs or a camera rework, and make walking between rooms longer.
- **New rooms are data ("deeds"); the old rooms are unchanged.** Room geometry, doors and bounds became generic. The original rooms keep
  their tested hand-written logic. Rejected: rewriting all rooms in one go, because it risked the working ones for no player gain.
- **One carry pattern for the hidden verbs.** Typing the hidden verb at the item picks it up. Credit comes at the meaningful moment
  (showing the picture to a person, the basket arriving in the kitchen, serving the meal), not at pickup. Carry/get/hold/grab/lift
  pick up without credit, so "carry" stays hidden.
  Rejected: a general inventory, because inventory UI is out of scope.
- **invite counts when the guest arrives** in the music room, not when asked. While the guest is away, join/listen in the sitting
  room are refused, so the rooms stay consistent.
- **"turn on/off" are phrasal verbs.** "turn the radio on" is normalised to the same deed.
- **Hidden verbs:** show (study), catch (aquarium), carry (greenhouse), invite (music), serve (kitchen).
  Each needs an action rather than one word, as hidden verbs did before.
- **Study bookshelf on the back wall facing the camera**, and reading faces the room. On the side wall the books could not be seen.

## 2026-12-24 - Puzzle-first investigation (survival-horror plan, phase 1)
- **Puzzle first, horror later.** From the user's plan we built first-person look/read, English documents, a clue journal,
  reusable dial locks and three chained puzzles. The monster, the hungry ghost and the dog's ball stay design-only in `SPEC.md`.
  Rejected: building a monster now, because it would scare younger students before reading the clues works well.
- **`look` and `read` move the camera to the eyes; nothing else does.** A first-person camera with limited yaw/pitch and zoom,
  reached by a short dolly and fade. The fixed room camera stays for walking. Typing any command or Esc goes back.
  Rejected: a free-look mode, which is hard on a trackpad and risks motion sickness.
- **Reading is the gameplay; no full translation.** Every word can be tapped for one Japanese gloss and its sound, and 🔊 reads
  the whole English text. Rejected: a translate button, because it removes the reason to read.
- **Clue wording as questions.** "What time is it?" / "How many red books…?" / "How many chairs…?" instead of instructions:
  short, elementary-level English the students know from class. The clock is stopped at 7:00, the study has exactly 4 red books
  (no orange books, so colour is not ambiguous) and the sitting room 3 chairs; the safe code 743 is derived from that data.
- **The chain reuses what exists.** The existing storage key and hallway closet become step one; the closet now holds the
  aquarium note. Old discoveries still count as before. Locks and the big key give no verb credit; opening the front door is a
  hallway discovery. No softlocks: every clue stays readable and nothing is consumed.
- **Front door on the hallway's north wall at x = -4,** not the west end wall, which faces away from the fixed camera.
- **Dials open as soon as the code is right; Space pulls.** Enter keeps its global "type a command" meaning. Wrong pulls only
  rattle. Rejected: a confirm button as the only way, which made young players think the right code was wrong.
- **The journal records documents read and the aquarium numbers once seen**, never verbs and never answers it computed.
- **Target choice:** in the hallway an implicit target may be up to 8 m away (not the whole 30 m hallway), and an object whose
  kind equals the typed noun beats one that merely lists it as a synonym ("note" picks the note, not the notebook).
- **Still no save across reloads.** A full run takes a few minutes; sessionStorage save is a candidate after the play-test.

## 2026-12-27 - Cursed inhabitants and survival horror (plan review, phase 1)
The user's "Cursed Inhabitants and Survival Horror Adventure" plan was accepted as the direction, with phase 1 built now and
phases 2-3 kept as design in `SPEC.md`. Changes made while reviewing it:
- **The dog is the gardener's dog, not the cursed gardener.** The gardener is a scarecrow in the greenhouse. Restoring a dog
  into a man would delete the companion and the dog room's eight discoveries. The dog is still central: bringing it (`come`) is
  part of his restoration, so his rescue needs an object (yellow flower), a place (greenhouse) and a relationship (his dog).
- **The hungry ghost haunts the kitchen, not the sitting room.** She reacts to cooking where she used to cook, and serving there
  reuses the existing chain. The **sitting room becomes the safe room**: the two existing NPCs are the cursed adults' children
  (Hana and Ken), who wrote the clue notes and hid there. It gives classrooms a place to read without fear and a respawn point,
  and keeps the sitting-room verbs.
- **No separate entrance hall in phase 1.** The hallway around the front door is the entrance (coat closet hiding place).
  The front door seals; the old big-key escape ending is replaced by the chapter end at the stair gate.
- **Phase 1 goal = open the stair gate.** Vines (needs the restored gardener) + stairs key (from the restored chef). The old
  dial-lock chain now ends in Ken's letter (the soup clue) in the safe. Every old puzzle keeps a purpose.
- **Ingredient choice is real.** A corn plant was added, because Japanese children know corn soup: the letter must be read to
  make tomato-and-carrot soup. The tomato plant is withered until the gardener is restored (gardener -> chef dependency).
- **Flower choice is real.** The pots always bloom red, blue, yellow; colour adjectives parse ("pick the yellow flower").
- **One slow monster from a cellar door, never placed near the player.** Gentle default (slower than walking), settings
  off/gentle/normal for teachers. It wakes when the storage key is taken (or after 4 minutes) so the first minutes teach controls.
  Caught = wake in the safe room with everything kept. Rejected: losing items or progress, timers, many enemies.
- **Typing in danger slows the monster, with a budget** (and reading counts as typing), so slow typists are not punished and
  it cannot be exploited forever.
- **Hiding is first person on the live scene with a 2D obstruction overlay** (slats, gap, desk underside, lid slit, curtain,
  leaves) drawn by the UI over the WebGL view. Rejected: 3D obstruction meshes (extra draw calls, clipping at the near plane).
- **Warnings never rely on sound:** a threat indicator, a vignette, the dog growling, Japanese lines.
- **Rejected for now:** time-slowing everywhere, a monster that can enter the safe room, losing an ally, and building the
  first floor or basement before the ground-floor loop has been played by students.
- **Phase 1 simulation.** A bare pick prefers available produce or blooms. Named or selected plants still explain why
  they cannot be picked. Dropping a flower restores its original bloom, even if the pot was replanted while carrying it.
  The soup letter is a clue and students can discover the recipe by trying ingredients.
- **Patrol and reactions.** Patrols rotate deterministically. A repeating noise at the same spot does not restart an
  investigation. The alert pause gives the player time to react before a catch. Opening the gate ends patrols for this
  chapter. An early command keeps its feedback when the opening slam plays.
- **Night mood, not a colour-graded horror filter.** The rooms stay brightly lit dioramas (labels and objects must stay
  readable for children) floating in dark blue night; fear comes from the monster, the vignette and sound. Rejected: dimming
  the rooms or fog, which hid the very details students must read.
- **Monster look:** a tall stooped shadow in a ragged cloak with long arms and two warm amber eyes that turn red when it
  notices you; no mouth or teeth. It ducks under door lintels. The ghost wears a wisp of a cook's hat and the scarecrow the
  gardener's straw hat, so the cursed form already hints at who they were.
- **First-person walls.** The diorama rooms' cut-away walls and missing ceilings are completed only while seeing through the
  eyes (look, read, hide), and from a north room the hallway beyond the door is drawn too.
- **Hiding eyes sit just outside the furniture's front**; the 2D frame supplies the obstruction, so the furniture's own door
  panels never fill the view.
- **The monster also notices the player while walking home**, and a bare `come` calls a restored person when the dog already
  follows (both found in browser review; without them it walked past visible players and `come` did nothing).
- **Shaders are compiled at startup** with every area visible once, so first sight of a new area or of the monster never
  stalls a frame (a stall made a held arrow key overshoot a doorway in testing).
- **こわさ is remembered per device** (localStorage) and `?monster=` overrides it; progress itself is still never saved.
  Browser specs boot with `monster=off` unless a spec is about the monster.
