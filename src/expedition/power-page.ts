import type { SkyService } from '../contracts';
import { percent } from './charger';
import { el } from './el';
import type { Habitats, Home, Piece } from './habitats';
import { icon } from './icons';
import type { KitPage } from './kit-parts';
import { minutes } from './minutes';
import {
  dropDrawing,
  heatDrawing,
  rackDrawing,
  sunDrawing,
  wheelDrawing,
  type Drawing,
} from './power-art';
import './power-page.css';

/** Seconds between two looks at the instruments. */
const EVERY = 0.2;
/** Charge a minute that a cable carries when it looks as busy as it can. */
const BUSY = 45;
/** Rows on one side of the battery bank. The rest is told as one. */
const ROWS = 6;

/** Charge made or used in a minute, the way everybody at home counts it. */
export const perMinute = (rate: number): string => String(Math.round(rate * 600) / 10);
const share = (part: number): string => `${String(Math.round(part * 100))}%`;

/** How long it will last, or how long it takes to fill. `net` is by the second. */
export function outlook(charge: number, capacity: number, net: number): string {
  if (net > 0.001)
    return charge >= capacity - 0.5
      ? 'Fully charged.'
      : `Full in about ${minutes((capacity - charge) / net)}.`;
  if (net < -0.001)
    return charge > 0.01 ? `Runs out in about ${minutes(charge / -net)}.` : 'Nothing is left.';
  return 'Holding steady.';
}

/** Something that makes power or keeps it, and the home that it belongs to. */
interface Source {
  readonly habitats: Habitats;
  readonly home: Home;
  readonly piece: Piece;
  readonly sky: () => SkyService | null;
}

/** What stands between the sun and a panel, as shares that make up its efficiency together. */
export function lightOn({ habitats, piece, sky }: Omit<Source, 'home'>) {
  const now = sky();
  const { light } = habitats;
  // What the arrays run on may lag a little behind the sky, and never the other way round.
  const sun = Math.max(light, now?.clearlight ?? light);
  const [x, height, z] = now?.sun ?? [0, 1, 0];
  const [px, , pz] = now?.pole ?? [0, 0, -1];
  // How far it stands to the side where it rises, seen by somebody who looks at the pole of the sky.
  const east = (x * pz - z * px) / (Math.hypot(px, pz) || 1);
  return {
    along: Math.atan2(height, -east),
    sun,
    cloud: sun > 0 ? light / sun : 1,
    water: habitats.reached(piece),
    depth: piece.depth,
  };
}

const drawings: Readonly<Record<string, () => Drawing<number>>> = {
  turbine: wheelDrawing,
  thermal: heatDrawing,
  daylight: dropDrawing,
};

/** One machine that makes power: a picture of it at work, and what comes of it. */
export class SourcePage implements KitPage {
  private refresh: (() => void) | null = null;
  private seen = -Infinity;

  constructor(
    private readonly source: Source,
    private readonly now: () => number,
  ) {}

  nodes(): Node[] {
    const { source } = this;
    const { habitats, piece } = source;
    const { shape, sunlit, power, tint } = habitats.module(piece.module);
    const made = el('b');
    const worked = el('b');
    const reading = el(
      'div',
      'power-reading',
      el('p', 'power-now', made, ' charge a minute'),
      el('p', 'power-now', worked, ' efficiency'),
      el('p', 'kit-source', `At its best it makes ${perMinute(power)} a minute.`),
    );
    const { art, show } = sunlit ? this.sunlit(reading) : this.steady(shape, reading);
    this.refresh = () => {
      const output = habitats.output(piece);
      made.textContent = perMinute(output);
      worked.textContent = share(output / power);
      show(output / power);
    };
    this.refresh();
    const page = el('div', 'power-page', art, reading);
    page.dataset['shape'] = shape;
    page.style.setProperty('--tint', tint);
    return [page];
  }

  tick(): void {
    const now = this.now();
    if (Math.abs(now - this.seen) < EVERY) return;
    this.seen = now;
    this.refresh?.();
  }

  private steady(shape: string, reading: HTMLElement) {
    const drawing = (drawings[shape] ?? wheelDrawing)();
    reading.append(
      el('p', 'power-note', 'It makes the same by day and by night, whatever the weather.'),
    );
    return { art: framed(drawing.node), show: drawing.show };
  }

  /** The light on its way down, with a line for each thing that takes some of it. */
  private sunlit(reading: HTMLElement) {
    const { source } = this;
    const drawing = sunDrawing();
    const { depth } = source.piece;
    const row = (name: string) => {
      const value = el('dd');
      return { value, nodes: [el('dt', '', name), value] };
    };
    const sun = row('Sunlight');
    const cloud = row('Gets past the clouds');
    const water = row(`Gets through ${depth.toFixed(depth < 10 ? 1 : 0)} m of water`);
    const note = el('p', 'power-note');
    reading.append(
      el('dl', 'power-light', ...sun.nodes, ...cloud.nodes, ...(depth > 0 ? water.nodes : [])),
      note,
    );
    const show = () => {
      const light = lightOn(source);
      // At night there is nothing for either of them to take.
      for (const node of [...cloud.nodes, ...water.nodes]) node.hidden = !light.sun;
      drawing.show(light);
      sun.value.textContent = share(light.sun);
      cloud.value.textContent = share(light.cloud);
      water.value.textContent = share(light.water);
      const next = source.sky()?.outlook();
      note.textContent =
        next?.until === 'light' ? `First light in about ${minutes(next.seconds)}.` : '';
    };
    return { art: framed(drawing.node), show };
  }
}

