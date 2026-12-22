import {
  SYSTEM_ORDER,
  discoveryId,
  audioCueId,
  type GameSystem,
  type RegionId,
  type Unsubscribe,
} from '../contracts';
import './route.css';

/** Seconds away from a region before coming back to it counts as arriving. */
const AWAY = 300;

export function routeHud(root: HTMLElement): GameSystem {
  const goal = document.createElement('aside');
  goal.className = 'route-goal';
  goal.setAttribute('aria-live', 'polite');
  const label = document.createElement('strong');
  const line = document.createElement('span');
  const progress = document.createElement('b');
  progress.className = 'route-progress';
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
    init({ bus, world, clock, content, render, audio, discovery }) {
      const route = content.bundle.story?.[0];
      if (!route) return;
      goal.hidden = true;
      const count = () => {
        const step = route.goals.find((item) => item.id === goal.dataset['goal']);
        const when = step?.completeWhen;
        if (when?.kind !== 'all_discoveries' && when?.kind !== 'min_discoveries') return;
        const required = when.kind === 'min_discoveries' ? when.count : when.discoveries.length;
        if (required < 2) return;
        const known = when.discoveries.filter((id) => discovery.isRecorded(discoveryId(id))).length;
        progress.textContent = String(known) + ' / ' + String(required);
        label.append(progress);
      };
      const show = (id: string, text: string, chapter?: number) => {
        goal.dataset['goal'] = id;
        label.textContent = chapter ? `Investigation   /   Chapter ${chapter}` : 'Investigation';
        line.textContent = text;
        count();
      };
      // Player setup can enter a region before the title has paused the clock.
      // Start the card only when the world is ready and the player can move.
      let ready = false;
      let area: RegionId | null = null;
      const left = new Map<RegionId, number>();
      const arrive = (region: RegionId | null) => {
        if (!ready || !region || area === region || clock.paused) return;
        const arrival = route.arrivalCards.find((entry) => entry.region === region);
        if (area) left.set(area, clock.elapsed);
        area = region;
        if (clock.elapsed - (left.get(region) ?? -Infinity) < AWAY) return;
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
        bus.on('discovery:recorded', count),
        bus.on('goal:changed', ({ id, text }) => {
          const step = route.goals.find((item) => item.id === id);
          if (step) {
            show(id, text, step.chapter);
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
        bus.on('save:loaded', () => {
          left.clear();
          locate();
        }),
      );
      // Captions follow the panel's actual line wrapping, including text zoom.
      const observer = new ResizeObserver(([entry]) => {
        const height = entry?.borderBoxSize[0]?.blockSize;
        if (height && goal.parentElement === root)
          root.style.setProperty('--goal-height', String(Math.ceil(height)) + 'px');
        else root.style.removeProperty('--goal-height');
      });
      observer.observe(goal, { box: 'border-box' });
      off.push(() => {
        observer.disconnect();
        root.style.removeProperty('--goal-height');
      });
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
