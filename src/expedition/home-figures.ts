import { Group, type Object3D } from 'three';
import type { Vec3 } from '../contracts';
import type { Habitats, Home, Piece } from './habitats';
import { el, named } from './el';
import type { Expedition } from './expedition';
import { icon } from './icons';
import { button, type KitPage, type PageHost } from './kit-parts';
import { isSign } from './shelf-signs';
import { Shelves, type Shelf } from './shelves';

/** An animal in light, small enough to stand over a table. */
export interface Figure {
  readonly object: Object3D;
  /** Metres from end to end in life. */
  readonly metres: number;
  /** `shown` is how far it has come up out of the table, from 0 to 1. */
  update(seconds: number, shown: number): void;
  dispose(): void;
}
/** An animal that has been scanned. */
export interface Known {
  readonly id: string;
  readonly name: string;
  readonly species?: string | undefined;
  readonly note: string;
  /** Where it lives. */
  readonly region: { readonly id: string; readonly name: string };
}
/** Every animal that a table can show, and somebody to draw them. */
export interface Menagerie {
  /** In the order they were scanned. */
  known(): readonly Known[];
  figure(id: string): Figure | null;
}

/** Where the light comes out of the table. */
export const LENS = 0.79;
/** Metres from which it is worth drawing. */
const NEAR = 16;
/** Seconds that the drawing needs to get ready before anybody sees it. */
const READY = 0.5;
const RISE = 1.6;
const SINK = 0.45;

/** Which animal a table shows: the one that was chosen, or whatever was scanned last. */
export function shownBy(menagerie: Menagerie | null, piece: Pick<Piece, 'figure'>): Known | null {
  const known = menagerie?.known() ?? [];
  return known.find(({ id }) => id === piece.figure) ?? known.at(-1) ?? null;
}

interface Stand {
  readonly piece: Piece;
  readonly holder: Group;
  /** What it should show. Asked for now and then, and not every frame. */
  wanted: string | null;
  id: string | null;
  figure: Figure | null;
  /** Seconds since it was made. */
  age: number;
  shown: number;
}

/** The animals over the hologram tables of one home. They are only there while somebody is near. */
export class HomeFigures {
  private stands: Stand[] = [];
  private askIn = 0;

  constructor(
    private readonly render: { add(object: Group, layer: 'world'): void; remove(o: Group): void },
    private readonly habitats: Habitats,
    private readonly home: Home,
    private readonly menagerie: () => Menagerie | null,
  ) {}

  rebuild(pieces: readonly Piece[]): void {
    const tables = pieces.filter(({ module }) => this.habitats.module(module).shape === 'holo');
    const kept = this.stands.filter(({ piece }) => tables.includes(piece));
    for (const stand of this.stands) if (!kept.includes(stand)) this.clear(stand);
    this.stands = tables.map((piece) => {
      const old = kept.find((stand) => stand.piece === piece);
      if (old) return old;
      const holder = new Group();
      holder.name = 'home-figure';
      const { x, y, z, angle } = this.habitats.pose(this.home, piece);
      holder.position.set(...this.home.toWorld(x, y + LENS, z));
      holder.rotation.y = this.home.heading + angle;
      return { piece, holder, wanted: null, id: null, figure: null, age: 0, shown: 0 };
    });
  }

