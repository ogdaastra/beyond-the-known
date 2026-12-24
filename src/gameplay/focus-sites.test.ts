import { PerspectiveCamera } from 'three';
import { expect, it, vi } from 'vitest';
import {
  discoveryDefinitionSchema,
  discoveryId,
  entityId,
  puzzleId,
  type DiscoveryId,
  type EntityId,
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
  const find = vi.fn((id: EntityId) =>
    id === entityId('shell_1') ? discoveryId('test_alive') : null,
  );
  const sites = new FocusSites({ register: focus }, { register: scan, find });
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
  /** The scanner writes a find down by itself, and then says so. */
  const study = (target: EntityId) => {
    const id = discoveryId(target);
    bus.emit('scanner:scan-completed', { target, discovery: record(id) ? id : null });
  };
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
    study,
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
  const { sites, bus, save, cue, notice, study, focus, scan, unregister, discoveries } = fixture();
  for (const verb of ['listen', 'read'] as const) {
    const def = discoveries.find((d) => d.trigger === verb);
    if (!def) throw new Error('Missing site');
    expect(focus).toHaveBeenCalledWith(def.id, 'scan', expect.anything());
    for (let i = 0; i < 2; i++) study(entityId(def.id));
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
  const { sites, bus, isDown, clock, camera, save, record, cue, study } = fixture();
  camera.position.z = 20;
  isDown.mockReturnValue(true);
  const target = entityId('test_listen');
  const focus = () => {
    bus.emit('interaction:focus-changed', { target, verb: 'scan' });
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
  study(target);
  sites.update(1);
  expect(record).toHaveBeenCalledTimes(2);
  expect(save).toHaveBeenCalledOnce();
});

it('changes the response at the eye boundary, including held listening', () => {
  const { sites, bus, isDown, camera, cue, save, study } = fixture();
  camera.position.z = 20;
  const target = entityId('test_listen');
  bus.emit('player:medium-changed', { medium: 'water', depth: 1 });
  bus.emit('interaction:focus-changed', { target, verb: 'scan' });
  isDown.mockReturnValue(true);
  sites.update(1);
  expect(cue).toHaveBeenCalledExactlyOnceWith({ cue: 'water_current', position: [0, 0, 0] });
  bus.emit('player:medium-changed', { medium: 'air', depth: 0 });
  study(target);
  expect(cue).toHaveBeenLastCalledWith({ cue: 'range_pulse', position: [0, 0, 0] });
  expect(save).toHaveBeenCalledOnce();
});

it('uses the restored medium even if the eye was submerged before registration', () => {
  const { study, cue } = fixture(true);
  study(entityId('test_read'));
  expect(cue).toHaveBeenCalledExactlyOnceWith({ cue: 'water_current', position: [0, 0, 0] });
});

it('binds the second region and keeps the two physical sources separate', () => {
  const { bus, record, save, focus, scan } = fixture(true, 'submerged_ruins');
  expect(focus).toHaveBeenCalledTimes(3);
  expect(scan).toHaveBeenCalledTimes(3);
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
  const { bus, save, sites, camera, study } = fixture();
  const moment = vi.fn();
  bus.on('story:moment-experienced', moment);
  for (const verb of ['read', 'listen'] as const) {
    for (const replay of [false, true]) {
      study(entityId('test_' + verb));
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
