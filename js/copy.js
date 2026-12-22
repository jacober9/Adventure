// Story text, taken from docs/Adventure Witch Game.md. Typos in the doc are fixed
// (altar, thank you). Strings that contain markup are trusted constants.

export const landing = {
  title: 'Will you save the princess?',
  lines: [
    'She is <em>a</em>bout to be sa<em>c</em>rificed by a wit<em>c</em>h.',
    'You will lik<em>e</em>ly die getting to her.',
    'But just the same… you are her only ho<em>p</em>e. Good hun<em>t</em>ing.',
  ],
  smoke: 'A cloud of smoke engulfs you… Time and space warp about you.',
};

export function cliff(config, hearts, mode = 'keyboard') {
  const windows = config.windows;
  const penalty =
    hearts > 1
      ? 'Each shot you miss costs you a heart. Lose them all and you die, and must start the game over.'
      : 'Miss one and you die, and must start the game over.';
  const dodge =
    mode === 'touch'
      ? 'Flick the stick away from the flash: up to jump a bullet at your feet, down to duck one at your head, left for a shot from the right, and right for a shot from the left.'
      : 'Press the key opposite the flash: <b>A</b> to dodge a bullet coming for your right side, <b>W</b> to jump a bullet coming for your feet, <b>Space</b> to duck a bullet coming for your head, and <b>D</b> to dodge a bullet coming for your left side.';
  return {
    heading: 'Top of the Cliff',
    story: [
      'You stand on the edge of a 300 foot cliff. Two hundred feet from you a twisted looking man stands in a black duster and hat, fiery eyes glowing red beneath the brim. With a rough laugh he draws a revolver and walks toward you.',
      '“Another sacrifice,” he chuckles, and begins firing shots. Can you dodge the gunman?',
    ],
    rules: [
      'There is a box on the left, right, top and bottom of the screen. When one flashes, a bullet is coming toward that part of you.',
      dodge,
      `As he approaches, the time you have to dodge shrinks, from ${windows[0]} ms down to ${windows[windows.length - 1]} ms. ${penalty}`,
    ],
    gunman: '“Another sacrifice.”',
    death: 'The last shot finds you.',
  };
}

export function fall(config, mode = 'keyboard') {
  const press =
    mode === 'touch'
      ? 'Tap <b>Grab</b> as close to 0 as possible'
      : 'Press the <b>spacebar</b> as close to 0 as possible';
  const closer =
    mode === 'touch'
      ? 'The closer to 0 you tap Grab, the more you slow your velocity with each branch. Just don’t let it hit zero… that means you missed the branch, and you will fall faster.'
      : 'The closer to 0 you press the spacebar, the more you slow your velocity with each branch. Just don’t let it hit zero… that means you missed the branch, and you will fall faster.';
  return {
    heading: 'Down the Cliff',
    story: [
      'Well done, you dodged the gunman… Unfortunately, in the process you have fallen off the cliff.',
      'Fortunately there are branches extending from trees growing out of the cliff wall. They can’t support your weight entirely, but by timing your fall right you can use the branches to slow your descent while minimizing damage to your body.',
    ],
    rules: [
      `A number, 100, appears on the screen and counts down rapidly to 0. ${press}. Another number on the right of the screen is your velocity in feet per second. If you hit the ground at more than ${config.safeSpeed} feet per second it costs you a heart, and at more than ${config.severeSpeed}, two hearts.`,
      closer,
    ],
    death: (speed) => `You hit the ground at ${speed} feet per second, and do not get up.`,
    hurt: (speed, hearts) =>
      `You hit the ground at ${speed} feet per second. It costs you ${hearts === 1 ? 'a heart' : `${hearts} hearts`}.`,
    survived: (speed) => `You hit the ground at ${speed} feet per second, and rise.`,
  };
}

