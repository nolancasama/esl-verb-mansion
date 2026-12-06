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
