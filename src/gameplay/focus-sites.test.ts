import { PerspectiveCamera } from 'three';
import { expect, it, vi } from 'vitest';
import {
  discoveryDefinitionSchema,
  discoveryId,
  entityId,
  puzzleId,
  type DiscoveryId,
} from '../contracts';
import { TypedEventBus } from '../core';
import { FocusSites } from './focus-sites';

function fixture(submerged = false, region = 'arrival_basin') {
  const bus = new TypedEventBus();
  const camera = new PerspectiveCamera();
  const clock = { paused: false };
  const entries = new Set<DiscoveryId>();
  const record = vi.fn((id: DiscoveryId) => {
    if (entries.has(id)) return false;
    entries.add(id);
    return true;
  });
  const save = vi.fn(),
    cue = vi.fn(),
    notice = vi.fn();
  bus.on('save:requested', save);
  bus.on('audio:cue', cue);
  bus.on('ui:notification', notice);
  const discoveries = ['listen', 'scan', 'proximity', 'read', 'interact'].map((trigger) =>
    discoveryDefinitionSchema.parse({
      schemaVersion: 1,
      type: 'location',
      region,
      id:
        trigger === 'interact'
          ? region === 'arrival_basin'
            ? 'basin_sealed_aperture'
            : 'ruins_flooded_sluice_gate'
          : 'test_' + trigger,
      title: 'Test',
      observation: 'Test',
      trigger,
      location: { position: [0, 0, 0], radius: 3 },
      spoilerTier: 0,
    }),
  );
  const unregister = vi.fn();
  const focus = vi.fn(() => unregister),
    scan = vi.fn(() => unregister);
  const sites = new FocusSites({ register: focus }, { register: scan });
  const bundle = {
    discoveries,
    regions: [],
    puzzles: [],
    patterns: [],
    insights: [],
    creatures: [],
    structures: [],
  };
  const isDown = vi.fn(() => false);
  sites.init({
    input: { isDown },
    clock,
    bus,
    world: {
      sampleWater: () => ({ submerged, surfaceY: 0, depth: submerged ? 1 : 0, current: null }),
    },
    render: { camera },
    content: { bundle },
    discovery: { record, isRecorded: (id) => entries.has(id) },
  });
  return {
    isDown,
    sites,
    clock,
    camera,
    bus,
    entries,
    record,
    save,
    cue,
    notice,
    focus,
    scan,
    unregister,
    discoveries,
  };
}
it('records once on approach, ignores pauses and revisits after a slot change', () => {
  const { sites, clock, camera, entries, save, cue, discoveries } = fixture();
  const site = discoveries.find((d) => d.trigger === 'proximity')?.location;
  if (!site) throw new Error('Missing location');
  camera.position.fromArray(site.position);
  clock.paused = true;
  sites.update(1);
  expect(entries.size).toBe(0);
  clock.paused = false;
  sites.update(0.25);
  sites.update(0.25);
  expect(save).toHaveBeenCalledOnce();
  expect(cue).toHaveBeenCalledOnce();
  entries.clear();
  sites.update(0.25);
  expect(entries.size).toBe(1);
});
it('supports repeat feedback without duplicate checkpoints and cleans up bindings', () => {
  const { sites, bus, save, cue, notice, record, focus, scan, unregister, discoveries } = fixture();
  for (const verb of ['listen', 'read'] as const) {
    const def = discoveries.find((d) => d.trigger === verb);
    if (!def) throw new Error('Missing site');
    const target = entityId(def.id);
    for (let i = 0; i < 2; i++) bus.emit('interaction:performed', { target, verb });
    expect(record).toHaveBeenCalledWith(discoveryId(def.id));
  }
  expect(save).toHaveBeenCalledTimes(2);
  expect(cue).toHaveBeenCalledTimes(4);
  expect(notice).toHaveBeenCalledTimes(2);
  sites.dispose();
  expect(unregister).toHaveBeenCalledTimes(focus.mock.calls.length + scan.mock.calls.length);
  bus.emit('scanner:scan-completed', { target: entityId('none'), discovery: discoveryId('none') });
  expect(save).toHaveBeenCalledTimes(2);
});
it('records a physical solution before the mechanism owns its single checkpoint', () => {
  const { bus, record, save } = fixture();
  const puzzle = puzzleId('puz_basin_upper_conduit');
  bus.emit('puzzle:state-changed', { puzzle, state: 'active' });
  expect(record).not.toHaveBeenCalled();
  bus.emit('puzzle:state-changed', { puzzle, state: 'solved' });
  expect(record).toHaveBeenCalledExactlyOnceWith(discoveryId('basin_sealed_aperture'));
  expect(save).not.toHaveBeenCalled();
});

