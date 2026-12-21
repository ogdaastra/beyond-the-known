import {
  SYSTEM_ORDER,
  audioCueId,
  type GameSystem,
  type RegionId,
  type Unsubscribe,
} from '../contracts';
import './route.css';

export function routeHud(root: HTMLElement): GameSystem {
  const goal = document.createElement('aside');
  goal.className = 'route-goal';
  goal.setAttribute('aria-live', 'polite');
  const label = document.createElement('strong');
  const line = document.createElement('span');
  goal.append(label, line);
  const card = document.createElement('aside');
  card.className = 'route-arrival';
  card.hidden = true;
  card.setAttribute('role', 'status');
  const eyebrow = document.createElement('small');
  eyebrow.textContent = 'Arrival';
  const heading = document.createElement('h2');
  const subtitle = document.createElement('p');
  card.append(eyebrow, heading, subtitle);
  const off: Unsubscribe[] = [];
  let timer = 0;
  return {
    id: 'route-hud',
    order: SYSTEM_ORDER.ui,
    init({ bus, world, clock, content, render, audio }) {
      const route = content.bundle.story?.[0];
      if (!route) return;
      goal.hidden = true;
      const show = (id: string, text: string, chapter?: number) => {
        goal.dataset['goal'] = id;
        label.textContent = chapter ? `Investigation   /   Chapter ${chapter}` : 'Investigation';
        line.textContent = text;
      };
      // Player setup can enter a region before the title has paused the clock.
      // Start the card only when the world is ready and the player can move.
      let ready = false;
      let area: RegionId | null = null;
      const arrive = (region: RegionId | null) => {
        if (!ready || !region || area === region || clock.paused) return;
        const arrival = route.arrivalCards.find((entry) => entry.region === region);
        area = region;
        heading.textContent = arrival?.title ?? content.region(region)?.name ?? '';
        subtitle.textContent = arrival?.subtitle ?? '';
        card.hidden = false;
        audio.play(audioCueId('score_arrival'));
        window.clearTimeout(timer);
        timer = window.setTimeout(() => {
          card.hidden = true;
        }, 6500);
      };
      const locate = () => {
        const { x, y, z } = render.camera.position;
        arrive(world.regionAt([x, y, z]));
      };
      off.push(
        bus.on('goal:changed', ({ id }) => {
          const step = route.goals.find((item) => item.id === id);
          if (step) {
            show(id, step.prompt, step.chapter);
            goal.hidden = false;
          }
        }),
        bus.on('engine:ready', () => {
          ready = true;
          locate();
        }),
        bus.on('world:region-entered', ({ region }) => {
          arrive(region);
        }),
        bus.on('engine:paused', ({ paused }) => {
          if (!paused) queueMicrotask(locate);
        }),
        bus.on('save:loaded', locate),
      );
      root.append(goal, card);
    },
    dispose() {
      window.clearTimeout(timer);
      for (const stop of off) stop();
      goal.remove();
      card.remove();
    },
  };
}
