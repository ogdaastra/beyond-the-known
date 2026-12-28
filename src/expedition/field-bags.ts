import { Color, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial } from 'three';
import {
  audioCueId,
  entityId,
  type EntityId,
  type GameServices,
  type InteractionVerb,
  type ItemDefinition,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import type { Expedition } from './expedition';
import { Forge } from './forge';
import type { Bag } from './survival';

const VIEW = 260;
/** What stays with whoever wakes up again. */
const keeps = new Set<ItemDefinition['category']>(['equipment', 'supply', 'keepsake']);
/** More than this and the oldest is folded into the next, so nothing is ever lost. */
const LIMIT = 6;
/** The most of one material that a bag can be saved with. */
const HEAP = 999;
const MAST = 2.3;

interface Registrar {
  register(
    id: EntityId,
    verb: InteractionVerb,
    site?: { readonly position: Vec3; readonly radius: number; readonly aim?: number },
    label?: () => { readonly text: string; readonly blocked?: boolean },
  ): Unsubscribe;
}

/** A roll-top bag on its side, strapped to a whip that can be seen over a dune. */
const bagModel = () =>
  new Forge(0.3)
    .rock(0xd9793a, 0.3, { at: [0, 0.2, 0], scale: [1.35, 0.72, 0.85] }, 2)
    .rock(0xe9dcb8, 0.17, { at: [0.36, 0.25, 0], scale: [0.55, 0.9, 1.05] }, 1)
    .hoop(0x32404a, 0.25, 0.032, 14, { at: [-0.14, 0.2, 0], turn: [0, Math.PI / 2, 0] })
    .hoop(0x32404a, 0.24, 0.032, 14, { at: [0.14, 0.2, 0], turn: [0, Math.PI / 2, 0] })
    .box(0x9aa7ad, [0.07, 0.05, 0.09], { at: [-0.14, 0.44, 0] })
    .box(0x9aa7ad, [0.07, 0.05, 0.09], { at: [0.14, 0.43, 0] })
    .tube(0x39474f, 0.009, 0.016, MAST, 5, { at: [-0.34, MAST / 2 + 0.1, 0.05] })
    .build(0.34);

const quarters = [
  'straight ahead',
  'ahead, to the right',
  'to the right',
  'behind you, to the right',
  'behind you',
  'behind you, to the left',
  'to the left',
  'ahead, to the left',
] as const;
/** "40 m behind you, to the left". Not everybody has a compass yet. */
export function whereabouts([x, , z]: Vec3, yaw: number, [tx, , tz]: Vec3): string {
  const metres = Math.round(Math.hypot(tx - x, tz - z) / 5) * 5;
  const turn = (Math.atan2(tx - x, z - tz) + yaw) / (2 * Math.PI);
  const quarter = quarters[((Math.round(turn * 8) % 8) + 8) % 8] ?? quarters[0];
  return metres < 5 ? 'right here' : `${String(metres)} m ${quarter}`;
}

/** Materials left where somebody fell, in the one mode that leaves them. */
export class FieldBags {
  private services: GameServices | null = null;
  private readonly root = new Group();
  private readonly model = bagModel();
  private readonly bulb = new Forge(0).rock(0xffffff, 0.06, {}, 1).build(0.001);
  private readonly cloth = new MeshLambertMaterial({ vertexColors: true });
  private readonly lamp = new MeshBasicMaterial({ fog: false });
  private readonly glow = new Color(0xffb45c);
  private readonly off: Unsubscribe[] = [];
  private release: Unsubscribe[] = [];

  constructor(
    private readonly kit: Expedition,
    private readonly interactions: Registrar,
    private readonly still: () => boolean,
  ) {}

  init(services: GameServices): void {
    this.services = services;
    this.root.name = 'field-bags';
    services.render.add(this.root, 'world');
    this.off.push(
      services.bus.on('interaction:performed', ({ target }) => {
        const index = this.kit.survival.bags.findIndex((_, i) => this.name(i) === target);
        if (index >= 0) this.empty(services, index);
      }),
    );
    this.refresh();
  }

  private name(index: number): EntityId {
    return entityId(`field_bag_${String(index)}`);
  }

  /** Everything that is not worn, meant for an emergency or a present. Returns how many things were left. */
  drop(position: Vec3): number {
    const { kit } = this;
    const { bags } = kit.survival;
    const items = new Map<string, number>();
    for (const slot of kit.pack.contents()) {
      const category = kit.items.get(slot?.item ?? '')?.category;
      if (!slot || !category || keeps.has(category)) continue;
      items.set(slot.item, (items.get(slot.item) ?? 0) + slot.count);
    }
    if (!items.size) return 0;
    const list = [...items].map(([item, count]) => ({ item, count }));
    kit.pack.remove(list);
    bags.push({ position: [...position], items: list });
    const oldest = bags.length > LIMIT ? bags.shift() : undefined;
    // One heap for each material, or a bag that nobody ever fetches grows past what can be saved.
    if (oldest) for (const heap of oldest.items) this.heap(bags[0]?.items ?? [], heap);
    this.refresh();
    return list.length;
  }

  private heap(items: Bag['items'], { item, count }: Bag['items'][number]): void {
    const same = items.find((other) => other.item === item && other.count + count <= HEAP);
    if (same) same.count += count;
    else items.push({ item, count });
  }

  /** Take what there is room for. The rest waits. */
  private empty({ bus }: GameServices, index: number): void {
    const { kit } = this;
    const bag = kit.survival.bags[index];
    if (!bag) return;
    const left: Bag['items'] = [];
    for (const { item, count } of bag.items) {
      const stack = kit.stackSize(item);
      let rest = count;
      while (rest > 0 && kit.reclaim([{ item, count: Math.min(rest, stack) }]))
        rest -= Math.min(rest, stack);
      if (rest) left.push({ item, count: rest });
    }
    bag.items = left;
    bus.emit('ui:notification', {
      kind: 'system',
      text: left.length
        ? 'No room for the rest. The bag stays here.'
        : 'You have your things back.',
    });
    bus.emit('audio:cue', { cue: audioCueId('item_gained'), position: bag.position });
    if (!left.length) kit.survival.bags.splice(index, 1);
    this.refresh();
    bus.emit('save:requested', { reason: 'checkpoint' });
  }

  refresh(): void {
    for (const off of this.release.splice(0)) off();
    this.root.clear();
    for (const [index, { position }] of this.kit.survival.bags.entries()) {
      const place = new Group();
      const bulb = new Mesh(this.bulb, this.lamp);
      bulb.position.set(-0.34, MAST + 0.24, 0.05);
      place.add(new Mesh(this.model, this.cloth), bulb);
      place.position.set(...position);
      place.rotation.y = position[0] * 1.7;
      this.root.add(place);
      this.release.push(
        this.interactions.register(
          this.name(index),
          'use',
          { position, radius: 3, aim: 0.3 },
          () => ({ text: 'Take your things back' }),
        ),
      );
    }
  }

  update({ clock, render }: GameServices): void {
    if (!this.root.children.length) return;
    const beat = this.still() ? 0.9 : 0.35 + Math.max(0, Math.sin(clock.elapsed * 2.4)) ** 4;
    this.lamp.color.copy(this.glow).multiplyScalar(beat);
    const { x, z } = render.camera.position;
    for (const place of this.root.children)
      place.visible = Math.hypot(place.position.x - x, place.position.z - z) < VIEW;
  }

  dispose(): void {
    for (const off of [...this.off.splice(0), ...this.release.splice(0)]) off();
    this.services?.render.remove(this.root);
    this.services = null;
    for (const shape of [this.model, this.bulb]) shape.dispose();
    this.cloth.dispose();
    this.lamp.dispose();
  }
}