function framed(node: SVGSVGElement): HTMLElement {
  node.setAttribute('aria-hidden', 'true');
  return el('div', 'power-picture', node);
}

interface Row {
  readonly name: string;
  readonly sign: Node | null;
  readonly rate: number;
}

/** Everything a home makes, holds and uses, at the rack that holds it. */
export class StorePage implements KitPage {
  private refresh: (() => void) | null = null;
  private seen = -Infinity;

  constructor(
    private readonly source: Omit<Source, 'sky' | 'piece'>,
    private readonly now: () => number,
  ) {}

  nodes(): Node[] {
    const { habitats, home } = this.source;
    const drawing = rackDrawing();
    const full = el('b');
    const held = el('p', 'power-held');
    const note = el('p', 'power-note');
    const comes = side('Input');
    const goes = side('Output');
    this.refresh = () => {
      const { charge, capacity, drawing: drawn } = home.power;
      const { made, used } = habitats.flow(home);
      // What a bench took a while ago fades away, and never quite goes.
      const extra = drawn * 60 < 0.05 ? 0 : drawn;
      const out = used + extra;
      full.textContent = percent(charge / capacity);
      held.textContent = `${String(Math.floor(charge))} of ${String(capacity)} charge`;
      note.textContent = `${home.rationed ? 'Everything but the air and one lamp is off. ' : ''}${outlook(charge, capacity, made - out)}`;
      comes.show(
        made,
        this.rows((piece) => habitats.output(piece)),
        'Nothing is making power now.',
      );
      goes.show(
        out,
        [
          ...(extra ? [{ name: 'Charging and making', sign: null, rate: extra }] : []),
          ...this.rows((piece) => habitats.load(home, piece)),
        ],
        'Nothing is using power now.',
      );
      drawing.show({
        full: charge / capacity,
        made: (made * 60) / BUSY,
        used: (out * 60) / BUSY,
      });
    };
    this.refresh();
    const banks = home.pieces.filter(({ module }) => habitats.module(module).shape === 'battery');
    const holds = Math.round(banks.reduce((sum, piece) => sum + habitats.holds(piece), 0));
    const page = el(
      'div',
      'power-page',
      comes.node,
      el(
        'div',
        'power-store',
        el('p', 'power-now', full),
        held,
        framed(drawing.node),
        note,
        el(
          'p',
          'kit-source',
          banks.length === 1
            ? `This bank holds ${String(holds)} of that, and the home itself the rest.`
            : `${String(banks.length)} banks hold ${String(holds)} of that, and the home itself the rest.`,
        ),
      ),
      goes.node,
    );
    page.dataset['shape'] = 'battery';
    return [page];
  }

  tick(): void {
    const now = this.now();
    if (Math.abs(now - this.seen) < EVERY) return;
    this.seen = now;
    this.refresh?.();
  }

  /** Whatever has a rate, each kind of thing on one line, and the most first. */
  private rows(rate: (piece: Piece) => number): Row[] {
    const { habitats, home } = this.source;
    const kinds = new Map<string, { count: number; rate: number }>();
    for (const piece of home.pieces) {
      const one = rate(piece);
      if (one <= 0) continue;
      const kind = kinds.get(piece.module) ?? { count: 0, rate: 0 };
      kinds.set(piece.module, { count: kind.count + 1, rate: kind.rate + one });
    }
    return [...kinds].map(([id, { count, rate }]) => {
      const { name, icon: sign, tint } = habitats.module(id);
      return {
        name: count > 1 ? `${name} × ${String(count)}` : name,
        sign: icon(sign, tint),
        rate,
      };
    });
  }
}

/** One side of the bank: what goes through it in a minute, and what that is made up of. */
function side(name: string) {
  const total = el('b');
  const list = el('ul', 'power-rows');
  const node = el(
    'section',
    'power-side',
    el('h3', '', name),
    el('p', 'power-now', total, ' a minute'),
    list,
  );
  node.setAttribute('aria-label', name);
  let drawn = '';
  const show = (rate: number, all: readonly Row[], none: string) => {
    total.textContent = perMinute(rate);
    const sorted = all.toSorted((a, b) => b.rate - a.rate);
    const rest = sorted.length > ROWS ? sorted.splice(ROWS - 1) : [];
    if (rest.length)
      sorted.push({
        name: 'Everything else',
        sign: null,
        rate: rest.reduce((sum, row) => sum + row.rate, 0),
      });
    const said = sorted.map((row) => `${row.name} ${(row.rate * 60).toFixed(1)}`).join('|');
    if (said === drawn && list.childElementCount) return;
    drawn = said;
    list.replaceChildren(
      ...(sorted.length
        ? sorted.map((row) =>
            el(
              'li',
              '',
              row.sign ?? el('i'),
              el('span', '', row.name),
              el('b', '', (row.rate * 60).toFixed(1)),
            ),
          )
        : [el('li', '', none)]),
    );
  };
  return { node, show };
}
