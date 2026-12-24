import { it, expect } from 'vitest';
import { discoveryId, insightId, puzzleId, type GameEventMap } from '../../src/contracts';
import { SimulationClock, TypedEventBus, createContentService, parseContent } from '../../src/core';
import { DiscoveryEngine } from '../../src/discovery';

it('covers every active default award route independently and survives reload', () => {
  const modules = import.meta.glob<unknown>('../../content/**/*.json', {
    eager: true,
    import: 'default',
  });
  const { bundle, issues } = parseContent(
    Object.entries(modules).map(([path, data]) => ({ path, data })),
    'main',
  );
  expect(issues).toHaveLength(0);
  const content = createContentService(bundle);
  const make = () =>
    new DiscoveryEngine({
      content,
      bus: new TypedEventBus<GameEventMap>(),
      clock: new SimulationClock(),
    });
  let routes = 0;
  for (const def of bundle.insights) {
    if (def.deprecated) continue;
    for (const trigger of def.earnedBy) {
      const engine = make();
      const id = insightId(def.id);
      const observe = (key: string) => {
        const discovery = discoveryId(key);
        if (engine.isRecorded(discovery)) return;
        const entry = content.discovery(discovery);
        if (!entry) throw new Error('Missing evidence definition');
        expect(engine.record(discovery)).toBe(true);
      };
      if (trigger.kind === 'solution') {
        engine.notifyPuzzleSolved(puzzleId(trigger.puzzle));
        expect(engine.recordedDiscoveries()).toHaveLength(0);
      } else if (trigger.kind === 'observation') {
        observe(trigger.discovery);
      } else {
        const selection = trigger.discoveries.map((d) => discoveryId(d));
        // Any of them will do, and in any order.
        const enough = selection.reverse().slice(0, trigger.needs ?? selection.length);
        for (const evidence of enough.slice(1)) observe(evidence);
        expect(engine.hasInsight(id)).toBe(false);
        for (const evidence of enough) observe(evidence);
      }
      expect(engine.hasInsight(id)).toBe(true);
      const restored = make();
      restored.saveProvider().restore(engine.saveProvider().capture());
      expect(
        restored.earnedInsights().some((r) => r.insight === id && r.via === trigger.kind),
      ).toBe(true);
      routes++;
    }
  }
  expect(routes).toBeGreaterThanOrEqual(17);
});
