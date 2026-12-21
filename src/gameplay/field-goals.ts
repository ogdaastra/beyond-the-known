import {
  discoveryId,
  insightId,
  SYSTEM_ORDER,
  type DiscoveryService,
  type GameSystem,
  type GoalStep,
  type Unsubscribe,
} from '../contracts';
import './field-goals.css';

// The ordered questions are a view of progress, never permission to act.
export function nextGoal(
  goals: readonly GoalStep[],
  discovery: Pick<DiscoveryService, 'isRecorded' | 'hasInsight'>,
  solved: (id: string) => boolean,
) {
  const recorded = (id: string) => discovery.isRecorded(discoveryId(id));
  return (
    goals.find(({ completeWhen: condition }) => {
      if (!condition) return true;
      switch (condition.kind) {
        case 'any_discovery':
          return !condition.discoveries.some(recorded);
        case 'all_discoveries':
          return !condition.discoveries.every(recorded);
        case 'min_discoveries':
          return condition.discoveries.filter(recorded).length < condition.count;
        case 'any_insight':
          return !condition.insights.some((id) => discovery.hasInsight(insightId(id)));
        case 'puzzle_solved':
          return !solved(condition.puzzle);
      }
    }) ?? goals.at(-1)
  );
}

export function fieldGoals(root: HTMLElement, solved: (id: string) => boolean): GameSystem {
  const off: Unsubscribe[] = [];
  const panel = document.createElement('aside');
  panel.className = 'field-goal';
  panel.setAttribute('aria-live', 'polite');
  const label = document.createElement('strong');
  label.textContent = 'Investigation';
  const line = document.createElement('span');
  panel.append(label, line);
  return {
    id: 'field-goals',
    order: SYSTEM_ORDER.discovery,
    init({ bus, discovery, content }) {
      const goals = [...(content.bundle.story?.[0]?.goals ?? [])].sort((a, b) => a.order - b.order);
      if (!goals.length) return;
      root.append(panel);
      let current: string | undefined;
      const refresh = (restored = false) => {
        const goal = nextGoal(goals, discovery, solved);
        if (!goal || (!restored && current === goal.id)) return;
        current = goal.id;
        panel.dataset['goal'] = current;
        line.textContent = goal.prompt;
        bus.emit('goal:changed', { id: current, text: goal.prompt, restored });
      };
      const update = () => {
        refresh();
      };
      const restore = () => {
        refresh(true);
      };
      off.push(
        bus.on('engine:ready', restore),
        bus.on('save:loaded', restore),
        bus.on('discovery:recorded', update),
        bus.on('insight:earned', update),
        bus.on('puzzle:state-changed', update),
      );
    },
    dispose() {
      for (const stop of off.splice(0)) stop();
      panel.remove();
    },
  };
}
