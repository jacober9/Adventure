# **Adventurers Guild — Transition Script & Hub Design**

Interactive Narrative Flow, Diegetic Hub Architecture, and Systems Design

# **Part 1: Transition Dialogue Script (End of Save the Princess → Guild Registration)**

## **Transition: Out of the Cave**

The princess’s gaze shows wonder seeing the spirits rejoice in freedom. As the last of the glowing spirits fades through the stone above you she turns her head to you. “I don’t know how you found me… but, I owe you my life”. “I… I…” Her eyes go foggy and close and she goes limp. Being the great adventurer you are, you decide to loot the witch before anything else. Finding a ring with a red gem embedded. In a pocket of her robe you find a black orb that burns your hand when you touch it causing you to flinch back. Ripping off a strip of cloth from the witches robe you wrap the orb and collect it. 

**To Bosmere**

Now glancing at the princess you decide the best course is to get her to some place that can offer help. You lift her over your shoulder and begin your trek out of the cave.  
After an hour of wandering through the woods you hear voices and the sound of wheels rolling over rough ground and clomping of something large. Pushing through the trees you come into view of a dirt road and coming towards you a wagon full of hay being pulled by a large workhorse. You make what you hope is a reassuring gesture with your hands followed by a plea for help, requesting a ride to the nearest town(the princess is light but carrying her for so long is taking its toll).

**Adventurers Guild**

Entering the town the farmer tells you that the adventurers guild should have a healer who can help the lady. The princess hasn’t shown any signs of waking up so after the farmer stops the wagon in front of the Guild you load the princess into a Princess carry(you don’t want people in the guild to see you carrying a princess over your shoulder).

## **Scene: The Adventurers' Guild Hall**

You shoulder open the heavy oak door, stepping inside with the unconscious princess draped across your arms. A warm wave of woodsmoke, spilled ale, and old parchment greets you. A handful of early risers glance up from the long wooden tables lining the hall—their mugs freezing halfway to their mouths as they take in the sight of a dirt-streaked stranger carrying a torn-cloaked noblewoman straight into the guild.

Behind the polished front counter, a woman with neatly pinned chestnut hair and a stack of ledgers looks up. A glowing crystal orb rests beside her inkwell.

The moment her eyes land on the princess's face, the quill snaps cleanly out of her fingers.

"By the saints—is that—?\!" She is already rounding the counter before the sentence finishes, knocking a stool sideways in her rush. "Put her down—no, wait, don't put her on the floor\! Look how pale she is\!"

She reaches for the princess's wrist, checks her pulse with frantic efficiency, and immediately shoots a sharp look at a wide-eyed tavern hand standing near the bar.

"Garret\! Run down the lane and fetch Brother Tomas the healer—tell him to bring his satchel and move his boots\! Now\!"

The boy bolts out the door. The registrar turns back to you, already gesturing toward the timber staircase tucked along the far wall. "I'm Maren, guild registrar here in Bosmere. Bring her up—quickly\! There's a spare room on the upper floor."

## **Scene: The Upper Floor**

You follow Maren up the creaking wooden steps and down a short hallway to a quiet, sun-lit room. She throws open the door and pulls back the quilt on a narrow bed. You gently lay the princess down, her breathing shallow but steady.

Maren tucks the blanket up to her chin, brushing a tangled lock of hair from her forehead with a quiet, worried sigh. "She'll be safe up here until Tomas arrives. You did well getting her out of wherever she was."

Downstairs, the front door slams open and hurried footsteps echo across the floorboards. "Maren? Where is she?"

"Up here, Tomas\!" Maren calls out, stepping into the doorway to wave the older healer inside with his leather satchel. Once he settles beside the bed and begins muttering over the princess, Maren touches your elbow lightly. "Let's give him room to work. Come on back downstairs—you've got some explaining to do."

## **Scene: Registration & The Identify Orb**

