// Main panoramic diegetic hub scene for the Adventurers' Guild Hall (Interior)
// and Bosmere Town Street (Exterior), rendered with living painterly Canvas2D + CSS.

import { completeGuildIntro } from '../api.js';
import { startGuildAmbience } from '../audio.js';
import { guildDialogue } from '../copy.js';
import { getGuildState, getState, refreshGuildState, setGuildState } from '../game.js';
import { createExteriorRenderer } from '../guild/canvas-exterior.js';
import { createInteriorRenderer } from '../guild/canvas-interior.js';
import { createDialogueBar } from '../guild/dialogue-bar.js';
import { openInventoryPanel } from '../guild/panel-inventory.js';
import { openOrbPanel } from '../guild/panel-orb.js';
import { openQuestsPanel } from '../guild/panel-quests.js';
import { openRegisterPanel } from '../guild/panel-register.js';
import { openShopPanel } from '../guild/panel-shop.js';
import { createPanorama } from '../guild/panorama.js';
import { createLifecycle, el } from '../scene-kit.js';
import { flushPendingAttempts } from '../telemetry/attempt-store.js';

export const kind = 'hub';
export const hud = true;

let lc = null;
let ambience = null;

const MUTE_ICON_ON =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>';
const MUTE_ICON_OFF =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H2v6h4l5 4V5z"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>';

