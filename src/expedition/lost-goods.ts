import { DynamicDrawUsage, InstancedMesh, Matrix4, Vector3, type BufferGeometry } from 'three';
import type { GameServices, Vec3 } from '../contracts';
import { HOARD } from '../core/hoard';
import { depositModel } from './deposit-models';
import type { Expedition } from './expedition';
import { findSkin, type FindLook } from './find-skin';
import { skin, speck } from './held-tool';
import { keepsakeLook } from './keepsakes';
import { groundOf } from './hoard-floor';
import type { Asked, GroundAsked, GroundReply, LostReply, LostShape } from './lost-shapes';
import { unpack } from './packed';

const { max, min } = Math;
/** Metres from which a copy with fewer triangles does, and then the simplest. */
const CLOSE = [2.6, 9] as const;
/** Things of one kind that are drawn at once. */
const MOST = 24;

const [RED, ORANGE, YELLOW, GREEN, BLUE, VIOLET, PINK, PALE, DARK] = [0, 1, 2, 3, 5, 6, 7, 8, 9];
/** What is not mostly the colour that it has in the pack, by the wedge that it belongs in instead. */
const looksLike: Readonly<Record<string, number>> = {
  ...{ itm_trench_iron: RED, itm_storm_cell: ORANGE, itm_evening_lamp: ORANGE },
  ...{ itm_ring_stone: ORANGE, itm_drift_silk: YELLOW, itm_spar_lens: YELLOW },
  ...{ itm_clear_membrane: YELLOW, itm_rain_nectar: GREEN, itm_survey_pick: BLUE },
  ...{ itm_clean_water: BLUE, itm_deep_flask: BLUE, itm_wide_frame: VIOLET },
  ...{ itm_still_flask: PINK, itm_brine_rose: PINK, itm_flood_array: PALE },
  ...{ itm_assembler: PALE, itm_skimmer: PALE, itm_long_skimmer: PALE, itm_wide_lamps: PALE },
  ...{ itm_field_lamp: PALE, itm_field_dressing: PALE, itm_cargo_pod: PALE },
  ...{ itm_light_bar: DARK, itm_sprung_arms: DARK, itm_iron_slate: DARK, itm_heat_tile: DARK },
  ...{ itm_second_basket: DARK, itm_camera_eye: DARK, itm_snapper: DARK, itm_core_cutter: DARK },
  itm_ballast_basalt: DARK,
};
/** What an empty one is still good for. */
const leaves: Readonly<Record<string, string>> = {
  itm_air_flask: 'itm_fused_glass',
  itm_deep_flask: 'itm_fused_glass',
  itm_ember_flask: 'itm_fired_tile',
  itm_breath_bulb: 'itm_bladder_skin',
  itm_still_flask: 'itm_bladder_skin',
  itm_clean_water: 'itm_horn_fibre',
  itm_heat_pack: 'itm_horn_fibre',
  itm_field_ration: 'itm_ribbon_weed',
  itm_drift_lamp: 'itm_fused_glass',
  itm_thumper: 'itm_copper_wire',
};
/** Whether anything is left of it once it has been used. */
export const leftOver = (item: string) => item in leaves;
export const whatIsLeft = (item: string): string | undefined => leaves[item];

/** One thing as it is to be drawn in this frame. */
export interface Laid {
  readonly item: string;
  readonly spent: boolean;
  readonly at: Vec3;
  /** Which way its top points, and how far round it is turned about that. */
  readonly up: Vec3;
  readonly turn: number;
  /** Metres to the eye. */
  readonly far: number;
}

interface Kind {
  shape: LostShape | null;
  readonly meshes: InstancedMesh[];
  shown: number;
  least: number;
}

const keyOf = (item: string, spent: boolean) => (spent ? `${item} spent` : item);

/** Things that lie about: what each of them looks like, and what somebody has who picks it up. */
export class LostGoods {
  private readonly kinds = new Map<string, Kind>();
  private readonly asked = new Map<number, Kind>();
  private readonly models = new Map<string, string>();
  private readonly solid = skin(false);
  private readonly clear = skin(true);
  private readonly finds = new Map<string, ReturnType<typeof findSkin>>();
  /** Never seen. With it in the scene, what they are made of is ready before anything is let go. */
  private readonly sample: InstancedMesh[] = [];
  private floor: InstancedMesh | null = null;
  private laying = false;
  private worker: Worker | null = null;
  private count = 0;
  private readonly pose = new Matrix4();
  private readonly over = new Vector3();
  private readonly ahead = new Vector3();
  private readonly beside = new Vector3();

  constructor(
    private readonly kit: Expedition,
    private readonly render: Pick<GameServices['render'], 'add' | 'remove'>,
    deposits: readonly {
      readonly model: string;
      readonly yields: readonly { readonly item: string }[];
    }[],
  ) {
    for (const { model, yields } of deposits)
      for (const { item } of yields) if (!this.models.has(item)) this.models.set(item, model);
    const dot = speck();
    for (const material of [this.solid, this.clear]) this.sample.push(this.batch(dot, material, 1));
  }

  private batch(shape: BufferGeometry, material: InstancedMesh['material'], most: number) {
    const mesh = new InstancedMesh(shape, material, most);
    mesh.name = 'lost';
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.count = 0;
    this.render.add(mesh, 'world');
    return mesh;
  }