it('requires sustained receiver focus and never double-saves an overlapping action', () => {
  const { sites, bus, isDown, clock, camera, save, record, cue } = fixture();
  camera.position.z = 20;
  isDown.mockReturnValue(true);
  const target = entityId('test_listen');
  const focus = () => {
    bus.emit('interaction:focus-changed', { target, verb: 'listen' });
  };
  focus();
  sites.update(0.6);
  clock.paused = true;
  sites.update(1);
  clock.paused = false;
  sites.update(0.6);
  bus.emit('interaction:focus-changed', { target: null, verb: null });
  sites.update(1);
  focus();
  sites.update(0.6);
  expect(record).not.toHaveBeenCalled();
  sites.update(0.4);
  sites.update(1);
  expect(record).toHaveBeenCalledOnce();
  expect(save).toHaveBeenCalledOnce();
  expect(cue).not.toHaveBeenCalled();
  focus();
  bus.emit('interaction:performed', { target, verb: 'listen' });
  sites.update(1);
  expect(record).toHaveBeenCalledTimes(2);
  expect(save).toHaveBeenCalledOnce();
});

it('changes the response at the eye boundary, including held listening', () => {
  const { sites, bus, isDown, camera, cue, save } = fixture();
  camera.position.z = 20;
  const target = entityId('test_listen');
  bus.emit('player:medium-changed', { medium: 'water', depth: 1 });
  bus.emit('interaction:focus-changed', { target, verb: 'listen' });
  isDown.mockReturnValue(true);
  sites.update(1);
  expect(cue).toHaveBeenCalledExactlyOnceWith({ cue: 'water_current', position: [0, 0, 0] });
  bus.emit('player:medium-changed', { medium: 'air', depth: 0 });
  bus.emit('interaction:performed', { target, verb: 'listen' });
  expect(cue).toHaveBeenLastCalledWith({ cue: 'range_pulse', position: [0, 0, 0] });
  expect(save).toHaveBeenCalledOnce();
});

it('uses the restored medium even if the eye was submerged before registration', () => {
  const { bus, cue } = fixture(true);
  bus.emit('interaction:performed', { target: entityId('test_read'), verb: 'read' });
  expect(cue).toHaveBeenCalledExactlyOnceWith({ cue: 'water_current', position: [0, 0, 0] });
});

it('binds the second region and keeps the two physical sources separate', () => {
  const { bus, record, save, focus, scan } = fixture(true, 'submerged_ruins');
  expect(focus).toHaveBeenCalledTimes(3);
  expect(scan).toHaveBeenCalledOnce();
  const puzzle = puzzleId('puz_ruins_resonance_sluice');
  bus.emit('puzzle:state-changed', {
    puzzle: puzzleId('puz_basin_upper_conduit'),
    state: 'solved',
  });
  bus.emit('puzzle:state-changed', { puzzle, state: 'active' });
  expect(record).not.toHaveBeenCalled();
  bus.emit('puzzle:state-changed', { puzzle, state: 'solved' });
  expect(record).toHaveBeenCalledExactlyOnceWith(discoveryId('ruins_flooded_sluice_gate'));
  expect(save).not.toHaveBeenCalled();
});

it('presents active records once per action and distinguishes a revisit', () => {
  const { bus, save, sites, camera } = fixture();
  const moment = vi.fn();
  bus.on('story:moment-experienced', moment);
  for (const verb of ['read', 'listen'] as const) {
    const target = entityId('test_' + verb);
    for (const replay of [false, true]) {
      bus.emit('interaction:performed', { target, verb });
      expect(moment).toHaveBeenLastCalledWith(
        expect.objectContaining({ kind: verb, replay, text: 'Test' }),
      );
    }
  }
  camera.position.set(0, 0, 0);
  sites.update(0.25);
  sites.update(0.25);
  expect(moment).toHaveBeenLastCalledWith(
    expect.objectContaining({ kind: 'witness', replay: false }),
  );
  expect(moment).toHaveBeenCalledTimes(5);
  expect(save).toHaveBeenCalledTimes(3);
});