export function gather(config, mode = 'keyboard') {
  const act = mode === 'touch' ? 'tap' : 'click';
  return {
    heading: 'The Cave Entrance',
    story: [
      'You stand at the bottom of the cliff. In front of you is a cave. Behind you is a pond of inky black liquid, and around the pond stand many trees. A miasma of deadly gas emanates from the pond, curling about unnaturally, as if it contains some level of intelligence.',
      'The princess is being held deep within the cave. You must first gather materials for torches and rope before you can hope to venture into its dark depths.',
    ],
    rules: [
      'Collect sticks, sap and vines from the trees while avoiding the deadly miasma.',
      `The numbers 1 to 20 appear in random positions on the screen. You have ${config.seconds} seconds to ${act} the number shown in large red script at the bottom. Each time you select a number, all the numbers change places again. Select ${config.count} numbers before the time is up.`,
      'Every number you are short when the time runs out costs you a heart.',
    ],
    death: 'The miasma finds you.',
    short: (missing) =>
      `You are ${missing} short. The miasma costs you ${missing === 1 ? 'a heart' : `${missing} hearts`}.`,
  };
}

export function apparitions(config, mode = 'keyboard') {
  const Act = mode === 'touch' ? 'Tap' : 'Click';
  return {
    heading: 'Inside the Cave',
    story: [
      'Shadows from your torch play off the cave walls. Ghostly wails echo around you. Is it wind blowing through the cave? Or perhaps something more sinister?',
      'Suddenly the echoing wails begin to take the form of words. <em>Leeeavve heerrre. Shhhhuutttt ooooouutttt ttttheeee lllliiightttt.</em> As the sound of the words takes on a more solid form, so do the apparitions. Their forms wisp into existence, standing as ghostly sentinels, only to vanish.',
      'As you walk, your right arm brushes against where an apparition had been. There is a high pitched scream… and you feel a horrible burning pain as red blisters raise up.',
    ],
    rules: [
      'You must make it deeper into the cave without brushing against any apparitions. To do so you must memorize their positions when they appear.',
      `${config.words[0]} words will appear on the screen. Memorize their exact order. They will then disappear and reappear in a mixed up order. ${Act} the words in their original order, from top to bottom.`,
      `Then do it again with ${config.words.slice(1).map((n) => `${n} words`).join(', then ')}.`,
      `${Act} the wrong word and you brush against an apparition. It burns, and costs you a heart, but you push on.`,
    ],
    hurt: 'You brush against an apparition, and the burning is terrible. You grit your teeth and push on.',
    death: 'You brush against an apparition. The burning does not stop.',
  };
}

export function maze(config, mode = 'keyboard') {
  const act = mode === 'touch' ? 'tap' : 'click';
  return {
    heading: 'The Maze in the Cave Depths',
    story: [
      'You are standing at the start of a maze of passageways, with constant branches leading in various directions. You can hear the screams of a woman echoing off the walls around you.',
      'There is no time to test the different passages. To save the princess you must choose the correct path through the maze. You must use observation to determine the most worn path through the cavern.',
    ],
    rules: [
      `Words appear on the screen, from 5 to 12 characters long. The numbers 5 to 12 appear at the bottom. Count the characters in each word and ${act} the matching number. You have ${config.seconds} seconds to correctly identify the length of ${config.words} words.`,
      'A wrong length costs you 5 seconds. When time runs out, every word you have not accounted for costs you a heart.',
    ],
    death: 'You choose wrongly, and the screams fall silent.',
    short: (missing) =>
      `You leave ${missing === 1 ? 'a path' : `${missing} paths`} unchosen. The dark takes ${missing === 1 ? 'a heart' : `${missing} hearts`}.`,
  };
}

export const altar = {
  pages: [
    {
      heading: 'The Witch’s Altar',
      paragraphs: [
        'You stand in a large open part of the cave. In the center of the space is a large flat stone slab. A woman lies upon the slab, tied down to shackles attached to the stone.',
        'A tall woman in a black robe stands behind the altar with a curved knife in hand. Her head turns to look at you, and a pair of glowing green eyes stare at you in amusement from beneath long flowing hair.',
      ],
    },
    {
      paragraphs: [
        'The witch moves toward you. It isn’t until her feet become visible as she rounds the stone altar that you notice that rather than walking… she is hovering several inches above the ground.',
        'The witch whispers to the shadows. <em>“Thank you for bringing me another pet.”</em> A laugh is heard from the darkness, and the witch’s eyes now focus fully on you. <em>“Hello, hero. I have been waiting for you. Perhaps you will succeed where the others have failed. I hope you hold the required capacity to receive my gift.”</em>',
      ],
    },
    {
      paragraphs: [
        'The witch suddenly hurtles toward you, a horrible laugh bursting from her lips. Before you can move her hands are on either side of your skull, and you begin to hear screaming coming from your mouth.',
        'But it’s not your mouth anymore, not your body anymore… You feel a horrible chill as you find yourself plunged into inky blackness. There is the feeling of a part of you trapped deep in the inky black pond outside the cave. At the same time, as if from a great distance, you feel your limbs moving. But… you are not the one moving them.',
        'You have the vague sense, through the murky darkness, of looking down at the woman bound to the altar. You feel a dagger being slipped into your hand.',
      ],
    },
    {
      paragraphs: [
        'Suddenly a clarity slams into your mind, along with the realization that this is your last chance. If you don’t pull yourself back now it will be too late… You will be trapped… forever.',
        'You begin clawing at the fragments of your memories as they try to slip away, drinking in everything that you have ever experienced, resisting mightily the whirlpool pulling you downward into a cold nothingness.',
      ],
    },
  ],
};

