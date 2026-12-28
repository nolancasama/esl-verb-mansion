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

## 2026-12-27 - Architectural redesign (user plan "Major Architectural and Visual Redesign")
The user's plan was accepted: the straight hallway with eight identical rooms is replaced by an original Victorian/Edwardian
mansion around a grand stair hall, built from generic room and doorway data. Decisions taken while implementing it:
- **The user asked Claude to do all of it directly** (no delegation) for this redesign.
- **Plan as given, with the diagram's adjacencies.** Storage / kitchen / greenhouse at the rear; dog room / service passage /
  aquarium; study / grand hall / music salon; sitting room / foyer / gallery at the front. The sitting room connects to the hall
  and the study only, so it is never on the monster's routes. Rejected: swapping greenhouse and storage to put the dog room by
  the garden (the aquarium's water and the kitchen's harvest both want the greenhouse where it is).
- **Every room keeps its old furniture layout, moved as a block** (one offset per room, `src/sim/legacy.ts`), and new
  architecture and furnishings fill the larger rooms. This kept every tested puzzle relationship (box, platform, key reach,
  chairs, red books, aquarium digits) exact. Only a few things moved on their own: the dog shelf and diary (a doorway), the
  pantry and locker (back to walls), the salon sofa (it blocked the gallery arch), the storage crate (a box-rescue corner).
- **Locked shortcuts as solid objects in the doorway** (`bolted`, `thicket`), present until opened. Collision needs no
  lock state, and routing asks `passableFor(rooms)`. The storage-kitchen bolt opens from the storage side; the
  greenhouse-aquarium door is overgrown until the gardener is restored.
- **Hidden "open" splits** into the gallery (sock-king closet) and the hall (stair gate), since the hallway is gone.
- **One global camera orientation** (all cameras look roughly north) so arrow keys never change meaning. Perspective cameras
  outside each room's south wall replace the orthographic hallway camera; the camera-side wall is a cutaway. Rejected: cameras
  looking south at the front door (reverses the controls); the door's slam is heard and shown by its leaves, its sealing
  light on the floor, the remark, and the first-person view.
- **Neighbouring rooms are drawn as dimmed shells** (floor and walls only, under a dark veil), so the house reads as one
  building rather than floating dollhouse rooms; rooms in front of the camera and anything beyond the cutaway line are not
  drawn. Their mouldings and furniture are not drawn, which keeps the draw budget.
- **Textures are generated on canvases at start-up** (marble, herringbone parquet, carpet, damask, flagstone, brick, tile).
  Still no asset files. Doorway plaques use the system emoji font as pictures of the room beyond.
- **Draw-call budget kept (<= 120)** by batching walls into merged quads per material, baking static props, drawing
  ornament only for the active room, and letting only furniture and the player cast shadows (the monster's dark aura is its
  shadow). Headroom is small (the hall with the monster reaches 120); new detail must be batched.
- **The storage shelf is a "rack"**: the study note calls the platform "the shelf", so no other storage object may be a shelf.
- **Bug found while testing:** stepping off the box at an angle could leave the player overlapping it and frozen. Moving out
  of a slight overlap is now allowed (half-radius check).
- **Upper floor and basement are planned as data only** (`PLANNED`), not built: nothing over the hall's double height or the
  glass roof.

## 2026-12-28 - Professional visual quality (user plan "Professional Visual Quality and Chromebook Optimization")
The plan was accepted as the direction: an original stylised Victorian supernatural mansion, a polished stair-hall benchmark
first, then the same standard everywhere. Changes made while reviewing it:
- **Palette (frozen):** dark walnut `#3b2418` / `#5a3826`, burgundy `#5e1a26`, forest green `#23402f`, cream plaster
  `#e6d8bb`, aged brass `#b08a3e`, warm amber light `#ffb661`, moonlight `#8fa6d8`, night void `#0b0d18`.
- **Draw calls, not triangles, are the limit** (hall: 104 of 120 calls but 9.7k of 60k triangles). The overhaul spends
  triangles to save calls: a room's static architecture and furniture are merged into a few meshes that share a small set of
  atlas materials, with ambient occlusion baked into vertex colours. Target: active room <= ~60 draws, triangles up to ~45k.
  Rejected: more instanced unit boxes (one draw per geometry x material, which is what used the budget up).