  update(
    dt: number,
    elapsed: number,
    { lit, still, eye }: { readonly lit: boolean; readonly still: boolean; readonly eye: Vec3 },
  ): void {
    if (!this.stands.length) return;
    this.askIn -= dt;
    const ask = this.askIn <= 0;
    if (ask) this.askIn = 0.3;
    for (const stand of this.stands) {
      const { holder } = stand;
      const { x, y, z } = holder.position;
      if (Math.hypot(x - eye[0], y - eye[1], z - eye[2]) > NEAR) {
        this.clear(stand);
        continue;
      }
      if (ask) stand.wanted = shownBy(this.menagerie(), stand.piece)?.id ?? null;
      const { wanted } = stand;
      const same = wanted === stand.id;
      if (!same && (still || stand.shown <= 0)) this.clear(stand);
      if (!stand.figure && wanted !== null && stand.id !== wanted) {
        stand.id = wanted;
        const figure = this.menagerie()?.figure(wanted) ?? null;
        if (figure) {
          stand.figure = figure;
          figure.object.visible = false;
          holder.add(figure.object);
          this.render.add(holder, 'world');
        }
      }
      const { figure } = stand;
      if (!figure) continue;
      stand.age += dt;
      const up = lit && stand.id === wanted && stand.age > READY;
      stand.shown = still
        ? Number(up)
        : Math.max(0, Math.min(1, stand.shown + (up ? dt / RISE : -dt / SINK)));
      figure.object.visible = stand.shown > 0;
      if (figure.object.visible) figure.update(still ? 2 : elapsed, stand.shown);
    }
  }

  private clear(stand: Stand): void {
    const { figure, holder } = stand;
    stand.id = null;
    stand.figure = null;
    stand.age = stand.shown = 0;
    if (!figure) return;
    this.render.remove(holder);
    holder.clear();
    figure.dispose();
  }

  /** Nobody is near enough to see any of them. */
  rest(): void {
    for (const stand of this.stands) this.clear(stand);
  }
}

/** Every animal that was scanned, to choose one from. */
export class FigurePage implements KitPage {
  private readonly shelves = new Shelves();

  constructor(
    private readonly kit: Expedition,
    private readonly menagerie: Menagerie,
    private readonly piece: Piece,
    private readonly altered: () => void,
  ) {}

  nodes(host: PageHost): Node[] {
    const { menagerie, piece, shelves } = this;
    // The ones that were scanned last come first.
    const known = [...menagerie.known()].reverse();
    const shown = shownBy(menagerie, piece);
    const { tint } = this.kit.habitats.module(piece.module);
    const regions = new Map(known.map(({ region }) => [region.id, region.name]));
    const all: Shelf[] = [...regions].map(([id, name]) => ({
      key: id,
      name,
      sign: isSign(id) ? id : 'organic',
      tiles: known
        .filter(({ region }) => region.id === id)
        .map((one) => ({
          key: `figure-${one.id}`,
          name: one.name,
          picture: icon('holo_table', tint),
          note: one.id === shown?.id ? 'over the table now' : '',
          ready: true,
        })),
    }));
    if (!all.length)
      all.push({
        key: 'none',
        name: 'Animals you have scanned',
        sign: 'organic',
        tiles: [],
        hint: 'Nothing yet. Scan an animal out there, and it comes home with you.',
      });
    return shelves.nodes(all, shown && `figure-${shown.id}`, {
      detail: () => this.detail(host, shown),
      quick: true,
      act: (key) => {
        const one = known.find(({ id }) => key === `figure-${id}`);
        if (one) this.show(host, one);
      },
    });
  }

  private detail(host: PageHost, shown: Known | null): HTMLElement {
    const { kit, piece } = this;
    const panel = el('aside', 'kit-detail');
    if (!shown) return panel;
    const newest = piece.figure === undefined;
    panel.append(
      el(
        'div',
        'kit-title',
        icon('holo_table', kit.habitats.module(piece.module).tint),
        el('h3', '', ...named(shown.name, shown.species)),
      ),
      el('p', '', shown.note),
      el('p', 'kit-hint', 'It stands over the table for as long as there is power.'),
    );
    if (newest) panel.append(el('p', 'kit-hint', 'The next animal you scan takes its place.'));
    else
      panel.append(
        el(
          'div',
          'kit-actions',
          button(
            'Show whatever I scan next',
            () => {
              this.show(host, null);
            },
            'figure-last',
          ),
        ),
      );
    return panel;
  }

  private show(host: PageHost, one: Known | null): void {
    this.piece.figure = one?.id;
    host.say(one ? `${one.name} comes up.` : 'It shows whatever you scan next.', 'kit_fit');
    this.altered();
    host.redraw();
  }
}