export function regain(config) {
  const [first, second] = config.pairs;
  const last = config.pairs[config.pairs.length - 1];
  return {
    heading: 'Regain Your Body',
    rules: [
      `${first[0]} words appear on the screen. Memorize them. Then ${first[1]} words appear, and you must select the ${first[0]} you memorized from among them.`,
      `Now ${second[0]} different words appear. Memorize them. Then ${second[1]} words appear, and you must select the ${second[0]}. And so it continues, until ${last[0]} words among ${last[1]}.`,
      'Every wrong word you choose costs you a heart.',
    ],
    death: 'The whirlpool takes what is left of you.',
    outro: [
      'Your eyes begin to clear. You feel your hands, your feet. You feel the curved blade in the palm of your right hand. Your whole body begins to tingle and you gingerly move your fingers.',
      'The witch commands you to stab the woman and finish the ritual. You stare down and meet the princess’s eyes. You feel full control over your body return, and you lunge.',
    ],
  };
}

export function strike(config, mode = 'keyboard') {
  const seconds = config.windows.map((ms) => String(ms / 1000));
  const action = mode === 'touch' ? 'tap' : 'click the mouse button';
  const miss = mode === 'touch' ? 'Tap' : 'Click';
  const flashes = config.windows.length;
  const times = seconds
    .map((sec, index) => `${sec} seconds for attack ${index + 1}`)
    .join(', then ');
  return {
    heading: 'Kill the Witch',
    rules: [
      `The screen will flash red ${flashes} times. You must ${action} within ${times}.`,
      `${miss} too soon, or too late, and she stabs you. Each miss costs a heart.`,
    ],
    death: 'The witch forces your mind back to the void, you watch from a distance as your hand plunges the blade downward toward the princess’s horror-filled eyes.',
    hurt: 'The witch begins to take notice.',
    victory: [
      {
        paragraphs: [
          'With an explosive movement you spin your body to the side while flinging your arm outward toward the witch. The blade slams into her chest as she screams in rage. You drive the blade home a second time into her chest, and with a third and final thrust the blade drives deep into the witch’s throat, and she falls to the ground as her glowing eyes go dark.',
        ],
      },
      {
        paragraphs: [
          'You wipe the blood off of the blade onto the witch’s robes. Then you turn and cut the ropes binding the princess to the shackles. She stares at you with a mixture of wonder and confusion as you help her to her feet.',
        ],
      },
      {
        spirits: true,
        paragraphs: [
          'Suddenly a sharp crack like thunder explodes outward from the witch’s body, as a shockwave of twisted energy echoes loudly through the cavern. The princess grabs your hands tightly in fear, only to loosen her grip as a bright light begins illuminating the room.',
          'With a cacophony of joyous whispers, dozens of <span class="spirit">glowing spirits</span> begin materializing around the altar. Then, as if on cue, they all rise off the ground, floating upward until vanishing through the cave ceiling.',
        ],
      },
    ],
  };
}

export const epilogue = {
  pages: [
    {
      heading: 'Well Done, Hero',
      paragraphs: [
        'You are among the few exceptional souls to defeat the witch and save the princess. The princess isn’t real… but you still did it!',
        'To proceed further, however, you will have to become a real adventurer. Create your adventurer name and choose a passcode. One you can remember, if you please — if you forget your adventurer name or passcode, then that adventurer is dead for good.',
        'If you don’t create your adventurer now, you will have to save the princess again to get another chance.',
      ],
    },
  ],
  hard: {
    pages: [
      {
        heading: 'Well Done, Adventurer',
        paragraphs: [
          'You walked the harder path and saved the princess again. The twist could not stop you.',
          'The ledger will remember this clear. Further adventures now open for you.',
        ],
      },
    ],
    hold: 'Your name is sealed on the harder path.',
    openLedger: 'Open the ledger',
    error: 'The ledger could not record this clear. Your run still stands — try again in a moment.',
  },
};