export function mount(root, ctx) {
  lc = createLifecycle();

  const areaMount = el('div', '');
  areaMount.style.cssText = 'position:absolute;inset:0;';
  const locationBadge = el('div', 'guild-location small-caps', 'Bosmere · Adventurers’ Guild Hall');
  const nameplate = el('div', 'guild-nameplate', '');
  const areaVeil = el('div', 'guild-area-veil');

  const muteBtn = document.createElement('button');
  muteBtn.type = 'button';
  muteBtn.className = 'guild-mute-btn';
  muteBtn.setAttribute('aria-label', 'Toggle guild ambience audio');

  root.append(areaMount, locationBadge, nameplate, areaVeil);
  const dialogue = createDialogueBar(root);
  root.append(muteBtn);

  ambience = startGuildAmbience({ outdoor: false });
  const syncMuteIcon = () => {
    const muted = ambience?.isMuted() ?? false;
    muteBtn.innerHTML = muted ? MUTE_ICON_OFF : MUTE_ICON_ON;
    muteBtn.classList.toggle('is-muted', muted);
    muteBtn.title = muted ? 'Unmute tavern ambience' : 'Mute tavern ambience';
  };
  syncMuteIcon();
  lc.on(muteBtn, 'click', () => {
    if (!ambience) ambience = startGuildAmbience({ outdoor: area === 'exterior' });
    ambience?.setMuted(!(ambience?.isMuted() ?? false));
    syncMuteIcon();
  });

  let area = 'interior';
  let panorama = null;
  let activeModal = null;
  let onboardingStep = 'none'; // 'none' | 'register' | 'orb' | 'orientation'
  let guild = getGuildState();
  let switching = false;

  const setNameplate = (label) => {
    if (!label) {
      nameplate.classList.remove('is-shown');
      return;
    }
    nameplate.textContent = label;
    nameplate.classList.add('is-shown');
  };

  function applyOnboardingHighlight() {
    if (!panorama) return;
    if (onboardingStep === 'orb') {
      panorama.setHotspotState({
        guided: ['layer-identify-orb'],
        dimmed: ['layer-quest-board', 'layer-registrar-counter', 'layer-tables-bar', 'layer-exit-door'],
      });
    } else if (onboardingStep === 'register') {
      panorama.setHotspotState({
        guided: [],
        dimmed: [
          'layer-quest-board',
          'layer-registrar-counter',
          'layer-identify-orb',
          'layer-tables-bar',
          'layer-exit-door',
        ],
      });
    } else if (onboardingStep === 'orientation') {
      panorama.setHotspotState({
        guided: ['layer-quest-board', 'layer-tables-bar', 'layer-exit-door'],
        dimmed: [],
      });
    } else {
      panorama.setHotspotState({ guided: [], dimmed: [] });
    }
  }

  function trackModal(openFn) {
    if (activeModal) return;
    panorama?.setPaused(true);
    setNameplate('');
    activeModal = openFn(() => {
      activeModal = null;
      panorama?.setPaused(false);
    });
  }

  async function ensureGuild() {
    if (guild) return guild;
    if (getState().name === 'You') return null;
    try {
      guild = await refreshGuildState();
      return guild;
    } catch {
      return getGuildState();
    }
  }

  function openAccountModal() {
    trackModal((onClose) =>
      openRegisterPanel(root, lc, {
        initialMode: 'account',
        inputMode: ctx.inputMode,
        onClose,
      }),
    );
  }

  function openQuestsModal(highlightStatKey = null) {
    ensureGuild().then((g) => {
      if (!g || lc.disposed) return;
      trackModal((onClose) => openQuestsPanel(root, lc, { guild: g, highlightStatKey, onClose }));
    });
  }

  function openOrbModal({ fromOnboarding = false } = {}) {
    trackModal((onClose) =>
      openOrbPanel(root, lc, {
        guild: getGuildState() || guild,
        onOpenQuestBoard: (statKey) => {
          activeModal = null;
          panorama?.setPaused(false);
          openQuestsModal(statKey);
        },
        onManageAccount: () => {
          activeModal = null;
          panorama?.setPaused(false);
          openAccountModal();
        },
        onClose: () => {
          onClose();
          if (fromOnboarding) finishOnboardingOrientation();
        },
      }),
    );
  }

  async function handleHotspotActivate(hotspot) {
    if (switching || activeModal || panorama?.wasDragging()) return;
    if (onboardingStep === 'register') return;
    if (onboardingStep === 'orb' && hotspot.id !== 'layer-identify-orb') return;

    switch (hotspot.id) {
      case 'layer-quest-board': {
        const g = await ensureGuild();
        if (!g || lc.disposed) return;
        trackModal((onClose) => openQuestsPanel(root, lc, { guild: g, onClose }));
        break;
      }
      case 'layer-identify-orb': {
        await ensureGuild();
        if (lc.disposed) return;
        openOrbModal({ fromOnboarding: onboardingStep === 'orb' });
        break;
      }
      case 'layer-registrar-counter': {
        if (onboardingStep !== 'none') return;
        openAccountModal();
        break;
      }
      case 'layer-tables-bar': {
        const g = await ensureGuild();
        if (!g || lc.disposed) return;
        trackModal((onClose) =>
          openInventoryPanel(root, lc, {
            guild: g,
            onGuildChange: (next) => {
              guild = next;
            },
            onClose,
          }),
        );
        break;
      }
      case 'layer-exit-door':
        switchArea('exterior', 0.08);
        break;
      case 'layer-shop-guild-entrance':
        switchArea('interior', 0.92);
        break;
      case 'layer-shop-blacksmith':
      case 'layer-shop-potions':
      case 'layer-shop-enchantments': {
        const shopId =
          hotspot.id === 'layer-shop-blacksmith'
            ? 'blacksmith'
            : hotspot.id === 'layer-shop-potions'
              ? 'potions'
              : 'enchantments';
        const g = await ensureGuild();
        if (!g || lc.disposed) return;
        trackModal((onClose) =>
          openShopPanel(root, lc, {
            shopId,
            guild: g,
            onGuildChange: (next) => {
              guild = next;
            },
            onClose,
          }),
        );
        break;
      }
      default:
        break;
    }
  }

  function mountArea(nextArea, initialPercent) {
    panorama?.destroy();
    areaMount.replaceChildren();
    area = nextArea;
    ambience?.setOutdoor(area === 'exterior');

    const renderer = area === 'interior' ? createInteriorRenderer() : createExteriorRenderer();
    locationBadge.textContent =
      area === 'interior' ? 'Bosmere · Adventurers’ Guild Hall' : 'Bosmere · Town Street';

    panorama = createPanorama(areaMount, lc, {
      renderer,
      initialPercent: initialPercent ?? (area === 'interior' ? 0.52 : 0.14),
      onHotspotHover: (label) => {
        if (!activeModal) setNameplate(label);
      },
      onHotspotActivate: handleHotspotActivate,
    });

    applyOnboardingHighlight();
  }

  async function switchArea(nextArea, initialPercent) {
    if (switching || lc.disposed) return;
    switching = true;
    setNameplate('');
    areaVeil.classList.add('is-in');
    await lc.wait(320);
    if (lc.disposed) return;
    mountArea(nextArea, initialPercent);
    await lc.wait(60);
    areaVeil.classList.remove('is-in');
    switching = false;
  }

  function startRegisterStep() {
    onboardingStep = 'register';
    applyOnboardingHighlight();
    panorama?.panToWorldX(960, { instant: true });
    dialogue.show({
      speakerName: guildDialogue.speaker,
      message: guildDialogue.register,
      ctaLabel: 'Open Ledger',
      onAction: () => {
        trackModal((onClose) =>
          openRegisterPanel(root, lc, {
            initialMode: 'create',
            allowCreate: true,
            closeable: true,
            inputMode: ctx.inputMode,
            onSuccess: ({ guild: nextGuild }) => {
              guild = nextGuild || getGuildState();
              onClose();
              startOrbStep();
            },
            onClose,
          }),
        );
      },
    });
  }

  function startOrbStep() {
    onboardingStep = 'orb';
    applyOnboardingHighlight();
    panorama?.panToWorldX(1138);
    dialogue.show({
      speakerName: guildDialogue.speaker,
      message: guildDialogue.orb,
      hint: 'Click the glowing Identify Orb on the counter',
    });
  }

  async function finishOnboardingOrientation() {
    onboardingStep = 'orientation';
    applyOnboardingHighlight();
    try {
      const updated = await completeGuildIntro();
      if (guild) {
        guild = setGuildState({ ...guild, adventurer: updated });
      }
    } catch {
      // Non-blocking; will retry next session if offline.
    }
    dialogue.show({
      speakerName: guildDialogue.speaker,
      message: guildDialogue.orientation,
      ctaLabel: 'Explore the Hall',
      onAction: () => {
        onboardingStep = 'none';
        dialogue.hide();
        applyOnboardingHighlight();
      },
    });
  }

  // Preload both illustrated scenes so stepping through the front door is instantaneous.
  for (const url of ['/assets/guild-interior.jpg', '/assets/guild-exterior.jpg']) {
    const preload = new Image();
    preload.src = url;
  }

  // Boot interior panorama immediately.
  mountArea('interior', 0.52);

  (async () => {
    await ctx.ready;
    if (lc.disposed) return;

    const st = getState();
    if (st.name === 'You') {
      startRegisterStep();
      return;
    }

    guild = await ensureGuild();
    if (lc.disposed) return;

    flushPendingAttempts().catch(() => {});

    if (guild && !guild.adventurer?.guildIntroDone) {
      startOrbStep();
      return;
    }

    if (import.meta.env.DEV) {
      const panel = new URLSearchParams(location.search).get('panel');
      if (panel === 'orb') openOrbModal();
      else if (panel === 'quests') openQuestsModal();
    }
  })();
}

export function unmount() {
  ambience?.stop();
  ambience = null;
  lc?.dispose();
  lc = null;
}
