# Verb Mansion - prototype spec

A 3D adventure for Japanese elementary EFL students. The player walks through a
small mansion, looks at what is there, recalls an English verb, types it, and
watches the protagonist do it. The room is the vocabulary clue: the game never
lists or suggests verbs. The player should think 「この英語を入力したら、何が起こるんだろう？」.

Rough prototype: prove the discovery gameplay. Plain low-poly primitives are
fine. Behaviour, readable animation and funny reactions matter more than looks.

## World (architecture redesigned 2026-12-27; data `src/data/architecture.ts`)
An original late-Victorian mansion with gothic touches, on one ground floor, built from data: rooms are rectangles with
a floor, ceiling height, floor material, wall finish and rank (grand, family, service); connections are openings in the
wall line two rooms share (door, double door, arch, grand arch, glass door, service door), each with its walkable points,
height, optional lock and monster access. Navigation, collision, door leaves, walls and cameras all derive from it.

```
                        REAR (north)
   STORAGE ─(bolt)─ KITCHEN ─ GREENHOUSE (glass, projects north)
      │               │            │ (overgrown until the gardener is back)
   DOG ROOM ── SERVICE PASSAGE ── AQUARIUM          cellar door: service passage north wall
      │          ║        ║        │
    STUDY ─── GRAND STAIR HALL ─── MUSIC SALON      staircase + balcony at the hall's north end
      │          │                 │
   SITTING ──────┘   FOYER ──── GALLERY             sitting = safe room (doors to the hall and the study)
                       ║ front door (sealed)
```
Rooms vary: the foyer (marble, columns, chandelier) opens through a grand arch into the double-height hall (8 m, marble,
a carpeted staircase rising north to a balcony round three sides, upstairs doorways dark for now). Family rooms are
panelled or papered with parquet or carpet; the service wing is plaster, stone, tiles and flagstones with lower
ceilings; the greenhouse is a glass conservatory on brick. Doorway plaques show (as pictures) where each door leads.
Loops: hall-study-dog-service-hall, hall-music-aquarium-service-hall, service-kitchen-greenhouse(-aquarium), kitchen-storage-dog,
foyer-gallery-music-hall-foyer. Two locked shortcuts open with play: the storage-kitchen bolt (drawn from inside the storage
room, `open`) and the greenhouse-aquarium glass door (overgrown until the gardener is restored). The sitting room is never on
the monster's routes.
The player starts inside the front door; it slams and seals. The stopped clock (7:00) stands in the hall; the sock-king closet
is in the gallery's east wall. Room state persists while the page is open; nothing is saved across reloads.

### Fixed cameras
Each room has one or more camera zones (`CAMERAS`): a perspective camera placed beyond the room's south wall, high, looking
roughly north (yaw within about 25 degrees), so the arrow keys keep their screen meaning everywhere. The hall and the music
salon have two zones each (front and back); the camera eases between zones and rooms. The south (camera-side) wall is drawn
as a low cutaway; every other wall is full height. Rooms beside or behind the active one are drawn as plain shells under a
dark veil (no furniture), so the house reads as one building; rooms in front are not drawn, and nothing on the camera side of
the cutaway line is drawn. Through the eyes (`look`, `read`, `hide`) the room is whole: full cutaway wall and ceiling.
## Controls
- Arrows or WASD walk when the command box is not focused.
- Enter focuses the box; Enter submits and gives movement back at once. Esc, or
  Enter on an empty box, also leaves it. Movement keys never move the player
  while any text field is focused, and held keys are cleared on focus/blur.
- Enter during IME composition never submits.
- ArrowUp in the box recalls the last command (push/pull need repeating).
- Clicking/tapping an object selects it; clicking the floor clears it. Otherwise the nearest
  suitable object is the target. The target has a ring and a small noun label (犬 / dog), never a verb.
- If two different kinds of object are equally suitable, ask 「どれに？」 with their noun labels
  instead of choosing. Two of the same kind: take the nearest.
- The protagonist may walk up to a target in the same room (max ~4 m, around obstacles; give up with a
  remark if blocked) but never solves the box puzzle. Movement keys cancel an approach.
- While an action plays, new commands are ignored politely (no queue). Actions last ~1-3 s.

