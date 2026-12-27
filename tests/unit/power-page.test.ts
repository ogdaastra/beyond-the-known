import { beforeEach, expect, it } from 'vitest';
import { moduleDefinitionSchema, type SkyService } from '../../src/contracts';
import { daylightAt, SKY_POLE, sunAt } from '../../src/world/sky';
import { Habitats, type Home, type Piece } from '../../src/expedition/habitats';
import { lightOn, outlook } from '../../src/expedition/power-page';
import { Reserve } from '../../src/expedition/reserve';

const files = import.meta.glob<unknown[]>('../../content/modules/*.json', {
  eager: true,
  import: 'default',
});
const modules = Object.values(files)
  .flat()
  .map((entry) => moduleDefinitionSchema.parse(entry));

let clock = 0;
beforeEach(() => {
  clock = 0;
});
const piece = (id: number, module: string, depth = 0): Piece => ({
  ...{ id, module, depth, x: 0, y: 0, z: 0, turn: 0 },
  ...{ host: null, bay: null },
});
function lived(...ids: string[]): { habitats: Habitats; home: Home } {
  const habitats = new Habitats(
    modules,
    () => 10,
    () => clock,
  );
  const pieces = ids.map((id, i) => piece(i + 1, id));
  habitats.restore([{ id: 1, origin: [0, 0, 0], heading: 0, charge: 50, storage: [], pieces }]);
  const [home] = habitats.homes;
  if (!home) throw new Error('No home');
  return { habitats, home };
}

it('tells the same of each piece as the home lives on, asleep and on rations too', () => {
  const { habitats, home } = lived('hab_room', 'hab_room', 'hab_solar', 'hab_garden', 'hab_lamp');
  const sum = () => home.pieces.reduce((all, one) => all + habitats.load(home, one), 0);
  const awake = sum();
  expect(awake).toBeCloseTo(0.015 * 2 + 0.015 + 0.002);
  expect(home.power.perSecond).toBeCloseTo(habitats.flow(home).made - awake);
  habitats.settleDown(home, true);
  expect(sum()).toBeLessThan(awake);
  expect(home.power.perSecond).toBeCloseTo(habitats.flow(home).made - sum());
  habitats.settleDown(home, false);
  habitats.ration(home, true);
  expect(sum()).toBeCloseTo(0.4 * 0.015 * 2);
  expect(home.power.perSecond).toBeCloseTo(habitats.flow(home).made - sum());
});

it('explains the efficiency of a panel by what is between it and the sun', () => {
  const { habitats } = lived('hab_room');
  for (const [seconds, cloud, depth] of [
    [300, 0, 0],
    [500, 0.6, 4],
    [120, 1, 12],
    [1300, 0, 3],
  ] as const) {
    const sky = {
      sun: sunAt(seconds),
      pole: SKY_POLE,
      clearlight: daylightAt(seconds, { cloud: 0, gloom: 0 }),
    } as unknown as SkyService;
    habitats.shine(daylightAt(seconds, { cloud, gloom: cloud }));
    const panel = piece(9, 'hab_solar', depth);
    const light = lightOn({ habitats, piece: panel, sky: () => sky });
    const efficiency = habitats.output(panel) / habitats.module('hab_solar').power;
    expect(light.sun * light.cloud * light.water).toBeCloseTo(efficiency);
    // It is above the picture's horizon when it is above the real one.
    expect(Math.sin(light.along) > 0).toBe(sunAt(seconds)[1] > 0);
  }
});

it('draws the sun on its way from one side to the other', () => {
  const { habitats } = lived('hab_room');
  const at = (seconds: number) => {
    const sky = { sun: sunAt(seconds), pole: SKY_POLE } as unknown as SkyService;
    return lightOn({ habitats, piece: piece(9, 'hab_solar'), sky: () => sky }).along;
  };
  const day = Array.from({ length: 400 }, (_, i) => i * 10).filter((s) => sunAt(s)[1] > 0.05);
  const dawn = day.find((s) => sunAt(s - 10)[1] <= 0.05 && s > 0) ?? NaN;
  let last = at(dawn);
  expect(last).toBeLessThan(0.6);
  for (let s = dawn + 10; sunAt(s)[1] > 0.05; s += 10) {
    expect(at(s)).toBeGreaterThan(last);
    last = at(s);
  }
  expect(last).toBeGreaterThan(Math.PI - 0.6);
});

it('measures what chargers and benches draw, and forgets it again', () => {
  const power = new Reserve(100, 0, () => clock);
  expect(power.drawing).toBe(0);
  for (; clock < 20; clock += 1 / 60) power.draw(0.5 / 60);
  expect(power.drawing).toBeCloseTo(0.5, 1);
  clock += 30;
  expect(power.drawing).toBeLessThan(0.001);
  power.draw(20);
  power.calm();
  expect(power.drawing).toBe(0);
});

it('says how long a charge lasts', () => {
  expect(outlook(40, 100, 0.5)).toBe('Full in about 2 minutes.');
  expect(outlook(100, 100, 0.5)).toBe('Fully charged.');
  expect(outlook(60, 100, -0.5)).toBe('Runs out in about 2 minutes.');
  expect(outlook(0, 100, -0.5)).toBe('Nothing is left.');
  expect(outlook(50, 100, 0)).toBe('Holding steady.');
});
