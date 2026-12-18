---
name: Witch Adventure Build
overview: Build the witch adventure as a desktop browser story in HTML, CSS, and JavaScript, with a dark storybook presentation, then add a small Node app so a hard clear can unlock email recovery and further adventures.
todos:
  - id: theme-shell
    content: Add the night storybook theme, smoke transitions, scene shell, and hearts/name/XP HUD
    status: completed
  - id: router-state
    content: Add the scene router, run state, difficulty config, and death back to the cliff
    status: completed
  - id: landing-challenges
    content: Build landing plus cliff, fall, gather, apparitions, maze, altar, regain, and strike on normal
    status: completed
  - id: epilogue-copy
    content: Play the victory prose and hold the player at the ledger until an adventurer is created
    status: completed
  - id: server-auth
    content: Add the Node API, SQLite, argon2id sessions, signup, and login
    status: completed
  - id: hard-mode
    content: Add hard difficulty and send a new adventurer straight into the harder run
    status: completed
  - id: recovery-hub
    content: After a hard clear, unlock verified email recovery and the further-adventures hub
    status: completed
  - id: playthrough
    content: Play normal and hard in the browser, including failure, signup, recovery, and refresh
    status: pending
isProject: false
---

# Witch Adventure

The game is one dark story told as full-screen scenes. HTML, CSS, and JavaScript run every challenge. A small Node server exists only for the adventurer: created after the first clear, able to add a recovery email and open further adventures only after a hard clear.

Death during a challenge returns the player to the top of the cliff with full health. The landing puzzle is the entrance, not a penalty on every death. Hearts are damaged only by the gunman. Every other challenge is pass or fail for the whole run.

XP is not specified in [docs/Adventure Witch Game.md](docs/Adventure Witch Game.md). Each cleared scene will award a fixed amount, shown under the hearts and saved with the adventurer. Nothing spends it yet.

## Look and feel

Candlelit gothic storybook. The prose is the picture: no character sprites, no game chrome, no dashboard. The screen is a night interior. Type, smoke, and a few colored lights do the work.

Tokens in [css/theme.css](css/theme.css):

- Night: `#0c0a09` background, `#1a1410` raised stone, `#e7dcc4` parchment text, `#8a7e6a` quiet secondary text
- Danger: `#8f1d2c` hearts and the red script, `#e23b3b` for the three strike flashes
- Witch: `#173024` miasma shadow, `#b6f27a` used once, for her eyes in the altar scene
- Spirits: `#f0d78c` only after she dies
- Type: IM Fell English for the story and the HUD, same face at very large sizes for countdown numbers and the red target numeral. Small caps for the name above the hearts
- Column: story text centered, about 38rem wide, loose line height. Challenges use the full viewport
- HUD, fixed bottom-left on every play scene: small-caps name (`You` until signup), two hearts, XP beneath

Motion, in CSS, decorative only so `prefers-reduced-motion` can shorten it without changing the timers:

- Landing: after the final italic letter, each glyph rises, blurs, and fades, then the smoke line appears
- Between scenes: a smoke veil (layered radial gradients) for about two seconds, matching “a cloud of smoke engulfs you”
- A lit dodge box glows ember-red. A lost heart empties. A wrong click darkens for an instant
- Ending: pale gold motes drift upward and fade

The signup, login, and adventure hub use the same night and the same type. They look like a ledger in the cave, not a settings page. Fields are underlined, not boxed in blue.

Desktop with a keyboard is the target. Below about 900px, a single parchment line says this path needs a keyboard. The dodge and the fall are not rewritten for touch.

## Client shape

Plain JavaScript ES modules, no UI framework and no TypeScript. Vite only serves and bundles them. Story sentences live in [js/copy.js](js/copy.js), taken from the design doc. Tunable numbers live in [js/difficulty.js](js/difficulty.js) as `normal` and `hard`.

```text
index.html
css/theme.css
css/scenes.css
js/main.js            boots the router and HUD
js/game.js            run state, scene change, death
js/hud.js
js/difficulty.js
js/copy.js
js/words.js           original word lists
js/scenes/landing.js
js/scenes/cliff.js
js/scenes/fall.js
js/scenes/gather.js
js/scenes/apparitions.js
js/scenes/maze.js
js/scenes/altar.js
js/scenes/regain.js
js/scenes/strike.js
js/scenes/epilogue.js
js/scenes/ledger.js   signup, login, email, hub
server/               Node API, added with signup
```

A scene exports `mount(root, ctx)` and `unmount()`. `ctx` provides health, xp, difficulty, the adventurer name, `go(sceneId)`, and `die()`. Input uses `performance.now()` on `keydown` and `pointerdown`. `requestAnimationFrame` drives the falling numbers. `setTimeout` is only the “window missed” alarm.

```mermaid
flowchart LR
  landing --> cliff
  cliff --> fall
  fall --> gather
  gather --> apparitions
  apparitions --> maze
  maze --> altar
  altar --> regain
  regain --> strike
  strike --> epilogue
  epilogue --> ledger
  ledger --> hardRun
  hardRun --> hub
```

## Scenes