export const identify = {
  title: 'Identify Yourself',
  subtitle: 'Speak the name already written in the Guild ledger.',
  invite:
    'If you already have an adventurer, sign in with your name and passcode. You will stay where you are; hover your name again to return to the guild.',
  mustRegisterFirst:
    'If you are not registered as an adventurer yet, you must save the princess first to register.',
  submit: 'Sign in',
};

export const ledger = {
  heading: 'The Adventurer’s Ledger',
  inviteCreate: 'Write your name in the ledger, and a passcode only you will know.',
  inviteLogin: 'Speak the name already written here, and the passcode that opens it.',
  mustRegisterFirst:
    'If you are not registered as an adventurer yet, you must save the princess first to register.',
  inviteForgot: 'Speak only the name. If a verified recovery email exists, a letter will find it.',
  nameLabel: 'Adventurer name',
  passcodeLabel: 'Passcode',
  submitCreate: 'Become an adventurer',
  submitLogin: 'Return to the ledger',
  submitForgot: 'Send a recovery letter',
  switchToLogin: 'Already written? Return',
  switchToCreate: 'New to these pages? Begin',
  switchToForgot: 'I have forgotten my passcode',
  switchFromForgot: 'I remember. Let me return',
  nameHint: 'Three to twenty-four letters.',
  passcodeHint: 'At least eight characters.',
  errors: {
    name: 'A name needs three to twenty-four letters, and nothing else.',
    passcode: 'A passcode needs at least eight characters.',
    network: 'The ledger cannot be reached. Try again in a moment.',
  },
  welcomeBefore: 'Ahh, we have a new adventurer. Welcome ',
  welcomeAfter:
    ' to the next phase. Continue to impress, and the rewards and adventure will become far more real.',
  welcomeBackBefore: 'The ledger remembers you, ',
  welcomeBackAfter: '. Your path continues from here.',
  hardInvite:
    'Now let’s turn things up a notch. Same adventure, but with a twist. Can you save the princess again?',
  hardCta: 'Begin the harder path',
  forgotSent: 'If that adventurer can still be reached, a letter has been sent.',
  verifyOk: 'Your recovery email is sealed in the ledger.',
  verifyFail: 'That seal has faded. Ask for another letter from the ledger.',
  resetInvite: 'Choose a new passcode. The old one dies with this letter.',
  resetSubmit: 'Seal the new passcode',
  resetOk: 'Your passcode is renewed. The ledger opens again.',
  hub: {
    heading: 'Further Adventures',
    intro: 'The harder path is behind you. What the ledger holds is yours to read.',
    locked: 'The harder path must be cleared before these pages open.',
    adventuresHeading: 'Adventures',
    playWitch: 'Walk the witch’s path again',
    emailHeading: 'Recovery email',
    emailInvite:
      'Add an email so a forgotten passcode need not mean death. It must be verified before it can save you.',
    emailLabel: 'Recovery email',
    emailSubmit: 'Send a verify letter',
    emailSent: 'A letter has been sent. Open the link to seal the address.',
    emailNone: 'No recovery email is written yet.',
    emailPending: (email) => `A letter waits for ${email}. It is not sealed until you open the link.`,
    emailVerified: (email) => `${email} is sealed. A forgotten passcode may yet be restored.`,
    errors: {
      email: 'The ledger needs an email to write.',
    },
  },
};

