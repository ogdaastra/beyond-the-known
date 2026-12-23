import { SYSTEM_ORDER, discoveryId, type GameSystem, type Unsubscribe } from '../contracts';
import './route.css';

export function routeHud(root: HTMLElement): GameSystem {
  const goal = document.createElement('aside');
  goal.className = 'route-goal';
  goal.setAttribute('aria-live', 'polite');
  const label = document.createElement('strong');
  const line = document.createElement('span');
  const progress = document.createElement('b');
  progress.className = 'route-progress';
  goal.append(label, line);
  const off: Unsubscribe[] = [];
  return {
    id: 'route-hud',
    order: SYSTEM_ORDER.ui,
    init({ bus, content, discovery }) {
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
      off.push(
        bus.on('discovery:recorded', count),
        bus.on('goal:changed', ({ id, text }) => {
          const step = route.goals.find((item) => item.id === id);
          if (step) {
            show(id, text, step.chapter);
            goal.hidden = false;
          }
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
      root.append(goal);
    },
    dispose() {
      for (const stop of off) stop();
      goal.remove();
    },
  };
}
