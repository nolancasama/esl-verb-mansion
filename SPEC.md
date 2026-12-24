# Verb Mansion - prototype spec

A 3D adventure for Japanese elementary EFL students. The player walks through a
small mansion, looks at what is there, recalls an English verb, types it, and
watches the protagonist do it. The room is the vocabulary clue: the game never
lists or suggests verbs. The player should think 「この英語を入力したら、何が起こるんだろう？」.

Rough prototype: prove the discovery gameplay. Plain low-poly primitives are
fine. Behaviour, readable animation and funny reactions matter more than looks.

## World
One continuous layout: a hallway running along X with eight rooms, each joined by a real doorway.
North side, west to east: study, sitting, dog, storage. South side: greenhouse, kitchen, aquarium, music
(door centres x -8, 0, 8, 16 on both sides). The camera always looks north; a south room's far wall holds its door,
and its near wall is cut low. Doors swing open automatically as the player approaches. All rooms are open from the start.
The player physically walks between rooms. A small locked closet door sits in the hallway, and the locked front door
(the goal) is in the hallway's north wall at its west end. A big clock on the same wall is stopped at 7:00.
Fixed elevated angled camera per area, looking north, easing between areas; no
manual control. The wall between the camera and the active room is cut away (low)
so it never hides the player. Only the active area (plus the neighbour during a transition) is drawn.
Room state (box position, dog location, key, opened door, seats, and the newer rooms' state: notebook, picture, tank dirt,
harvest, radio, meal, carried item, invited guest, documents read, clues, opened locks, big key) persists while
the page is open. Nothing is saved across reloads.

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
the counter. Never reveal how many exist. The hallway has no normal counter (hide it).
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
| Hallway | - | open (locked door, with the key) |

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
- In the hallway, "open" on the small locked door without the key: rattles, 「カギがかかっている。」. With the key: it opens on a tiny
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

## Investigation and puzzles (puzzle first, horror later)
The goal: the front door is locked; a sign on it says (in English) you need the big key and should find the notes.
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
  front-door sign -> study note (the storage key) -> existing storage key opens the hallway closet -> closet note: numbers behind
  the fish, glass dirty -> `clean` the aquarium, `look` -> 5 1 8 opens the music-room chest -> chest note: three questions
  (What time is it? / How many red books are in the study? / How many chairs are in the sitting room?) -> 7 4 3 opens the
  dog-room safe -> `get` the big key -> `open` the front door -> escape ending (verb count shown; play continues).
- Opening the front door is a hallway discovery. Locks and the big key give no verb credit.
- **Later phases (design only, not built):** a hungry ghost that needs a served meal; the dog fetching a ball from under
  furniture; a slow monster with simple states (wander, listen, chase) countered by verbs (hide, run, be quiet, turn off the
  light). Fear stays mild: sound and shadow, no gore, no game over that loses progress.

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
geometry from primitives, sound from WebAudio. Target 1366x768 school Chromebooks (Intel N100, 4 GB): pixel ratio capped at 1,
under ~120 draw calls and ~60k triangles per view, at most one shadow light with a small map or blob shadows, no post-processing.
Fixed-timestep simulation separate from rendering, so it is testable without WebGL.

Layers (separate modules): command parsing, target selection, eligibility, approach positioning, character animation,
object state, NPC/dog reactions, discovery registry (normal and hidden), contextual remarks. Rooms, objects, capabilities
(sittable, movable, climbable, collectible, feedable, pettable, talkable, follower, openable), discoveries and remarks are data; actions are shared and keyed by verb.
One parameterised humanoid rig for protagonist and NPCs with named poses/clips.

## Not in the prototype
Story beyond the escape goal, combat, health, timers, scores, inventory UI, procedural content, multiplayer, AI dialogue, command loops, elaborate art.