## Discoveries
Counter top right: 「発見した動詞：2 / 4」. Per room; the same verb in another room is separate.
First success: counter +1, short chime, the verb shown briefly, English pronunciation once
(speechSynthesis en-US, silently skipped if missing), added to that room's collection.
Repeats still animate, no count. All found: small confetti celebration, play continues.
Hidden discoveries: distinct sound and gold effect, listed with ★ in the collection, never change
the counter. Never reveal how many exist. The foyer, hall, gallery and service passage have no normal counter (hide it).
The collection panel shows only found verbs, by room, with Japanese gloss and replay-sound button.

| Room | Normal | Hidden |
|---|---|---|
| Sitting | talk, join, sit, listen | play (needs the dog in the room) |
| Dog | touch, love, like, feed, play, talk | come |
| Storage | push, pull, climb, jump | get (the key) |
| Study | write, draw, study, read | show (the drawing, to a person) |
| Aquarium | look, watch, feed, clean | catch (a fish, with the net; it goes back) |
| Greenhouse | water, grow, cut, pick | carry (the full basket, into the kitchen) |
| Music | turn on, listen, sing, dance, play | invite (a sitting-room person, who walks in) |
| Kitchen | cook, eat, drink, wash, cut, mix | serve (a cooked meal, to a person) |
| Gallery | - | open (the sock-king closet, with the storage key) |
| Hall | - | open (the stair gate, chapter end) |

### Sitting room: two NPCs in conversation, several chairs, small table, decoration
- talk: walk to one NPC, face to face; that NPC turns and both gesture with speech bubbles.
- join: step into the group; both NPCs shift to make a triangle, wave, and all three chat.
- listen: stay a little away, turn to them, hand to ear, lean and nod; NPCs keep talking to each other.
- sit: walk to a free chair and sit properly. Moving or "stand" gets up. Occupied/blocked chairs are not used.
- Dog present: NPCs notice and react when it enters. "play" makes an NPC play with it (hidden).
  Without the dog "play" gives a remark, and no discovery.

### Dog room: friendly dog, bowl, food bag, ball, rug
Dog idles on its own: look around, sit, wander, wag.
- touch: kneel and pet; dog leans in, wags. love: hug with hearts; dog licks. like: stand, heart-hands gesture;
  dog spins happily. feed: fetch food from the bag, pour in bowl; dog comes and eats.
  play: throw ball, dog fetches it. talk: bend down and speak; dog tilts its head and barks.
- These also work on the dog elsewhere when the needed thing is there, but only count in the dog room.
- come (hidden): beckon; dog comes and follows from then on, through doors and into every area.
  stay: it waits there. come again: it resumes. Left behind, it stays in its room.
- Following: walk the player's breadcrumb trail, keep ~1.2 m away, go faster when far, step aside when the player
  walks into it. Never visibly teleport, block the player or a doorway. A last-resort catch-up is allowed only
  when the dog is off camera.

### Storage room: wooden box, high platform, key on the platform, free floor
Real physical state, data in one constants file:
box is a 0.9 m cube; platform top at ~1.8 m; climb reaches up to 1.1 m above the feet and needs to be within ~0.6 m
of the edge; jump rises ~0.95 m (a running jump can land on the box, but not on the platform from the floor);
hand reach for the key is ~1.6 m above the feet and ~0.8 m sideways.
- push: hands on the nearest face, move the box 0.6 m away from the protagonist, axis-aligned.
- pull: grab the nearest face and step backwards, box follows 0.6 m. Needs space behind the protagonist.
- The box stops at walls/objects (partial moves allowed); if it can't move at all, strain and say so (no discovery).
  The box cannot enter the doorway or the clear zone in front of it, and can always be pulled out of a corner.
- climb: onto the box, or a surface within climb reach and distance. From the floor the platform is too high.
  Not a discovery when it fails. "climb" chooses the named, selected, or nearest reachable surface.
- Walking off an edge falls naturally. The player can walk on tops.
- jump: a physical jump; with a movement direction held just before (or facing a near box) it carries forward.
- get: checks the real 3D distance. Too far: stretch up, 「高すぎて手が届かない……。」. Reachable from the platform, and
  from the top of a box placed close to the key. Key is kept and shown as a small icon.
- In the gallery, "open" on the small locked closet without the key: rattles, 「カギがかかっている。」. With the key: it opens on a tiny
  closet with a silly surprise, hidden discovery.

