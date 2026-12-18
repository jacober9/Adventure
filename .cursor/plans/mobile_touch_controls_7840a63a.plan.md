---
name: Mobile Touch Controls
overview: "Add phone play to the existing keyboard adventure: taps for clicks, a flick stick on the cliff, a Grab button on the fall, and a per-challenge touch difficulty override that leaves the keyboard numbers alone."
todos:
  - id: input-mode-difficulty
    content: Detect keyboard vs touch, and resolve each challenge from a keyboard block plus a touch override
    status: completed
  - id: touch-layout
    content: Remove the keyboard wall and fit the storybook to a phone, including safe areas and the soft keyboard
    status: completed
  - id: cliff-joystick
    content: Add a four-direction flick stick on the cliff that feeds the existing dodge timer
    status: completed
  - id: fall-grab
    content: Add a Grab button on the fall that feeds the existing branch timer
    status: completed
  - id: touch-targets
    content: Enlarge tap targets in touch mode without adding a second listener beside click
    status: completed
  - id: mobile-playthrough
    content: Play a touch run and confirm a touch-only number change leaves the keyboard game alone
    status: completed
isProject: false
---

# Mobile Touch Controls

The keyboard adventure is already built. Phone play uses the same scene modules, the same `mount(root, ctx)` / `unmount()` contract, and the same `normal` / `hard` names stored in `sessionStorage` under `witch.run` and sent to the server. Touch is a control scheme. It is not a new account difficulty.

## Where the current code must stay intact

Scenes already read a flat block: `ctx.difficulty.cliff`, `.fall`, `.gather`, `.apparitions`, `.maze`, `.regain`, `.strike`. [js/game.js](js/game.js) builds that block in one place, `config()`, and passes it on the context from `makeContext`. `startRun` fills health from `config().hearts`. `load()` also reads `difficulty[saved.difficulty].hearts` directly when it clamps a resumed run. The dev query `?difficulty=hard` checks `difficulty[level]` and then sets `difficultyName`.

So the top-level keys stay `normal` and `hard`. Each value becomes `{ keyboard, touch }`. `config()` is the only object scenes see, and it returns the resolved flat block, the same shape they read today. `load()` clamps hearts through that same resolver. A snapshot that has no `inputMode` still loads. The URL check keeps working because `normal` and `hard` are still the keys.

`hardClearApi` sends only XP. `inputMode` stays on the client. Adding it to `state` is safe: [js/dev/skip-button.js](js/dev/skip-button.js) reads `difficultyName` and `sceneId` from `getState()`, not the whole object.

## Difficulty split

[js/difficulty.js](js/difficulty.js) gains a resolver and nests the numbers that already live there. Current keyboard values move under `keyboard` unchanged, including 3 hearts on normal and 1 on hard.

```js
normal: {
  keyboard: { hearts, cliff, fall, gather, apparitions, maze, regain, strike },
  touch: {},
}
```

`resolveDifficulty(name, inputMode)` returns `keyboard` as-is. For touch it copies that object and replaces only the challenge entries listed under `touch`. An array such as `windows` or `pairs` is replaced whole. A missing challenge keeps the keyboard numbers. Hearts may be overridden and start equal.

Scenes keep reading `ctx.difficulty.cliff.windows` and `ctx.difficulty.fall.countdownMs`. They do not pick timers from `ctx.inputMode`. A later balance change is `normal.touch.cliff = { windows: [...] }` and, if needed, the same on `hard`. Reload with `?input=touch` and `?input=keyboard`. No scene file changes in that pass.

Likely first knobs, after a real play:

- Cliff `windows`, because a flick travels farther than a key
- Fall `countdownMs`, because a thumb on Grab is a different reach than the spacebar
- Gather and maze seconds, because a finger misses a moving numeral more often than a cursor
- Apparition and regain `showMsPerWord` and list sizes, because a short screen crowds the words
- Strike `windows`, which may need no change

## Input mode, fixed for the run