export const guildArrival = {
  pages: [
    {
      heading: 'Out of the Cave',
      paragraphs: [
        'The princess’s gaze shows wonder as the spirits rejoice in freedom. As the last of the glowing shapes fades through the stone above you, she turns her head toward you. <em>“I don’t know how you found me… but I owe you my life. I… I…”</em> Her eyes fog over, and she goes limp.',
        'Being the resourceful adventurer you are, you search the witch before anything else. On her hand you find a ring set with a dark red gem. Inside her robe pocket lies a scorched black orb that burns your palm on contact, making you flinch back. Ripping a strip of cloth from the witch’s robe, you wrap the orb tightly and pocket it.',
      ],
      lootNote: 'Acquired: Witch’s Crimson Ring, Cloth-Wrapped Black Orb',
    },
    {
      heading: 'To Bosmere',
      paragraphs: [
        'Glancing back at the princess, you decide to get her somewhere that can help. You lift her over your shoulder and begin the long trek out of the cave.',
        'After an hour of pushing through the trees, you hear voices, rolling wheels, and the heavy clomp of a workhorse along a dirt road. A hay wagon comes into view. You raise your hands in a reassuring gesture and call out for a ride to the nearest town—the princess is light, but carrying her this far is taking its toll.',
      ],
    },
    {
      heading: 'The Adventurers’ Guild Hall',
      paragraphs: [
        'As you roll into Bosmere, the farmer tells you the Adventurers’ Guild should have a healer. The princess still hasn’t stirred, so when the wagon halts before the hall you shift her into a proper carry—no sense letting the guild see you hauling a princess over your shoulder.',
        'You shoulder open the heavy oak door into a warm wave of woodsmoke, spilled ale, and old parchment. Early risers freeze with mugs halfway to their mouths as you carry a torn-cloaked noblewoman inside.',
        'Behind the polished counter, a woman with neatly pinned chestnut hair looks up beside a glowing crystal orb. Her quill snaps cleanly between her fingers. <em>“By the saints—is that—!”</em> She rounds the desk, knocking a stool sideways. <em>“Don’t put her on the floor! Garret! Run down the lane and fetch Brother Tomas—tell him to move his boots!”</em>',
        'She turns back to you, gesturing toward the timber stairs along the wall. <em>“I’m Maren, guild registrar here in Bosmere. Bring her up—quickly! There’s a spare room on the upper floor.”</em>',
      ],
    },
    {
      heading: 'The Upper Floor',
      paragraphs: [
        'You follow Maren up the creaking stairs to a quiet, sunlit room. She throws back the quilt on a narrow bed, and you gently lay the princess down. Her breathing is shallow, but steady.',
        'Maren tucks the blanket up to her chin with a worried sigh. <em>“She’ll be safe up here until Tomas arrives. You did well getting her out of wherever she was.”</em>',
        'Downstairs, the front door bangs open and hurried footsteps pound across the boards. <em>“Up here, Tomas!”</em> Maren calls, waving the older healer inside with his leather satchel. Once he settles beside the bed, she touches your elbow lightly. <em>“Let’s give him room to work. Come on back downstairs—you’ve got some explaining to do.”</em>',
      ],
    },
  ],
};

export const guildDialogue = {
  speaker: 'Maren — Guild Registrar',
  register:
    '“A witch’s cave outside Bosmere… and a fainted princess carried straight through my front door. I don’t recognize you, stranger. Before Tomas comes down with news—are you already registered with the Guild?”',
  orb:
    '“Welcome to the Adventurers’ Guild. One last step before you go anywhere: place your hand on the Identify Orb beside my inkwell. It’ll read your performance from the witch’s cave and record your starting stats—and your rank.”',
  orientation:
    '“Everything’s on the books now. The Quest Board is on the wall to your left—that’s where you’ll find active contracts. Claim an open table if you need to sort your gear or what you wrapped up in your pocket. And when you have coin to spend, step out the front door to Bosmere Street—the blacksmith, enchanter, and apothecary are right next door. Good hunting, adventurer.”',
};