### Newer rooms (data-driven "deeds" in `src/sim/deeds.ts`)
Each deed names verb, room, object kinds, where to stand or sit, the clip, and the state it changes. Visible state persists:
notebook lines, the drawing, a dirty or clean tank, picked produce (regrows), planted pots, the radio, the meal.
- **Carrying.** One carried item at a time: typing the hidden verb where the item is picks it up ("show" at the drawing, "carry"
  at a full basket, "serve" at a cooked plate); carry/get/hold/grab/lift also pick up, without credit. The discovery happens at the
  meaningful moment: showing the picture to a person (it is then pinned on the sitting-room wall), arriving in the kitchen with the
  basket (only if picked up with "carry"), serving the meal to a person. "drop" returns the item.
- **invite** a sitting-room person: they follow the player's trail and the discovery counts when they walk into the music room.
  They dance if the radio is on, and walk home when the player leaves. While a guest is away, join/listen are refused.
- **Cross-room.** The harvest becomes meal ingredients; the dog watches the fish, and dances to the radio.
- "turn on/off" (also "turn the radio on") are phrasal verbs. The radio plays an original synthesised loop, quieter outside the room.

## Investigation and puzzles
A sign on the sealed front door (in English, from the children) asks for help and to find the notes.
- **First person.** `look` (also see/watch/count/check) or `read` walks to a good spot, plays a short gesture, then the camera
  moves to the protagonist's eyes (dolly-in with a soft fade). Arrows/WASD or dragging look around within limits; the wheel,
  +/- or on-screen buttons zoom. The player cannot walk; Esc, the back button, or typing a command returns to the room view.
  A bare `look` is about the nearest thing within 2 m; otherwise the protagonist looks at the room. `look` keeps its old
  discoveries (aquarium, sitting room).
- **Documents** (data, `src/data/puzzles.ts`) are short elementary-level English on paper. Every word can be tapped for a
  one-word Japanese gloss and its English sound; 🔊 reads the whole text aloud. There is never a full translation.
- **Journal** (📓 てちょう) lists documents read and the aquarium numbers once seen. It never records verbs and never solves
  a puzzle; rereading from it does not change the world.
- **Locks** are three-digit dials (`open`/`turn` the chest or safe). Click or type digits, arrows select/turn, Space pulls.
  A correct code opens at once; a wrong pull only rattles. No penalties, no attempt limits.
- **Chain** (clues may be found in any order, nothing can be lost or used up):
  front-door sign -> study note (the storage key) -> existing storage key opens the gallery closet -> closet note: numbers behind
  the fish, glass dirty -> `clean` the aquarium, `look` -> 5 1 8 opens the music-room chest -> chest note: three questions
  (What time is it? / How many red books are in the study? / How many chairs are in the sitting room?) -> 7 4 3 opens the
  dog-room safe -> Ken's letter about his mother's soup (see "Cursed inhabitants").
- Locks give no verb credit. Opening the stair gate is a hall discovery ("open"); the closet is a gallery one.

## Cursed inhabitants and survival horror (phase 1 built; phases 2-3 designed)
A monster lives in the mansion. Its power comes from a machine hidden in the house's architecture (phase 3). It changed the
grown-ups into a scarecrow, ghosts, a goldfish and a living portrait by hiding their memories. Their two children hid in the
sitting room, which the monster cannot enter, and wrote the notes. The player comes in, the front door slams and seals, and
the goal becomes: understand the people, restore them, and with their help break the curse. Fear stays mild: shadow, sound,
a slow creature with glowing eyes; no gore, no damage, no game over that loses progress.
Story beats: isolation (door seals) -> the curse (sign, old book) -> who they were (diary, letter, behaviour) -> restoration
-> cooperation -> the machine (phase 2-3) -> breaking it together (phase 3).

### People
| Who | Cursed form, where | Child (sitting room), clue | Restored ability |
|---|---|---|---|
| Gardener (father) | scarecrow, greenhouse | Hana (npc-a), `diary` in the dog room | cuts the cursed vines on the stair gate; heals the tomato plant |
| Chef (mother) | hungry ghost, kitchen | Ken (npc-b), `soup-letter` in the dog-room safe | gives the stairs key; household and monster advice |
| Musician, artist, scientist | ghost / portrait / goldfish | phase 2 (first floor) | distraction, diagram, machine |
The house dog is the gardener's dog, not a cursed person: it keeps every dog-room verb and is part of his restoration.
Rejected: the dog as the cursed gardener (restoring him would remove the dog and its eight discoveries).