[js/input-mode.js](js/input-mode.js) chooses `keyboard` or `touch` once, synchronously, before [js/game.js](js/game.js) `boot()` reaches the recovery branch. That branch calls `history.replaceState` and wipes the query string, so `?input=` has to be read first.

- `?input=touch` or `?input=keyboard` forces the mode, including in production, so a desktop can show the stick and a phone can force the keys
- otherwise `(pointer: coarse)` means touch. That is the primary pointer, so a touchscreen laptop whose primary pointer is a mouse keeps the keyboard game
- viewport width does not choose the mode. Removing the 899px wall must not turn a narrow desktop window into touch difficulty

`boot()` stores the mode on `state`, `makeContext` sets `ctx.inputMode` and `ctx.difficulty` from the resolver, and `save()` writes `inputMode` next to `difficulty`, `scene`, `health`, and `runXp`. On refresh, a saved mode wins over detection. An explicit `?input=` wins over the snapshot, so testing stays possible. A resumed scene keeps the windows it started with.

`main.js` adds the class `input-touch` on `document.documentElement` as soon as the mode is known, before `boot()` paints the first scene.

## Controls

Only the cliff and the fall need a new control. Both already close over an `active` press handler inside `run()`. The new control calls that same function. It does not export press, and it does not listen on `window`.

Listeners go through `lc.on` from [js/scene-kit.js](js/scene-kit.js), so `unmount()` → `dispose()` aborts them with the keydown listener. `preventDefault` on the control is enough to stop scroll. Do not `stopPropagation`: [js/audio.js](js/audio.js) unlocks on a window `pointerdown`, and that listener has to hear the flick.

**Dodge stick, cliff only.** [js/touch/joystick.js](js/touch/joystick.js) is a base and a knob in a bottom band, right side, clear of `#hud` (bottom-left, `pointer-events: none` except the name). One `pointerId`. Inside a dead zone the stick is armed. Leaving the dead zone picks the stronger axis and fires once. It does not repeat while held. Returning to the dead zone arms the next shot. The stick reports `up` | `down` | `left` | `right`. [js/scenes/cliff.js](js/scenes/cliff.js) maps those onto the letters it already uses in `KEY_FOR`:

- up → `w`, a shot at the feet (bottom box)
- down → `s`, a shot at the head (top box)
- left → `a`, a shot from the right
- right → `d`, a shot from the left

The player flicks away from the lit edge. The callback is `active?.press(key, performance.now())`, beside the existing `lc.on(window, 'keydown')`. Presses between shots no-op, as an early key already does. The keyboard listener stays, so keys still answer. The W A S D text is the `.cliff-key` span cliff.js appends. Hide it with CSS under `.input-touch`. Leave the boxes. They are the cue.

The stick sits in a band the arena reserves. Today `.cliff-bottom` is `bottom: 5%` and height `5rem`, `.cliff-gunman` is at `top: 80%`, and `.gunman` is at `top: 45%`. Under `.input-touch`, lift the bottom box and the gunman caption by the band height so the stick does not cover the cue. Dev skip buttons stay fixed at the top corners and do not share that band.

**Grab, fall only.** A `type="button"` labeled Grab. `pointerdown` calls `active?.press(performance.now())`. There is no click handler, so the tap is counted once. `pointerup` does not count. The spacebar listener in [js/scenes/fall.js](js/scenes/fall.js) stays, including its `preventDefault`, so Space cannot also activate a focused button.

The countdown is the huge number in `.fall-middle`. `.fall-speed` is on the right, `.fall-pips` are centered at `bottom: 2.5rem`, and `.fall-note` (“Spacebar”) sits under the number. On touch, do not append `.fall-note`. Put Grab in the bottom band and lift `.fall-pips` above it, so the button does not cover the countdown or the speed.

## Taps that already exist

These listeners already run on a tap. Leave them. A second `pointerdown` next to `click` would run the action twice.