- **Textures stay generated on canvases at start-up** (original, nothing downloaded, nothing in the bundle), now larger and
  atlased. AGENTS.md's no-asset-files rule is relaxed to allow optimised original local files later; no third-party assets are
  sourced in this pass (licensing is the user's call).
- **AO:** baked per-vertex darkening (wall bases, corners, ceilings, under furniture) plus soft contact-shadow decals under
  furniture and characters. No SSAO and no post-processing.
- **Readability kept (refines "Night mood"):** contrast comes from darker upper walls, ceilings and corners and warm pools of
  light around practical lamps; the walkable floor and every interactive object stay as bright and labelled as before.
- **Lighting identity per existing room as data** (`src/data/lighting.ts`). The plan's bedrooms, basement and central chamber
  rows belong to phases 2-3 and are noted in SPEC.md, not built.
- **Cameras are already perspective**, so the plan's orthographic evaluation is dropped. The global north-facing orientation
  stays (arrow keys never change meaning); composition improves through framing that never hides the player or an object.
- **Hiding stays a 2D overlay on the live scene** (earlier decision); its art gets better instead of adding 3D meshes.
- **Quality presets** `chromebook` (default everywhere: classroom hardware cannot be detected reliably), `standard`, `high`
  (`src/view/quality.ts`). **The same geometry in every preset**, so visibility, collision and difficulty cannot differ and a
  switch applies live (a reload would lose progress). Presets vary render scale, shadow map size and filtering, particle
  counts, real point lights and anisotropy. An adaptive render scale (down to 0.7) protects 30 FPS. Remembered per device;
  `?quality=` overrides.
- **Decor never adds anything a puzzle counts or reads:** no extra chairs in the sitting room, no red-spined books in the study,
  no fish outside the aquarium tank, no clock faces with hands besides the puzzle clock, no extra digits on walls.
- **Characters keep their part counts** (draw budget) but get shaped geometry, painted face textures (blink by texture swap),
  breathing, head tracking, glances and fear reactions; the monster gets a stronger silhouette and gait.
- **Character details share the moving parts.** Vertex colours carry the trims, shoes and hats. Four painted expressions
  share one canvas strip per person. The monster's pleated hem trails its uneven stride. Its eyes signal recognition.
- **Restoration** uses the same instanced motes as the ambient wisps. The cursed form fades into a warm column and
  expanding ring at the existing 60% handoff. The new figure's glow fades with the remaining snapshot progress.
- **Delegated in slices** (foundation + hall benchmark, characters + effects, hiding overlays; then furniture rollout and
  presets), reviewed by rendered screenshots. Chromebook performance is not measured: no physical device is available, and
  MacBook GPU figures are desktop figures.

### Slice A — the stair hall and foyer

- **Shared finishes.** Merge indexed geometry by material within each visibility and shadow group. Walnut, brass,
  fabric, stone, the runner and portraits share a padded atlas. Repeating floors and wallpaper keep their own maps
  so long walls retain their grain and pattern. Rejected a single stretched texture for an entire room.
- **Light at floor level.** Bake contact darkening into the wall and floor grids, using furniture footprints across
  batches. Tint the floor beneath practicals so the lowest preset still shows their pools. Rejected relying on
  point lights for this effect because the Chromebook preset allows none.
- **Stair hall composition.** Hang the chandelier above the foot of the stairs so both fixed cameras see the candles
  against the tall window. The light shaft ends on the flight. Rejected a full-height central pendant that would
  hide the gate. The ceiling beams and complete south wall appear through the player's eyes.
- **Doorway views.** Use the same dimmed floor and wall shells through neighbouring openings in both camera modes.
  Rejected loading every adjoining room's furniture and ornament during inspection. The study's firelight comes
  from a shallow built-in hearth along the west wall, leaving the chair and desk in place.
- **Atmosphere correction (controller, after review).** Walls were lit almost like floors because the hemisphere ground
  colour was light. Ground colours are now dark per room and skies warm, so vertical surfaces fall off while upward faces
  (the walkable floor, tops of objects) keep their light; wall AO falls off more steeply above the wainscot. Floor pools
  and wall washes are an additive instanced layer in `RoomLighting` (fire and candles flicker) because vertex-baked floor
  tint was invisible on coarse floor grids. Ceiling pendants became wall sconces: ceilings are not drawn in the room view,
  so pendants floated. The study hearth moved to the north wall, facing the camera (on the west wall it hid behind the
  armchair and overlapped the window). Chandelier crystals are smaller, fewer and candle-warm.
- **Presets in practice (controller).** The がしつ button (かるい / ふつう / きれい) sits beside こわさ and switches live. The
  adaptive scale steps 0.1 at a time: down after ~2 s averaging slower than 1/30 s, up after ~5 s faster than 1/45 s, never
  within 2 s of an area change or entering first person (shader warm-up). The perf tier checks that all presets draw the same
  calls and triangles and logs FPS and p95 frame time as a desktop figure.
- **Furniture kit and rollout (controller; Codex was out of usage).** `src/view/furniture-kit.ts` holds the cabinetmaking:
  turned and cabriole legs, moulded tops, raised-panel doors, carcasses with plinth and cornice, brass knobs and pulls, bun
  feet. Rebuilt with it, footprints and fronts unchanged: chairs (the sitting room's three stay exactly three), tables, desk
  (open knee space kept for hiding), library case (book colours untouched), cabinets, aquarium stand, kitchen base units,
  range, ice-box fridge, upright piano, safe and chest trim, the storage platform (timber posts, plank deck and mid shelf
  instead of a blue block), wardrobe (louvres kept to match the slat overlay), cupboard, pantry, locker, sea chest,
  Chesterfield sofa, slatted crates. Everything merges into the room batches: no room gained a draw call.
- **Environmental storytelling** (`src/view/story.ts`): the children's crayon drawings in the sitting room, claw marks by
  the cellar door and the house's pipes and valve in the service passage, the gardener's rake, spade and soil sack in the
  greenhouse, unfinished sheet music on the piano. Nothing countable or pickable. Rejected for now: an abandoned meal in
  the kitchen (it could read as a soup-puzzle clue).
- **The music salon's chandelier is drawn only in first person** (`eyesOnly` in the lighting data): with no ceiling in the
  room view it hung mid-frame beside the guitar. Its floor pool stays. The hall, foyer and gallery chandeliers read as hung.