Memory stages (data `src/data/inhabitants.ts`, logic `src/sim/inhabitants.ts`), shown only by behaviour, sound and short
Japanese whispers, never a meter. Stages are reached once and never lost.
- **Gardener.** 0: a still scarecrow, head down. 1 (recognises): his dog is brought into the greenhouse (`come`) within 3.2 m:
  the dog runs to him, whines and wags; the head lifts (`lift`). 2 (partial): a yellow flower blooms in the greenhouse
  (any time): the head turns to it (`turn`), a whisper 「……き、いろ……」. 3: `show` (or `give`) a picked **yellow** flower to the
  scarecrow while the dog is with him and stage >= 1 -> transformation. A red or blue flower: he looks, sighs (no stage).
  Without the dog: he trembles, 「……だれか……たりない……」. Flowers: `grow` a pot (sprout), `water` (bloom). The three pots
  always bloom red, blue, yellow (pot 0, 1, 2; `POT_COLORS`); "grow" fills the next empty pot, "water" blooms the next sprout.
  `pick` a flower (name the colour, select it, or the nearest: "pick the yellow flower"); it is carried (`carried: 'flower'`).
  A picked pot is empty again and can be regrown; `drop` puts a carried flower back in its pot. Nothing is used up.
- **Chef.** 0: a small translucent ghost floating by the stove: 「おなか……すいた……」. 1: the player cooks anything in the
  kitchen: she drifts over and sniffs (`sniff`). 2: she is served a dish that is not her soup: she tastes, 「……ちがう。でも、
  なつかしい……」 (`taste` then `sad`); the plate is dirty. 3: she is `serve`d (or `give`n) tomato-and-carrot soup -> transformation.
  The greenhouse grows tomatoes, carrots and **corn**; what is picked goes in the basket and to the kitchen; a dish is made of
  exactly the vegetables delivered since the last cook. Her soup is exactly tomato + carrot (`FAVORITE_SOUP`); with corn it is
  wrong, carrots alone are wrong. Japanese remarks name the dish (「トマトと にんじんの スープ」) so a student can see what they made.
  The tomato plant is withered (no fruit, 「しおれている……」) until the gardener is restored; he heals it (3 tomatoes).
- **Transformation** (4.5 s, `TRANSFORM_SECONDS`): the player steps back, light gathers, sparkles swirl, the form swaps at 60 %,
  a chime; the child's speech changes, the restored person says thank you in Japanese and takes their post in their room.
