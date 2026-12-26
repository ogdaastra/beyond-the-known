import { expect, it } from 'vitest';
import {
  discoveryId,
  storySliceSchema,
  saveSlotId,
  type FindingAdded,
  type GameEventMap,
} from '../contracts';
import { SimulationClock, TypedEventBus, createContentService, parseContent } from '../core';
import mockDiscoveries from '../../content/_mock/discoveries/mock_discoveries.json';
import mockInsights from '../../content/_mock/insights/mock_insights.json';
import mockRegions from '../../content/_mock/regions/mock_regions.json';
import { DiscoveryEngine } from './discovery-engine';
import { Findings } from './findings';

const [signalA, symbolA, signalB] = ['mock_signal_a', 'mock_symbol_a', 'mock_signal_b'].map((id) =>
  discoveryId(id),
) as [
  ReturnType<typeof discoveryId>,
  ReturnType<typeof discoveryId>,
  ReturnType<typeof discoveryId>,
];
const story = storySliceSchema.parse({
  schemaVersion: 1,
  id: 'mock_story',
  title: 'Mock',
  regions: ['mock_range'],
  opening: {
    title: 'Mock',
    subtitle: 'Mock',
    beats: [{ id: 'beat', text: 'Mock.', durationSeconds: 1 }],
  },
  threads: [
    {
      id: 'mock_thread',
      title: 'A question',
      question: 'What is it?',
      leads: [
        { discovery: signalB, text: 'Deep.', depth: 90 },
        { discovery: symbolA, text: 'Shallow.', depth: 5 },
      ],
      also: [signalA],
      answer: 'mock_insight_shared_rhythm',
    },
  ],
  depths: [
    { id: 'top', name: 'Top', from: 0, to: 28 },
    { id: 'middle', name: 'Middle', from: 28, to: 50 },
    { id: 'bottom', name: 'Bottom', from: 50, to: 140 },
  ],
  spoilerTier: 0,
});

function setup(discoveries: unknown = mockDiscoveries) {
  const { bundle } = parseContent(
    [
      { path: 'content/_mock/regions/r.json', data: mockRegions },
      { path: 'content/_mock/discoveries/d.json', data: discoveries },
      { path: 'content/_mock/insights/i.json', data: mockInsights },
    ],
    'mock',
  );
  const bus = new TypedEventBus<GameEventMap>();
  const content = createContentService({ ...bundle, story: [story] });
  const engine = new DiscoveryEngine({ content, bus, clock: new SimulationClock() });
  const findings = new Findings({ content, bus, discovery: engine, reach: () => 28 });
  const news: FindingAdded[] = [];
  bus.on('findings:added', (added) => news.push(added));
  findings.init();
  const dive = (depth: number) => {
    bus.emit('player:dive-changed', { depth, breath: 1, phase: 'submerged' });
  };
  return { bus, engine, findings, news, dive };
}
const told = (news: readonly FindingAdded[]) => news.map(({ entry, id }) => `${entry} ${id}`);

it('opens a question with whichever find comes first, and answers it in any order', () => {
  for (const order of [
    [signalA, symbolA],
    [symbolA, signalA],
  ]) {
    const { engine, findings, news } = setup();
    expect(findings.threads()).toEqual([]);
    engine.record(order[0] ?? signalA);
    expect(findings.threads()[0]).toMatchObject({ state: 'open', findings: [order[0]] });
    engine.record(order[1] ?? signalA);
    expect(findings.threads()[0]).toMatchObject({
      state: 'answered',
      findings: order,
      realisations: [{ id: 'mock_insight_shared_rhythm' }],
    });
    expect(told(news)).toEqual([
      `finding ${String(order[0])}`,
      'thread mock_thread',
      `finding ${String(order[1])}`,
      'realisation mock_insight_shared_rhythm',
    ]);
  }
});

it('offers what is still to be found, shallowest first, and says what the suit bears', () => {
  const { engine, findings } = setup();
  engine.record(signalA);
  expect(findings.threads()[0]?.leads).toEqual([
    { text: 'Shallow.', depth: 5, reachable: true },
    { text: 'Deep.', depth: 90, reachable: false },
  ]);
  engine.record(symbolA);
  expect(findings.threads()[0]?.leads).toHaveLength(1);
});

it('says once when a deeper layer is reached, and keeps the deepest', () => {
  const { findings, news, dive } = setup();
  for (const depth of [10, 27, 29, 4, 31, 20]) dive(depth);
  expect(told(news)).toEqual(['depth middle']);
  expect(findings.depths()).toMatchObject({ deepest: 31, reach: 28 });
  expect(findings.depths().bands.map((band) => band.reached)).toEqual([true, true, false]);
  // Straight down past two of them, as a vessel may.
  dive(60);
  expect(told(news)).toEqual(['depth middle', 'depth bottom']);
});

it('keeps what has been looked at with the save, and never makes news of loading one', () => {
  const { engine, findings, dive } = setup();
  engine.record(signalA);
  engine.record(symbolA);
  findings.markSeen(signalA);
  findings.markSeen('never_found');
  dive(33);
  const next = setup();
  next.engine.saveProvider().restore(engine.saveProvider().capture());
  next.findings.saveProvider().restore(findings.saveProvider().capture());
  next.bus.emit('save:loaded', { slot: saveSlotId('slot_1') });
  expect(next.findings.entries().map(({ id, fresh }) => [id, fresh])).toEqual([
    [signalA, false],
    [symbolA, true],
  ]);
  expect(next.findings.depths().deepest).toBe(33);
  expect(next.news).toEqual([]);
});

it('takes everything in a save from before it as looked at', () => {
  const { engine } = setup();
  engine.record(signalA);
  engine.record(symbolA);
  const next = setup();
  next.findings.saveProvider().reset?.();
  next.engine.saveProvider().restore(engine.saveProvider().capture());
  next.bus.emit('save:loaded', { slot: saveSlotId('slot_1') });
  expect(next.findings.entries().some((entry) => entry.fresh)).toBe(false);
  next.engine.record(signalB);
  expect(next.findings.entries().at(-1)?.fresh).toBe(true);
});

it('keeps the name of whatever left a trace back until that animal is on record', () => {
  const { engine, findings } = setup(
    mockDiscoveries.map((def) => ({
      ...def,
      ...(def.id === signalA && { trace: signalB }),
      ...(def.id === signalB && { title: 'Night bus', species: 'Decaremis longissima' }),
    })),
  );
  const species = () => findings.entries().find(({ id }) => id === signalA)?.species;
  engine.record(signalA);
  expect(species()).toBe('Not identified yet');
  engine.record(symbolA);
  engine.record(signalB);
  expect(species()).toBe('Night bus, Decaremis longissima');
});