**Landing.** The paragraph from the doc, with the italic letters a, c, c, e, p, t as separate spans in that order. A click in the wrong order resets the sequence. The final t evaporates the paragraph into: “A cloud of smoke engulfs you… Time and space warp about you.” After a few seconds, the cliff.

**Cliff.** Four faint stone boxes: top, bottom, left, right. The lit box is the incoming shot. W jumps a shot at the feet, S ducks a shot at the head, A dodges the right, D dodges the left. Windows: 400, 350, 300, 250, 200, 185, 175 ms. Two hearts; each miss removes one; the second miss kills. The gunman’s line from the doc sits in the center in a quieter size than the boxes.

**Fall.** Velocity starts at 90 ft/s, shown on the right. Six branches. Each branch runs a central number from 100 down to 0 in about 900 ms. Spacebar earlier in that drop removes less speed; a press as the number nears 0 removes about 18 ft/s. Letting the number hit 0 misses the branch and adds 15 ft/s. After the last branch, more than 30 ft/s kills. One miss can still be survived if the other grabs are close.

**Gather.** Numerals 1–20 scatter across the cave. The target numeral sits at the bottom in large red type. Eight correct clicks in 60 seconds. Every correct click reshuffles the positions. A wrong click does not count. Running out of time kills.

**Apparitions.** Three rounds. Ten words appear in a column, hold long enough to read, vanish, then return shuffled. Click them in the original top-to-bottom order. A wrong word kills.

**Maze.** Words of 5–12 letters, one at a time. Numerals 5–12 along the bottom. Twelve correct lengths in 60 seconds. A wrong length does not count.

**Altar.** Story only, using the possession text from the doc. Witch-green eyes in that one scene. A short hold, then the memory trial. No timer puzzle on this screen.

**Regain.** Six rounds, display then hide, then pick the memorized words out of the larger set. Pairs follow the doc’s examples and land on the written ending: 5 of 20, 7 of 22, 9 of 24, 11 of 28, 13 of 32, 15 of 36. A wrong word kills. Order of selection does not matter; the set does.

**Strike.** The screen flashes red three times. Click within 0.25 s, then 0.20 s, then 0.18 s. A missed flash kills. The victory prose follows, including the spirits in gold.

**Epilogue.** First clear uses the “Well done, hero” text and opens the ledger. Creating the adventurer is the only way forward, matching the doc: leaving means saving the princess again for another chance.

## Hard mode

Same scenes, `difficulty.hard`:

- Cliff windows 280, 240, 200, 170, 145, 130, 120 ms, and one heart
- Fall starts at 110 ft/s and each branch counts down in about 700 ms; 30 ft/s is still the limit
- Gather: ten correct in 45 s
- Apparitions: twelve words, four rounds
- Maze: sixteen words in 45 s
- Regain: the same pairs, shown for less time
- Strike: 0.18 s, 0.15 s, 0.12 s

After signup the player is sent straight into hard mode, as the doc’s last paragraph does. The extra-adventure hub waits until that clear.

## Account app

[server/src/index.js](server/src/index.js) is a small Node HTTP API with SQLite and argon2id. Vite proxies `/api` in development. The schema is ordinary SQL so it can move to Postgres later if one server is no longer enough.

- `adventurers`: unique name, passcode hash, xp, `normal_cleared_at`, `hard_cleared_at`, recovery email, `recovery_email_verified_at`
- `sessions`: hashed token, httpOnly cookie
- `recovery_tokens`: verify or reset, single use, expiring
- `progress`: adventure id, difficulty, cleared time

Routes:

- `POST /api/adventurers` after the first clear, with name and passcode, then a session cookie
- `POST /api/login` with name and passcode
- `POST /api/runs/hard-clear` sets the flag and xp
- `GET /api/adventures` returns later adventures only when that flag is set
- `POST /api/recovery/email` only if hard is cleared; sends a verify link
- `POST /api/recovery/forgot` sends a reset link only when the email is verified. Otherwise the response is the story line: that adventurer is dead. The same sentence is used when the name is unknown

Names are 3–24 letters. Passcodes are at least 8 characters, with no complexity theater. Dev mail prints the link in the server log. Resend sends it once `RESEND_API_KEY` and a from-address are set.

The client trusts a hard clear for this story. The server still requires a session and will only open email and the hub after it has stored the flag.

Further adventures are entries in a catalog the hub renders. The witch adventure is the only playable one. A second entry can appear after the hard clear as a closed path with a single line that the way is not open yet, so the unlock exists and a later adventure can be a new scene module.

## Build order

1. Theme, full-screen shell, smoke transition, HUD.
2. Router, run state, death back to the cliff.
3. Landing, then each challenge in story order, against `normal`.
4. Epilogue copy.
5. Server, signup, and login, then wire the first clear to account creation.
6. Hard config and the immediate replay.
7. Email verify, passcode reset, and the adventure hub.
8. Play both difficulties in the browser: wrong inputs, timeouts, death, signup, hard clear, verify, reset, and a refresh mid-scene. A refresh resumes the current challenge from the start of that scene; death clears the run.