- **Allies.** `talk` (rotating lines from data), `come`/`follow` (they follow the player's trail like the dog), `stay`/`wait`
  (they stay). Left anywhere they stay there; after a catch they walk back to their post. They are never lost or blocked and the
  monster ignores them. Bringing a restored parent into the sitting room: their child runs to hug them (hearts).

### The way on (phase 1 goal)
The front door stays sealed (`open`: 「びくとも しない……。ふしぎな ちからで とじられている。」). The main staircase is behind a
gate at the foot of the grand staircase in the hall, covered in cursed vines. Opening it needs:
- the vines cut: `cut` (or pull/pick/clear) at the vines with the restored gardener within 4 m -> he cuts them. Alone: 「かたくて
  きれない……。すぐに のびてくる。」
- the stairs key (`puzzle.bigKey`): the restored chef gives it (she hid it from the monster).
`open` the gate (hall hidden discovery "open") -> chapter 1 ends: an end card (restored people, verbs found),
play continues; the stairs beyond stay closed for phase 2 (「上は まだ くらくて すすめない……」).
Dependency graph (any order where arrows allow): door sign / old book -> (A) study note -> storage key -> closet -> aquarium numbers
-> chest -> clock note -> safe -> Ken's letter. (B) diary -> `come` the dog -> greenhouse -> flowers -> gardener -> tomatoes
+ vines. (C) letter (or a guess) + tomatoes + carrots -> soup -> chef -> stairs key. Gate = vines (B) + key (C).

### Monster (data `src/data/monster.ts`, logic `src/sim/monster.ts`)
One monster with a physical position. It sleeps below the house (under the kitchen) and comes up only through the cellar door
in the service passage. It is never placed near the player. It routes through the doorway graph (open doors only, never the
sitting room) and around furniture inside rooms.
- **Wakes** the first time the storage key is taken, or after 240 s, whichever is first: a rumble and 「……どこかで、なにかが
  目を さました。」. First rest 20 s.
- **Cycle:** rest below (gentle 55-85 s) -> emerge -> patrol 2-3 rooms (never the sitting room) through the doorways,
  lingering and looking around in each -> back down. A patrol may pick the player's current room first (still walked to).
- **Senses.** Sight: same room (walls block it; it loses you round a corner), within range and view cone, player not hidden. Seen for
  `notice` seconds -> `alert` ("!", growl, `alertPause` reaction window) -> chase. Hearing: noises (`NOISE`, metres along
  walkable routes) make it `investigate` the spot. It is not omniscient: no sight through walls, no knowledge of hidden players.
- **Chase** at `chase` speed (gentle 1.9 m/s < walking 2.5). Out of sight for `lose` s -> `search` the last known place: walk
  there, look around, sniff the room's hiding places (sound + `sniff` clip, never finds an unseen hider) -> leave. The sitting
  room is safe: at its door it stops, growls, and gives up.
- **Seen hiding.** If it saw the player get into a place, `suspects` is set and a "!" shows; it walks to that place. Gentle: it
  sniffs and gives up. Normal: if the player is still inside when it arrives, it is a catch. Never unavoidable: the player
  can come out and run before it arrives.
- **Caught** (within `catchRadius`, not hidden): 2.5 s sequence (it reaches out, the screen dims, 「つかまった……！」), then the
  player wakes in the sitting room (`RESPAWN`): carried things return home, allies walk to their posts, the dog stops following.
  Nothing else changes: no lost progress, items, discoveries or clues. It goes back down and cannot chase for `graceAfterCatch`.
- **Typing in danger.** While the command box is focused, or a document/lock/look view is open, and threat >= 3, it moves at
  `typingSlow` x speed for at most `typingBudget` s per encounter (refilled after it leaves the player's area).
- **Difficulty** (こわさ setting and `?monster=off|gentle|normal`): off (never wakes), gentle (default), normal.
- **Graphics** (がしつ button and `?quality=chromebook|standard|high`, remembered per device): かるい (Chromebook, default) / ふつう / きれい.
  Same scene in every preset (resolution, shadow map size and filtering, particles, real lamp lights differ). An adaptive render
  scale protects 30 FPS (`?adaptive=0` turns it off).
- **Warnings that work without sound:** threat level 0-4 in the snapshot -> an on-screen indicator, a dark pulsing vignette
  when it is in the same area or chasing, the following dog growls 「ウゥ……！」 when it is next door; footsteps, a low drone
  and a heartbeat when chasing; 「……いったみたい。」 when it leaves the player's area while they are hidden.

### Verbs against the monster
- `hide` (also "hide in the closet"): the nearest usable hiding place in the area (or named/selected), walk to its entry, get in
  (`hide-in`/`crawl-under`/`climb-in`), then first person through the opening (data `src/data/hiding.ts`). Every area has one.
  While hidden: arrows/drag look within limits; `listen`, `wait`, `watch`, `look` work in place; other commands answer
  「いまは かくれているよ。」. Leave with Esc, the back button, or `come out` (get out, go out, exit, leave).
- `run`: 6 s of running (3.8 m/s, `running` in the snapshot), noisy. Typing it again extends it.
- `listen` with nothing to listen to here (not the sitting-room people, not the radio): a Japanese line about where it is
  (asleep, below, far, next door, here) plus a screen-direction arrow (effect `listen`). In the sitting room and music room
  the old discoveries stay first.
- `wait` / `stay` (no follower here): stand still quietly. `watch` while hidden: keep looking. `turn on` the radio: a loud noise
  that draws it to the music room (a distraction).

### Hiding places
Foyer: coat closet. Hall: display cabinet under the balcony. Gallery: curtained alcove and, once unlocked, the sock-king closet.
Service passage: linen cupboard. Study: under the desk. Sitting: behind the curtain.
Dog room: cupboard. Storage: wooden chest. Greenhouse: thick bush. Kitchen: pantry. Aquarium: locker. Music: instrument closet.
The hiding view renders the live room (and the rooms beyond its doorways) with an obstruction matching the place:
slats, a door gap, the desk's underside, a lid slit, curtain folds or leaves.

### Phases 2 and 3 (design; not built)
- **Phase 2, first floor** (footprint in `PLANNED`, around the balcony; nothing above the hall's void or the glass roof).
  Main staircase (gate in the hall) to the landing and balcony, with master bedroom (over the sitting room), child's
  bedroom (music book), guest bedroom (silver telescope), bathroom (dirty mirror: `clean` reveals a symbol), art studio (the
  living portrait: `draw` and `show` a picture of the family from colour/shape choices: "My son has a blue hat. My daughter
  has a red dress."), private archive (documents about the curse and the machine). Musician ghost: the music book, the music
  room, `play`/`sing` together -> restored; she can play to distract or slow the monster. Scientist goldfish (the one fish that
  behaves oddly): `clean`, `look`, research journal, show the telescope. Monster uses the stairs. Rooms get `floor: 1`.
- **Phase 3, basement** (footprint in `PLANNED`, under the main block): boiler room (under the kitchen), pump room (under the
  aquarium), workshop (under the service wing), laboratory (under the music salon), central chamber (under the hall: the
  machine). Reached by the cellar stairs from the service passage. Pipes, shafts and roots tie them to the rooms above. Each restored person works one part (plants, heat, resonance,
  symbols, controls); the player directs them in English and makes the final action. Sunlight returns; everyone leaves together.
- **Lighting for phases 2-3** (from the 2026-12-28 visual plan; add entries to `src/data/lighting.ts` when built): bedrooms soft,
  subdued moonlight; basement cold industrial light with supernatural accents; central chamber dramatic supernatural light.

### Testing
Unit (`npm test`): monster never enters the sitting room, only appears via the cellar door, hears and sees within its rules,
hiders are not found unless seen entering (per difficulty), chase loss, catch + respawn without progress loss, typing budget;
each restoration's correct and incorrect solutions, stages, alternative orders, flower and vegetable regrowth, no softlocks;
a headless chapter-1 playthrough. Functional browser specs cover hiding in/out, the hiding view, and the chapter end.

## Other commands
Every recognised verb must answer with something. Five cases: normal discovery / hidden discovery / executable for fun /
inappropriate or impossible / not a known word. No penalties, never "Invalid command".
Fun actions with their own animation (no discovery): dance, sing, fly (flap and hop), run, walk, jog, look, think,
wait, stand, turn, jump (elsewhere), lift (struggle with box), kick/hit (box: hurts foot), swim (mime + remark), hide, crawl, read/study mime.
Remarks come from data: most specific first (verb+object, verb+room, verb, object class, general), several variants rotating.
Required: swim 「ここには水がないよ。」 / eat box 「木の箱は食べられないよ！」 / talk box 「返事があるわけないよね……。」 /
kick or hit dog or person: refuse, 「犬をけるなんて、かわいそうだ。」 / lift box struggle / get far key stretch.
Unknown word: 「その英語はわからないな……。」; Japanese typed: 「英語で入力してね（半角）」.
Remarks must not give away the English answer.

## Language
All UI, dialogue and remarks in Japanese at elementary level: short, kana-heavy, furigana (<ruby>) on kanji above about grade 3.
English only in commands, discovered verbs, noun labels and the lookup.
Lookup panel (じしょ): type one Japanese verb, get English verb(s). Exact or close prefix matches, few results, no browsing the
whole list, no sentences, nothing about the room.

## Technical
TypeScript, Vite, three.js. No other runtime deps, no network requests, no CDN, no webfonts, no asset files:
geometry from primitives and canvas-generated textures (floors, wallpaper; the doorway plaques use the system emoji font),
sound from WebAudio. Target 1366x768 school Chromebooks (Intel N100, 4 GB): pixel ratio capped at 1,
under ~120 draw calls and ~60k triangles per view, at most one shadow light with a small map or blob shadows, no post-processing.
Fixed-timestep simulation separate from rendering, so it is testable without WebGL. Architecture is batched per material per
room (walls as merged quads with world-space UVs, details instanced); mouldings, frames and chandeliers are drawn only for the
active room; only furniture and the player cast shadows. Routing is a graph search over doorways plus a small grid search
inside a room, string-pulled, shared by the player's approaches, the dog, guests, allies and the monster.

Layers (separate modules): command parsing, target selection, eligibility, approach positioning, character animation,
object state, NPC/dog reactions, discovery registry (normal and hidden), contextual remarks. Rooms, objects, capabilities
(sittable, movable, climbable, collectible, feedable, pettable, talkable, follower, openable), discoveries and remarks are data; actions are shared and keyed by verb.
One parameterised humanoid rig for protagonist and NPCs with named poses/clips.

## Not in the prototype
Combat, health, timers, scores, inventory UI, procedural content, multiplayer, AI dialogue, command loops, elaborate art.