- Landing accept letters, the return links, Continue in `readPages`, the epilogue, the ledger, and the hub use `lc.on(..., 'click')`. `readPages` also listens for Enter, focuses the button with `preventScroll`, and ignores input for 450ms. Keep that. Hide `.page-hint` (“or press Enter”) under `.input-touch`.
- Gather, the maze, apparitions, and regain listen for `pointerdown` and ignore `event.button !== 0`. A finger is button 0. Strike listens on `window` the same way, only while that scene is mounted. The stick and Grab are not in the document then, so they cannot trip a strike.

Copy wording follows the mode only where the current sentence names a key or the mouse. [js/copy.js](js/copy.js) `cliff(config, hearts)` gains an optional mode and, on touch, the second rule says to flick away from the flash. `fall(config)` on touch says to tap Grab as the number nears 0. `strike(config)` on touch says to tap when the screen flashes, in place of “click the mouse button.” Gather, maze, apparitions, and regain already say “click,” which is what a tap does there. Story paragraphs stay as they are. The numbers inside the rules still come from the resolved block. Call sites pass `ctx.inputMode`.

## Layout

Stylesheets are `<link>` tags in [index.html](index.html). Add [css/touch.css](css/touch.css) the same way. It will not load if it is only a new file. Scope every phone rule under `html.input-touch` so [css/challenges.css](css/challenges.css) and [css/scenes.css](css/scenes.css) stay the keyboard presentation.

- Remove `#keyboard-note` and the `@media (max-width: 899px)` block in [css/scenes.css](css/scenes.css) that covers the game
- `viewport-fit=cover` on the existing viewport meta. Pad the HUD and the control band with `safe-area-inset`
- `#app` is already `position: fixed; inset: 0; overflow: hidden`. Leave that. A scrolling page would move the arenas. `touch-action: none` on `.cliff-arena` and `.fall-arena` only. `manipulation` on ordinary buttons
- Maze lengths are one nowrap row (`.maze-numbers`). Let that row wrap below 900px for both modes, so a narrow keyboard window still fits. Larger tap padding is touch-only
- Gather numerals, ghost words, and regain words get at least 44px of block size under `.input-touch`. Landing `.letter` elements are inline `<em>` in the sentence, including the two separate `c`s. Give them a little padding, not a box large enough to cover the next letter
- `.ghost-column` is a centered absolute stack. `.regain-grid` is `repeat(auto-fit, minmax(9rem, 1fr))`, also centered and absolute. Under touch, cap their height and scroll inside the column or grid. The wisp animations stay on the words. The page does not scroll
- HUD: [js/hud.js](js/hud.js) opens the name menu on `mouseenter` and closes it 120ms after `mouseleave`. A tap synthesizes both, so the menu shuts before the next tap can hit an item. In touch mode, ignore those hover listeners and toggle `.is-open` on the name button’s click. Keyboard mode keeps the hover behavior, with no extra click toggle
- Ledger and hub inputs inherit the body’s 18px through `font: inherit`, which is already above the iOS zoom threshold. Leave the size. [js/scenes/ledger.js](js/scenes/ledger.js) focuses fields with `preventScroll: true`. On touch, allow the scroll so the caret can sit above the soft keyboard. The scrolling element is the story column, not `#app`

## Build order

1. Resolver and `{ keyboard, touch }` in [js/difficulty.js](js/difficulty.js), with empty touch objects. Point `config()`, the initial hearts, and `load()` at the resolver. Store `inputMode` on the run and in `witch.run`. Read `?input=` before `boot()` strips the query.
2. `input-touch` class, the new stylesheet link, safe areas, and removal of the keyboard wall.
3. Cliff stick, then Grab, each calling the closed-over `active.press` through `lc.on`.
4. Touch sentences in `cliff`, `fall`, and `strike` only.
5. Touch-only hit areas, maze wrap at narrow widths, the tap-to-open HUD, and ledger scroll above the keyboard.
6. With `?input=touch`: tap the accept letters in order, flick all four directions, grab near 0, and tap through gather, the apparitions, the maze, regain, and the strike. Then set one `touch.cliff.windows` value, confirm the stick run uses it, and confirm `?input=keyboard` still uses the keyboard windows. Confirm a snapshot without `inputMode` still resumes.
