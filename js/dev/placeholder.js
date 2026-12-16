// Stand-in for scenes that are not written yet. The router uses this for any
// scene id without a module in js/scenes/, so every path can be driven end to end.

export function createPlaceholder(id) {
  let controller = null;

  return {
    kind: 'story',

    mount(root, ctx) {
      controller = new AbortController();
      const { signal } = controller;

      const story = document.createElement('div');
      story.className = 'story';
      story.innerHTML = `
        <p class="quiet"><em></em></p>
        <p class="placeholder-actions">
          <button type="button" class="link-button" data-act="clear">Clear it</button>
          <button type="button" class="link-button" data-act="hurt">Lose a heart</button>
          <button type="button" class="link-button" data-act="die">Die</button>
        </p>`;
      story.querySelector('em').textContent = `[${id}] not written yet.`;
      root.append(story);

      story.addEventListener(
        'click',
        (event) => {
          const act = event.target.dataset?.act;
          if (act === 'clear') ctx.clear();
          if (act === 'hurt') ctx.damage(1);
          if (act === 'die') ctx.die();
        },
        { signal },
      );
    },

    unmount() {
      controller?.abort();
      controller = null;
    },
  };
}
