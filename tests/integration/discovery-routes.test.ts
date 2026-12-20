import { it, expect } from 'vitest';
import { discoveryId, insightId, puzzleId, type GameEventMap } from '../../src/contracts';
import { SimulationClock, TypedEventBus, createContentService, parseContent } from '../../src/core';
import { DiscoveryEngine } from '../../src/discovery';
import basinDiscoveries from '../../content/discoveries/arrival_basin.json';
import basinInsights from '../../content/insights/arrival_basin.json';

it('covers every active default award route independently and survives reload', () => {
  const { bundle, issues } = parseContent(
    [
      { path: 'content/discoveries/arrival_basin.json', data: basinDiscoveries },
      { path: 'content/insights/arrival_basin.json', data: basinInsights },
    ],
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
      if (trigger.kind === 'solution') {
        engine.notifyPuzzleSolved(puzzleId(trigger.puzzle));
        expect(engine.recordedDiscoveries()).toHaveLength(0);
      } else if (trigger.kind === 'observation') {
        engine.record(discoveryId(trigger.discovery));
      } else {
        const selection = trigger.discoveries.map((d) => discoveryId(d));
        for (const evidence of selection) engine.record(evidence);
        expect(engine.hasInsight(id)).toBe(false);
        engine.proposeConnection(selection.reverse());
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
  expect(routes).toBeGreaterThanOrEqual(4);
});