export function slimes(config, hearts, mode = 'keyboard') {
  const travelSec = ((config.spitTravelMs ?? 1500) / 1000).toFixed(1).replace(/\.0$/, '');
  const cleanSec = (config.dodgeCleanMs / 1000).toFixed(2).replace(/0$/, '');
  const grazeSec = (config.dodgeGrazeMs / 1000).toFixed(2).replace(/0$/, '');
  const blockRule =
    mode === 'touch'
      ? `Acid spat at the <b>top</b>, <b>left</b>, or <b>right</b> edge takes <b>${travelSec}s</b> to arrive. Time your shield flick <b>toward the incoming acid</b> just as the closing ring hits the bar.`
      : `Acid spat at the <b>top</b>, <b>left</b>, or <b>right</b> edge takes <b>${travelSec}s</b> to arrive. Raise your shield toward it with <b>W</b> (top), <b>A</b> (left), or <b>D</b> (right) just as the closing ring hits the bar.`;
  const attackRule =
    mode === 'touch'
      ? `Tap a slime’s round core with your sword the instant it snaps from crimson to bright <b>green</b> (${config.greenWindowMs} ms window). Tap within ${config.intactMs} ms to salvage an <b>Intact Core</b>; within ${config.damagedMs} ms for a <b>Damaged Core</b>.`
      : `Left-click a slime’s round core with your sword the instant it snaps from crimson to bright <b>green</b> (${config.greenWindowMs} ms window). Click within ${config.intactMs} ms to salvage an <b>Intact Core</b>; within ${config.damagedMs} ms for a <b>Damaged Core</b>.`;
  const penalty =
    hearts > 1
      ? `Block within <b>${cleanSec}s</b> before impact to take no damage, between <b>${cleanSec}s</b> and <b>${grazeSec}s</b> for a <b>½-heart</b> graze, or too early / wrong side / unblocked for a <b>full heart</b> direct hit.`
      : `Block within <b>${cleanSec}s</b> before impact to survive unharmed—miss the window and the acid ends your contract on the spot.`;

  return {
    heading: "The Butcher’s Cellar",
    story: [
      'The trapdoor groans as you lift it out of the butcher’s floor. A wave of damp stone, cured pepper, and sharp vinegar hits your face. You climb down the creaking wooden ladder into the dim cellar—rows of smoked hams, burlap sacks, and iron hooks hanging overhead.',
      'Then you hear it. A wet, rhythmic squelch echoing off the flagstones. Half-dissolved strips of bacon slide slowly down the wall. From behind the salting barrels swells a churning bank of translucent green gel, crowned by a rippling, pale-green membrane. Misty pale ribbons swirl slowly inside the mass. Floating deep within its shifting center is a smooth, round red core, pulsing like a slow heartbeat.',
      'The surface dips, gathers itself, and spits—the globule of acid flashing a violent, toxic purple the instant it meets the cellar air.',
    ],
    rules: [
      'Clear <b>4 escalating waves</b> (1, 2, 3, then 4 slimes — 10 total). Each living slime increases the rate of purple acid spits; shattering a core immediately eases the pressure.',
      blockRule,
      attackRule,
      `${penalty} Red armored cores deflect strikes harmlessly.`,
      'Dead slime rapidly evaporates—clear all 4 waves swiftly to salvage up to <b>6 bottles of Slime Extract</b> before it boils down to water. The active timer pauses between waves.',
    ],
    waveBeats: {
      1: {
        title: 'Wave 2 — The Tide Widens',
        text: 'The first core fractures and the mound collapses into a hissing, steaming sheen—already thinning toward water across the cold stone. Before you can draw a vial, two more shapes drop from the ceiling beams behind the curing racks, their outer shells fusing and jostling shoulder to shoulder across the floor.',
      },
      2: {
        title: 'Wave 3 — Vinegar and Stone',
        text: 'Sizzling purple droplets hiss off your boots. Three heavier bodies surge out from the far wall, pressing hard against one another as their pale-green tide crawls wider across the flagstones, filling the cellar with stinging vinegar fumes.',
      },
      3: {
        title: 'Wave 4 — Wall to Wall',
        text: 'Wall to wall, four bloated forms spill out from behind the salt barrels at once, churning into a single living sea of emerald mist and bobbing red spheres. Acid turns purple in the air and spatters the iron hooks overhead. Hold your footing—this is the last of the nest.',
      },
    },
    outro: {
      title: 'The Cellar Clears',
      paragraphs: [
        'The final round core cracks, and the last ridge of the tide loses its shape, melting across the cellar flagstones in a thin, steaming sheen. Even as you watch, the green mist begins breaking down—evaporating rapidly and turning toward clear water.',
        'You scramble with iron tongs and empty glass vials, scooping up as much living extract as you can salvage before it vanishes, and pocketing any cores that survived your strikes intact. Upstairs, Garrick slides the trapdoor open just far enough to peek in, catches a whiff of burnt vinegar, and winces. <em>“Still smells like pickle brine down there… but you saved my winter stock. Good work, adventurer.”</em>',
      ],
    },
    death: 'The purple acid eats through your shield, and the green tide claims the cellar floor.',
  };
}