Back in the main hall, Maren crosses behind her counter, straightens the fallen stool, and pulls a fresh sheet of parchment across the desk. Her eyes flick over you from head to toe—taking in the dust, the dried blood, and the dark strip of cloth wrapped tightly around something bulging in your pocket.

"A witch's cave outside Bosmere… and a fainted princess carried straight through my front door," she mutters, dipping her quill into the inkwell. "I don't recognize you, stranger. Before that healer comes back down with news, tell me—are you already registered with the Guild?"

**\[UI Prompt: Registration Form\]**  
A pop-up form appears with fields for **Adventurer Name** and **Password** plus a **Register** button.  
Once submitted, the *You* label above the bottom-left hearts health bar switches to the player's chosen Adventurer Name.

Maren scratches your new name into the ledger with a crisp flourish, stamps the bottom corner with red wax, and slides the ledger aside.

"Welcome to the Adventurers' Guild," she says, gesturing toward the smooth glass sphere resting beside her inkwell. "One last step before you go anywhere. Place your hand on the Identify Orb. It'll read your performance from the witch's cave and record your starting adventurer stats—and your rank."

**\[Interactive Prompt: Crystal Orb\]**  
Clicking the **Crystal Orb** on the desk brings up the player's **Identity / Stat Display**, showing performance metrics from the Witch challenge (Reaction Speed, Timing, Visual Scanning, Memory, Processing Speed) and their starting Adventurer Rank.

The orb hums faintly as you pull your hand away, its glow settling back into a calm, milky blue.

"Everything's on the books now," Maren says with a faint smile. "The **Quest Board** is on the wall to your left—that's where you'll find active contracts once you're ready to work. If you need to sort through your gear or equip anything you pull out of a dungeon—including whatever you wrapped up in your pocket—claim an open **table** in the hall. And when you've got coin to spend, head out the **front door** to the street—the blacksmith, enchanter, and apothecary are right next door."

She picks up her quill and dips it back into the ink. "Good hunting, adventurer."

# **Part 2: Guild Hub UI & Interactive Layout**

The Guild Hub operates as an intuitive central game menu integrated directly into a diegetic fantasy environment. Rather than utilizing standard detached UI navigation, world objects serve as portals to specific game loops.

| Hub Area | Interactive Element | Target Menu / Function | Description & Utility |
| :---- | :---- | :---- | :---- |
| **Interior** | Registrar Desk & Crystal Orb | Identity / Stat Screen | Maps cognitive performance to RPG attributes; tracks progressive growth and Adventurer Rank (F → S). |
| **Interior** | Quest Board | Quest Selection Board | Displays main narrative escorts (Lithenia) and replayable dungeon contracts with unlocked difficulty tiers. |
| **Interior** | Guild Hall Table | Inventory & Equipment | Dedicated zone to review gathered materials, equip weapons/armor, and slot enhancements. |
| **Interior** | Front Doorway | Area Transition | Seamlessly shifts camera and focus from the Guild Hall interior to the exterior Town Street. |
| **Exterior** | Blacksmith | Weapons & Armor Shop | Purchase gear mitigating cycle counts and heart depletion. |
| **Exterior** | Enchantments | Enchantment Workshop | Acquire passive traits and specialized modifiers to aid quest survival. |
| **Exterior** | Potions | Apothecary | Stock up on single-use recovery consumables and utility draughts. |

# **Part 3: Core Game Operation & Progression Loop**

## **1\. Play-First Entrance Funnel**

* **Zero Barrier Intro:** The Adventure Witch Game acts as the interactive entrance to the Adventurers' Guild.  
* **Delayed Registration:** Players complete the entire initial encounter before encountering account friction, creating high investment prior to requesting an Adventurer Name and Password.

## **2\. Quest Difficulty Tiers**

Every quest supports layered replayability through three standard tiers, each altering speed, window precision, and enemy pacing:

* **Normal:** The baseline entry point; accessible while retaining challenge headroom.  
* **Hard:** Heightened execution speeds and compressed reaction windows.  
* **Nightmare:** Punishing cycle requirements where unmitigated mistakes prove lethal.  
* Difficulties are unlocked in order(you cant do hard until you have done normal, can’t do nightmare before completing on hard)

## **3\. Gear & Economy Design**

Gear provides progression leverage to alleviate frustration on punishing difficulties without bypassing foundational cognitive requirements:

* **Weapons (Swords):** Reduce the total mini-game action cycles required to defeat an enemy or neutralize a hazard (e.g., cleaving through heavy armor in fewer rounds).  
* **Armor:** Provides resilience by reducing failed-action penalties from full-heart losses down to fractional heart damage.  
* **Economy Engine:** Quests drop baseline currency alongside raw materials; materials can be sold for supplemental gold to fund gear purchases and consumable restocks.

## **4\. Adventurer Points & Rank-Up Challenges (F → S)**

Advancement through the Guild hierarchy utilizes a strict dual-track progression model:

* **Guild Points Accumulation:** Completing contracts earns Adventurer Points that fill the rank threshold bar toward the next tier (from F-Rank up to S-Rank).  
* **Skill Integrity Exams:** Reaching a point threshold unlocks a Rank-Up Challenge. To maintain authentic assessment integrity, Rank-Up Tests enforce a **strict no-mitigation rule**:  
  * Equipment cycle reductions are completely deactivated.  
  * Armor damage mitigation is neutralized.  
  * Consumables and enchantments are prohibited.  
  * Every rank advancement serves as a pure, unassisted validation of player cognitive skill.  
* Ranking up serves to unlock more higher tier quests

# **Part 4: Visual Direction & SVG Implementation Spec (For Antigravity IDE / Neon)**

This specification defines the aesthetic, technical architecture, and interactive layer structure for both the **Adventurers' Guild Hall Interior** and the **Bosmere Town Street Exterior**. It is formatted for direct handoff to Neon in Antigravity IDE to break down into a modular implementation plan.

## **1\. Visual Aesthetic & Design Philosophy**

* **Style:** Rustic, warm, simplified flat-layered vector illustration. Deliberately low-noise and atmospheric rather than photorealistic or overly ornate.  
* **Crisp Resolution Independence:** Built using direct inline **SVG code** (rather than raster backgrounds or pure CSS div-art) so architectural lines, timber beams, counters, signage, and storefronts stay razor-sharp on any viewport size—from narrow browser windows to ultrawide monitors.  
* **Immersion Without Bloat:** Story beats stay lean (3–5 short lines per beat). Visual atmosphere, ambient CSS effects, and subtle audio carry the fantasy tone so the primary value—the cognitive challenge games and progress tracking—remains front and center.  
* **Palette:**  
  * **Interior (Guild Hall):** Muted warm woods (aged oak, dark walnut beams), dusty parchment cream, worn stone/brick hearth accents, warm amber lantern glow, and cool milky-blue energy for the Identify Orb.  
  * **Exterior (Bosmere Street):** Cobblestone grays/browns, weathered timber framing, muted shingle roofs, hanging wrought-iron shop signs, warm flickering window panes, and subtle dusk/dawn sky gradient.

## **2\. Panoramic Viewport & Panning Architecture**

* **Panoramic SVG Canvas:** Both scenes use a wide panoramic aspect ratio (recommended viewBox="0 0 2400 900") inside an overflow: hidden viewport container (\~180vw–200vw effective width).  
* **Interactive Panning:** Support smooth horizontal panning (transform: translateX(...) via edge zones, subtle nav arrows, or mouse drag) so players can look across the room or stroll down the street.  
* **Subtle Depth Parallax:** Separate SVG \<g\> depth planes so background structures move slightly slower (\~0.8x speed) than mid-ground counters/storefronts and foreground tables/props.

## **3\. Scene Breakdown & Required SVG Layer IDs**

### **Scene A: Guild Hall Interior (id="guild-hall-interior")**