  /** Whether there still is such a thing. A save may be older than this. */
  knows(item: string): boolean {
    return this.kit.items.has(item);
  }
  tint(item: string): number {
    return parseInt(this.kit.items.get(item)?.tint.slice(1) ?? '', 16) || 0x808080;
  }
  /** The wedge that it lies in, if its colour in the pack would be misleading. */
  wedge(item: string): number | null {
    return looksLike[item] ?? null;
  }
  name(item: string, spent: boolean): string {
    const name = this.kit.items.get(item)?.name ?? '';
    return spent ? `Empty ${name.toLowerCase()}` : name;
  }
  /** Metres that it is high, and half of its longest side, as soon as that is known. */
  size(item: string, spent: boolean): Pick<LostShape, 'height' | 'half'> | null {
    return this.kinds.get(keyOf(item, spent))?.shape ?? null;
  }

  /** So many of it as there is room for. */
  take(item: string, spent: boolean, count: number, charge?: number): number {
    const { kit } = this;
    const gives = spent ? whatIsLeft(item) : item;
    if (!gives) return count;
    return kit.pickUp(gives, count, charge);
  }

  /** Have it drawn by the time that somebody sees it. */
  expect(item: string, spent: boolean): Kind {
    const key = keyOf(item, spent);
    const known = this.kinds.get(key);
    if (known) return known;
    const kind: Kind = { shape: null, meshes: [], shown: 0, least: Infinity };
    this.kinds.set(key, kind);
    const { category, icon } = this.kit.items.get(item) ?? {};
    const model = (category === 'keepsake' ? icon : this.models.get(item)) ?? null;
    const worker = this.start();
    if (!worker) return kind;
    this.asked.set(++this.count, kind);
    worker.postMessage({ id: this.count, item, spent, model } satisfies Asked);
    return kind;
  }

  private start(): Worker | null {
    if (this.worker || typeof Worker === 'undefined') return this.worker;
    const worker = new Worker(new URL('./lost.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }: MessageEvent<LostReply | GroundReply>) => {
      if ('floor' in data) {
        this.lay(unpack(data.floor));
        return;
      }
      const { id, shape } = data;
      const asker = this.asked.get(id);
      this.asked.delete(id);
      if (!asker || !shape) return;
      const { levels, clear } = shape;
      asker.shape = { ...shape, levels: levels.map(unpack), clear: clear && unpack(clear) };
    };
    return (this.worker = worker);
  }

  private paint(item: string) {
    const { category = 'mineral', icon = '' } = this.kit.items.get(item) ?? {};
    const own = category === 'keepsake';
    const model = own ? icon : (this.models.get(item) ?? '');
    let material = this.finds.get(model);
    if (!material) {
      const { chips, glow }: FindLook = own ? keepsakeLook(icon) : depositModel(model);
      material = findSkin({ chips, ...(glow !== undefined && { glow }) });
      this.finds.set(model, material);
    }
    return material;
  }

  /** Everything that is to be seen in this frame. */
  show(laid: readonly Laid[]): void {
    const { kinds, pose, over, ahead, beside } = this;
    for (const kind of kinds.values()) {
      kind.shown = 0;
      kind.least = Infinity;
    }
    for (const { item, spent, at, up, turn, far } of laid) {
      const kind = this.expect(item, spent);
      const { shape, meshes } = kind;
      if (!shape || kind.shown >= MOST) continue;
      const [finest] = shape.levels;
      if (!meshes.length && finest) {
        meshes.push(
          this.batch(finest, shape.skin === 'find' ? this.paint(item) : this.solid, MOST),
        );
        if (shape.clear) meshes.push(this.batch(shape.clear, this.clear, MOST));
      }
      over.set(...up);
      ahead.set(Math.sin(turn), 0, Math.cos(turn));
      beside.crossVectors(over, ahead).normalize();
      ahead.crossVectors(beside, over);
      pose.makeBasis(beside, over, ahead).setPosition(...at);
      for (const mesh of meshes) mesh.setMatrixAt(kind.shown, pose);
      kind.shown++;
      kind.least = min(kind.least, far);
    }
    for (const { shape, meshes, shown, least } of kinds.values())
      meshes.forEach((mesh, i) => {
        mesh.count = shown;
        mesh.visible = shown > 0;
        if (!shown || !shape) return;
        mesh.instanceMatrix.needsUpdate = true;
        const level = CLOSE.filter((metres) => least > metres).length;
        const wanted = i ? null : shape.levels[max(0, level)];
        if (wanted && mesh.geometry !== wanted) mesh.geometry = wanted;
      });
  }

  /** What was laid out there long before anybody lost anything. `high` is how high the ground is. */
  hoard(shown: boolean, high: (x: number, z: number) => number | null): void {
    if (this.floor) this.floor.visible = shown;
    if (!shown || this.floor || this.laying) return;
    const ground = groundOf(high);
    const worker = ground && this.start();
    if (!worker) return;
    this.laying = true;
    worker.postMessage({ ground } satisfies GroundAsked, [ground.buffer]);
  }

  private lay(shape: BufferGeometry): void {
    const floor = (this.floor = this.batch(shape, findSkin({ chips: 0 }), 1));
    floor.name = 'hoard';
    floor.setMatrixAt(0, this.pose.makeTranslation(HOARD.at[0], HOARD.y, HOARD.at[1]));
    floor.count = 1;
  }

  dispose(): void {
    this.worker?.terminate();
    this.worker = null;
    const meshes = [...this.kinds.values()].flatMap((kind) => kind.meshes);
    for (const mesh of [...meshes, ...this.sample, ...(this.floor ? [this.floor] : [])]) {
      this.render.remove(mesh);
      mesh.dispose();
      mesh.geometry.dispose();
    }
    for (const { shape } of this.kinds.values()) {
      for (const level of shape?.levels ?? []) level.dispose();
      shape?.clear?.dispose();
    }
    for (const material of [this.solid, this.clear, ...this.finds.values()]) material.dispose();
    this.kinds.clear();
    this.finds.clear();
    this.sample.length = 0;
    this.floor = null;
  }
}
