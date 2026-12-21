import {
  discoveryId,
  insightId,
  SYSTEM_ORDER,
  type DiscoveryService,
  type GameSystem,
  type GoalStep,
  type Unsubscribe,
} from '../contracts';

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

export function investigationText(goal: GoalStep, discovery: Pick<DiscoveryService, 'isRecorded'>) {
  const condition = goal.completeWhen;
  if (condition?.kind !== 'all_discoveries' || !condition.followUps) return goal.prompt;
  const missing = condition.discoveries.filter((id) => !discovery.isRecorded(discoveryId(id)));
  const next = missing[0];
  if (!next || missing.length === condition.discoveries.length) return goal.prompt;
  return condition.followUps[next] ?? goal.prompt;
}

export function fieldGoals(solved: (id: string) => boolean): GameSystem {
  const off: Unsubscribe[] = [];
  return {
    id: 'field-goals',
    order: SYSTEM_ORDER.discovery,
    init({ bus, discovery, content }) {
      const goals = [...(content.bundle.story?.[0]?.goals ?? [])].sort((a, b) => a.order - b.order);
      if (!goals.length) return;

      let current: { id: string; text: string } | undefined;
      const refresh = (restored = false) => {
        const goal = nextGoal(goals, discovery, solved);
        if (!goal) return;
        const text = investigationText(goal, discovery);
        if (!restored && current?.id === goal.id && current.text === text) return;
        current = { id: goal.id, text };
        bus.emit('goal:changed', { ...current, restored });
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
    },
  };
}