Construct the SVG in modular, clearly named \<g\> layers so click handlers, hover states, and CSS effects can attach directly to each interactive object without misaligned coordinates:

* layer-bg-wall: Timber-framed rear wall, plaster panels, arched alcove, stone hearth accent, and hanging guild crest.  
* layer-beams-lanterns: Overhead dark wood rafters and suspended iron lanterns (anchor points for warm amber CSS flicker overlays).  
* layer-quest-board *(Interactive — Left)*: Large cork/wood bulletin board pinned with parchment contracts, wax seals, and a subtle hover glow. Opens the Quest Selection Board.  
* layer-registrar-counter *(Center)*: Polished wooden front desk with ledgers, quill/inkwell, and space behind the desk for Maren.  
* layer-identify-orb *(Interactive — Center Desk)*: Crystal sphere resting on a desk cradle. Layered with CSS effects (see Section 4\) for a pulsing outer halo and swirling blue energy cloud. Opens the Identity / Stat Screen.  
* layer-tables-bar *(Interactive — Right/Foreground)*: Long rustic wooden tables, benches, mugs, and tavern bar backdrop. Clicking an open table opens Inventory & Equipment.  
* layer-exit-door *(Interactive — Far Right)*: Heavy arched oak doorway with iron hinges and a swinging brass guild crest. Transitions smoothly to the Town Street Exterior.

### **Scene B: Bosmere Town Street Exterior (id="bosmere-street-exterior")**

Use the exact same panoramic inline SVG approach and named \<g\> architecture for the exterior street:

* layer-ext-sky-bg: Dusk/dawn gradient sky, distant rolling hills/treeline, and soft horizon haze.  
* layer-ext-street: Curved cobblestone lane, wooden fence posts, hanging street lanterns, and barrel/crate props.  
* layer-shop-guild-entrance *(Interactive)*: Front facade of the Adventurers' Guild Hall with arched oak door and brass crest. Returns player to the Interior scene.  
* layer-shop-blacksmith *(Interactive)*: Sturdy timber-and-stone **Blacksmith Shop Front** with pitched roof, awning, chimney smoke anchor, anvil/hammer hanging sign, and warm forge glow. Opens Weapons & Armor Shop.  
* layer-shop-potions *(Interactive)*: Cozy apothecary **Potions Front** with curved bay window displaying simple glowing bottle silhouettes, hanging mortar/flask sign, and soft green/teal window tint. Opens Apothecary Shop.  
* layer-shop-enchantments *(Interactive)*: Narrow, slightly taller **Enchantments Front** with carved wooden trim, dangling star/rune sign, and faint violet/blue arcane window shimmer. Opens Enchantment Workshop.

## **4\. Ambient CSS Effects & Audio Overlay**

Keep all motion lightweight (pure CSS keyframes and minimal DOM nodes—no heavy 3D/canvas engines):

* **Identify Orb Energy Cloud:** Circular overflow: hidden container positioned over layer-identify-orb combining a pulsing radial outer halo with two counter-rotating, blurred conic-gradient / elliptical layers in milky blue and cyan.  
* **Lantern & Forge Flicker:** Subtle irregular @keyframes modulating opacity and scale on soft amber/orange radial gradients placed over interior lanterns, tavern candles, and the blacksmith forge window.  
* **Dust Motes / Street Embers:** A small set of tiny 2px–4px translucent divs drifting slowly upward with staggered animation-duration and animation-delay.  
* **Diegetic Hover Signifiers:** Keep the room rustic and calm at rest; on hover over any interactive \<g\> group (quest-board, identify-orb, tables-bar, exit-door, or any exterior shop front), apply a soft warm CSS drop-shadow/glow and cursor pointer rather than loud floating UI buttons.  
* **Background Audio:** Instrumental fantasy tavern lute loop (no vocals), faded in gracefully after user interaction (already unlocked by the Save the Princess gauntlet) with a discrete corner mute toggle. Optional subtle hearth crackle inside the hall.