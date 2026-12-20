import {
  SYSTEM_ORDER,
  audioCueId,
  type ContentBundle,
  type DiscoveryService,
  type EventBus,
  type GameSystem,
  type RegionId,
  type Unsubscribe,
} from '../contracts';
import fallback from './route.json';
import './route.css';

// Structural stubs for the two additive contracts in the A3 and A5 stacks.
export interface GoalEvents {
  'goal:changed': { readonly id: string; readonly text: string; readonly restored: boolean };
}
interface Condition {
  kind: string;
  discoveries?: readonly string[];
  insights?: readonly string[];
  count?: number;
}
interface Goal {
  id: string;
  order: number;
  chapter: number;
  prompt: string;
  completeWhen?: Condition | undefined;
}
interface Route {
  goals: readonly Goal[];
  arrivalCards: readonly { region: string; title: string; subtitle: string }[];
}
export function routeData(bundle: ContentBundle & { story?: readonly Route[] }): Route {
  return bundle.story?.[0] ?? fallback;
}

/** Presentation only. The first unfinished question survives an out-of-order visit. */
export function question(
  goals: readonly Goal[],
  discovery: Pick<DiscoveryService, 'recordedDiscoveries' | 'earnedInsights'>,
) {
  const records = new Set<string>(discovery.recordedDiscoveries().map((row) => row.discovery));
  const insights = new Set<string>(discovery.earnedInsights().map((row) => row.insight));
  return (
    [...goals]
      .sort((a, b) => a.order - b.order)
      .find((goal) => {
        const condition = goal.completeWhen;
        if (!condition) return true;
        const found = condition.discoveries?.filter((id) => records.has(id)).length ?? 0;
        switch (condition.kind) {
          case 'any_discovery':
            return found === 0;
          case 'min_discoveries':
            return found < (condition.count ?? 1);
          case 'all_discoveries':
            return found !== condition.discoveries?.length;
          case 'any_insight':
            return !condition.insights?.some((id) => insights.has(id));
          default:
            return true;
        }
      }) ?? goals.at(-1)
  );
}
export function routeHud(root: HTMLElement, events: Pick<EventBus<GoalEvents>, 'on'>): GameSystem {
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
    init({ bus, world, clock, content, discovery, render, audio }) {
      const route = routeData(content.bundle);
      let live = false;
      const show = (id: string, text: string, chapter?: number) => {
        goal.dataset['goal'] = id;
        label.textContent = chapter ? `Investigation   /   Chapter ${chapter}` : 'Investigation';
        line.textContent = text;
      };
      const refresh = () => {
        if (live) return;
        const next = question(route.goals, discovery);
        if (next) show(next.id, next.prompt, next.chapter);
      };
      let area: RegionId | null = null;
      const arrive = (region: RegionId | null) => {
        if (!region || area === region || clock.paused) return;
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
        events.on('goal:changed', ({ id, text }) => {
          live = true;
          const step = route.goals.find((item) => item.id === id);
          show(id, step?.prompt ?? text, step?.chapter);
        }),
        bus.on('engine:ready', locate),
        bus.on('world:region-entered', ({ region }) => {
          arrive(region);
        }),
        bus.on('engine:paused', ({ paused }) => {
          if (!paused) queueMicrotask(locate);
        }),
        bus.on('save:loaded', () => {
          refresh();
          locate();
        }),
        bus.on('discovery:recorded', refresh),
        bus.on('insight:earned', refresh),
      );
      root.append(goal, card);
      refresh();
    },
    dispose() {
      window.clearTimeout(timer);
      for (const stop of off) stop();
      goal.remove();
      card.remove();
    },
  };
}
