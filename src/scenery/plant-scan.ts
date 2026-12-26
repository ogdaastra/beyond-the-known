import { Matrix4, Vector3, type BufferGeometry } from 'three';
import {
  discoveryId,
  entityId,
  SYSTEM_ORDER,
  type DiscoveryId,
  type EntityId,
  type GameServices,
  type GameSystem,
  type ScanLight,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import { SCAN_REACH } from '../core/scan-reach';
import { kinds, pageOf, type Kind } from './kinds';
import type { Scenery, Stand } from './scenery';
import { swayOf } from './skin';

/** Metres to walk before looking again for what stands around, and seconds until more has grown. */
const PACE = 3;
const AGAIN = 1;
/** Seconds that the look has to rest on one before the scanner takes notice. */
const DWELL = 0.15;
/** What the scanner knows a kind by. Some have a page that is found in one place as well. */
const growing = (page: string) => `growing_${page}`;
/** Asked for each kind in every frame, so it is written down once. */
const pages = new Map(kinds.map((kind) => [kind, pageOf(kind) ?? '']));
const pageFor = (kind: Kind) => pages.get(kind) ?? '';
/** Pieces that a form is cut into, from one end to the other. */
const BANDS = 8;

export interface PlantScanOptions {
  readonly watch: (
    id: EntityId,
    discovery: DiscoveryId,
    site: {
      readonly position: Vec3;
      readonly radius: number;
      readonly aim: number;
      readonly girth: number;
      readonly yields: true;
      readonly common: true;
    },
  ) => Unsubscribe;
}

/**
 * Boxes that cover a form from one end to the other, six numbers each. One box round all of it would
 * be mostly air, for a trunk with a wide crown.
 */
export function bandsOf(form: BufferGeometry): Float32Array {
  const at = form.getAttribute('position');
  const index = form.getIndex();
  form.computeBoundingBox();
  const { min, max } = form.boundingBox ?? { min: new Vector3(), max: new Vector3() };
  const [low, high] = [min.toArray(), max.toArray()];
  const sizes = high.map((v, k) => v - (low[k] ?? 0));
  const axis = sizes.indexOf(Math.max(...sizes));
  const [from, step] = [low[axis] ?? 0, Math.max(1e-6, (sizes[axis] ?? 0) / BANDS)];
  const bands = new Float32Array(BANDS * 6);
  for (let b = 0; b < BANDS; b++) bands.set([1e9, 1e9, 1e9, -1e9, -1e9, -1e9], b * 6);
  const a = new Vector3();
  const face = [0, 0, 0, 0, 0, 0];
  const count = index?.count ?? at.count;
  for (let i = 0; i + 2 < count; i += 3) {
    face.fill(Infinity, 0, 3).fill(-Infinity, 3);
    for (let n = 0; n < 3; n++) {
      a.fromBufferAttribute(at, index ? index.getX(i + n) : i + n);
      for (let k = 0; k < 3; k++) {
        const v = a.getComponent(k);
        face[k] = Math.min(face[k] ?? v, v);
        face[k + 3] = Math.max(face[k + 3] ?? v, v);
      }
    }
    const band = (v = 0) => Math.min(BANDS - 1, Math.max(0, Math.floor((v - from) / step)));
    for (let b = band(face[axis]); b <= band(face[axis + 3]); b++)
      for (let k = 0; k < 3; k++) {
        const [lo, hi] = [b * 6 + k, b * 6 + k + 3];
        const [below, above] =
          k === axis ? [from + b * step, from + (b + 1) * step] : [-Infinity, Infinity];
        bands[lo] = Math.min(bands[lo] ?? 0, Math.max(below, face[k] ?? 0));
        bands[hi] = Math.max(bands[hi] ?? 0, Math.min(above, face[k + 3] ?? 0));
      }
  }
  return bands;
}

/**
 * Metres along a look to where it meets one of these, or null where it goes past. `slack` is how far
 * past it can go. Whoever is already inside a box looks out of it at something else.
 */
export function meet(
  bands: Float32Array,
  /** From the world to the form. */
  inverse: Matrix4,
  eye: Vector3,
  gaze: Vector3,
  slack: number,
): number | null {
  const e = inverse.elements;
  let nearest = Infinity;
  for (let b = 0; b < bands.length; b += 6) {
    let [enter, leave] = [-Infinity, Infinity];
    for (let k = 0; k < 3; k++) {
      const [x, y, z] = [e[k] ?? 0, e[k + 4] ?? 0, e[k + 8] ?? 0];
      const from = x * eye.x + y * eye.y + z * eye.z + (e[k + 12] ?? 0);
      const along = x * gaze.x + y * gaze.y + z * gaze.z;
      const room = slack * Math.sqrt(x * x + y * y + z * z);
      const low = (bands[b + k] ?? 0) - room;
      const high = (bands[b + k + 3] ?? 0) + room;
      if (Math.abs(along) < 1e-9) {
        if (from < low || from > high) enter = Infinity;
        continue;
      }
      const [one, two] = [(low - from) / along, (high - from) / along];
      enter = Math.max(enter, Math.min(one, two));
      leave = Math.min(leave, Math.max(one, two));
    }
    if (enter > 0 && enter <= leave) nearest = Math.min(nearest, enter);
  }
  return nearest === Infinity ? null : nearest;
}

interface Found {
  readonly stand: Stand;
  readonly row: number;
  readonly page: string;
  readonly far: number;
}

/**
 * Lets the scanner find whatever grows, a kind at a time: the plant that the look is on, for as long
 * as that kind has no page in the journal. There are far too many of them for shapes of their own.
 */
export class PlantScan implements GameSystem {
  readonly id = 'plant-scan';
  // The animals look where somebody is looking at about the same time.
  readonly order = SYSTEM_ORDER.gameplay - 1;
  private services: GameServices | null = null;
  private readonly spots = new Map<string, [number, number, number]>();
  private readonly bands = new Map<BufferGeometry, Float32Array>();
  private readonly off: Unsubscribe[] = [];
  private stands: Stand[] = [];
  private readonly here = new Vector3(Infinity, 0, 0);
  private since = 0;
  private found: Found | null = null;
  private rested = 0;
  private light: { readonly id: string; readonly form: NonNullable<ScanLight['form']> } | null =
    null;
  private readonly eye = new Vector3();
  private readonly gaze = new Vector3();
  private readonly pose = new Matrix4();

  constructor(
    private readonly scenery: Pick<Scenery, 'about' | 'ways'>,
    private readonly options: PlantScanOptions,
  ) {}

  init(services: GameServices): void {
    this.services = services;
    for (const page of new Set(pages.values())) {
      if (!page || !services.content.discovery(discoveryId(page))) continue;
      const position: [number, number, number] = [Infinity, 0, 0];
      this.spots.set(page, position);
      this.off.push(
        this.options.watch(entityId(growing(page)), discoveryId(page), {
          position,
          radius: SCAN_REACH,
          aim: 0,
          girth: 0.3,
          yields: true,
          common: true,
        }),
      );
    }
    services.render.readyScanLight?.(this.scenery.ways());
  }

  /** The one that the scanner is on, as it is drawn. */
  form(id: string): ScanLight['form'] {
    return this.light && growing(this.light.id) === id ? this.light.form : null;
  }

  update(dt: number): void {
    const { services, eye, gaze, here, found: before } = this;
    if (!services || services.clock.paused) return;
    const { camera } = services.render;
    camera.getWorldPosition(eye);
    camera.getWorldDirection(gaze);
    this.since += dt;
    if (!(here.distanceTo(eye) < PACE) || this.since > AGAIN) {
      this.since = 0;
      here.copy(eye);
      this.stands = this.scenery
        .about(eye, SCAN_REACH + PACE)
        .filter(({ kind }) => this.spots.has(pageFor(kind)));
    }
    const fresh = this.stands.filter(
      ({ kind }) => !services.discovery.isRecorded(discoveryId(pageFor(kind))),
    );
    this.stands = fresh;
    const scanning = services.input.isDown('scan');
    // The one that was looked at stays the one, even if a leaf of another comes in front of it.
    const same =
      before && fresh.includes(before.stand) && this.look(before.stand, before.row, 0.12);
    const found = same ? { ...before, far: same } : this.search(fresh);
    if (before && before.page !== found?.page) {
      const spot = this.spots.get(before.page);
      if (spot) spot[0] = Infinity;
      this.rested = 0;
    }
    this.found = found;
    if (!found) return;
    this.rested += dt;
    if (this.rested < DWELL && !scanning) return;
    const spot = this.spots.get(found.page);
    if (!spot) return;
    eye.addScaledVector(gaze, found.far).toArray(spot);
    if (this.light?.id === found.page && same) return;
    const { stand, row } = found;
    this.light = {
      id: found.page,
      form: {
        geometry: stand.form,
        matrix: new Matrix4().fromArray(stand.rows, row * 16),
        sways: swayOf(stand.kind, stand.material),
      },
    };
  }

  private search(stands: readonly Stand[]): Found | null {
    const { eye, gaze } = this;
    let best: Found | null = null;
    for (const stand of stands) {
      const { rows, count, span, kind } = stand;
      for (let row = 0; row < count; row++) {
        const at = row * 16;
        const dx = (rows[at + 12] ?? 0) - eye.x;
        const dy = (rows[at + 13] ?? 0) - eye.y;
        const dz = (rows[at + 14] ?? 0) - eye.z;
        let long = 0;
        for (let k = 0; k < 12; k += 4)
          long = Math.max(
            long,
            (rows[at + k] ?? 0) ** 2 + (rows[at + k + 1] ?? 0) ** 2 + (rows[at + k + 2] ?? 0) ** 2,
          );
        const wide = span * Math.sqrt(long) + 0.3;
        const along = Math.min(SCAN_REACH, Math.max(0, dx * gaze.x + dy * gaze.y + dz * gaze.z));
        const off =
          (dx - along * gaze.x) ** 2 + (dy - along * gaze.y) ** 2 + (dz - along * gaze.z) ** 2;
        if (off > wide * wide) continue;
        const far = this.look(stand, row);
        if (far === null || far >= (best?.far ?? Infinity)) continue;
        best = { stand, row, far, page: pageFor(kind) };
      }
    }
    return best;
  }

  /** Metres to where the look meets this one, or null. */
  private look({ form, rows }: Stand, row: number, more = 0): number | null {
    let bands = this.bands.get(form);
    if (!bands) this.bands.set(form, (bands = bandsOf(form)));
    const inverse = this.pose.fromArray(rows, row * 16);
    // Thin stems move about, and are hard to hold a scanner on.
    const { eye, gaze } = this;
    const e = inverse.elements;
    const foot = Math.hypot(e[12] - eye.x, e[13] - eye.y, e[14] - eye.z);
    const slack = 0.04 + 0.008 * Math.min(foot, SCAN_REACH) + more;
    const far = meet(bands, inverse.invert(), eye, gaze, slack);
    return far !== null && far <= SCAN_REACH ? far : null;
  }

  dispose(): void {
    for (const off of this.off.splice(0)) off();
    this.services = null;
    this.stands = [];
    this.found = this.light = null;
  }
}
