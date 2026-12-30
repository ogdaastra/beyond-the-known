import type { ItemAmount, Vec3 } from '../contracts';
import type { Bench, Expedition } from './expedition';
import { turnPoint } from './habitat-shapes';
import type { Home, Piece } from './habitats';
import { CasePage, LabPage } from './home-benches';
import { FigurePage, shownBy, type Menagerie } from './home-figures';
import type { Lap } from './seat';
import type { OpenBench } from './bench-menu';
import { minutes } from './minutes';
import type { OwnSongs } from './own-songs';
import { TapePage } from './tape-page';
import { TAPE_NAMES, TapePlayer } from './tapes';
import { BEST_NIGHT } from './survival';

/** What the fish eat, and what is scraped off the glass while they do. */
const FEED: readonly ItemAmount[] = [{ item: 'itm_ribbon_weed', count: 2 }];
const SCRAPED: readonly ItemAmount[] = [{ item: 'itm_glow_gel', count: 2 }];
const FED_SECONDS = 600;
/** Fish added to the first five, at most. */
export const YOUNG = 4;
/** Times a plant can be watered before there is nothing more for it to grow into. */
export const FLOWERS = 5;
const WATERED_SECONDS = 300;
/** The colours a floor lamp can shine in. The last of them is off. */
export const lampColours = [0xffc47a, 0xfff0dc, 0x8fe8dc, 0xff9a94, 0x000000] as const;
/** Metres from the foot of a tape player to where it is heard from. */
const TAPE_HIGH = 1.1;
const lampNames = ['Warm light', 'Clear light', 'Sea light', 'Dusk light', 'Off'] as const;

/** Whole minutes that a sleep in a home this comfortable does somebody good. */
export const restMinutes = (comfort: number): number =>
  comfort < 3 ? 0 : Math.min(BEST_NIGHT, 4 + comfort);

/** Where the eyes of somebody who sits are, from the foot of what they sit on. It faces +X. */
export interface Spot {
  readonly eye: Vec3;
  /** Metres from there to the far side of the glass in front of it, and to either end. */
  readonly glass?: { readonly ahead: number; readonly aside: number };
  /** How their body fits it. */
  readonly lap: Lap;
}
/** Everything that somebody can sit down on. */
const spots: Readonly<Record<string, Spot>> = {
  armchair: {
    eye: [0.16, 1.27, 0],
    lap: { soles: [0.13, 1.27, 0.32], palms: [0.14, 0.7, 0.14] },
  },
  // There is no room for feet between the seat and the glass, so they are drawn up on the cushion.
  window: {
    eye: [0.62, 1.27, 0],
    glass: { ahead: 0.77, aside: 1.75 },
    lap: { folded: true, soles: [0.05, 0.8, 0.14], palms: [0.33, 0.66, 0.1] },
  },
};

/** Metres that somebody with crossed legs takes up to either side, and the least they put up with. */
const [KNEES, SQUEEZED] = [0.45, 0.3];

/** Whoever looks after what is kept warm in a bowl. */
export interface NestKeeper {
  /** What can be done with that bowl now, or null while nothing can. */
  label(home: Home, piece: Piece): string | null;
  use(home: Home, piece: Piece): void;
  /** It is lifted out, by somebody who has hands of their own for that. */
  lifts(home: Home, piece: Piece): boolean;
}

/** What the habitat system lends to the things inside. */
export interface Household {
  notify(text: string): void;
  /** Why what they tried did nothing. */
  refuse(text: string): void;
  cue(name: string, position?: Vec3 | null): void;
  readonly open: OpenBench;
  now(): number;
  /** Seconds until this one is ready again, or 0. */
  left(home: Home, piece: Piece): number;
  /** Has it the power for more than its air? */
  lit(home: Home): boolean;
  wait(home: Home, piece: Piece, seconds: number): void;
  sit(home: Home, piece: Piece, spot: Spot): void;
  menagerie(): Menagerie | null;
  /** The music that the player brought along, if there is anything to play it. */
  songs(): OwnSongs | null;
  nests(): NestKeeper | null;
  startle(home: Home): void;
  /** Something looks different now. Draw it again, and write it down. */
  altered(home: Home): void;
}

/** Everything in a home that is there to be used, looked after or enjoyed. */
export class HomeLife {
  private readonly tapes = new TapePlayer();

  constructor(
    private readonly kit: Expedition,
    private readonly house: Household,
  ) {}

  private get hasFeed(): boolean {
    return this.kit.tally(FEED).every(({ held, count }) => held >= count);
  }

  /** Its fish have had their share, and only look at who is there. */
  fed(home: Home, piece: Piece): boolean {
    return this.house.left(home, piece) > 0;
  }

  /** What it offers, or null when it is none of these. */
  label(home: Home, piece: Piece): string | null {
    const { house, kit } = this;
    const { shape, name } = kit.habitats.module(piece.module);
    switch (shape) {
      case 'tank':
        if (house.left(home, piece) > 0) return 'Tap the glass';
        return this.hasFeed ? 'Feed the fish' : `${name} · the fish would like strapweed`;
      case 'galley':
        return 'Cook something';
      case 'lab':
        return this.progress(home, piece) ?? 'Laboratory';
      case 'vitrine':
        return piece.shows ? `On show · ${kit.name(piece.shows)}` : 'Put something on show';
      case 'holo':
        return `${name} · ${shownBy(house.menagerie(), piece)?.name ?? 'scan an animal first'}`;
      case 'armchair':
        return 'Sit down';
      case 'window':
        return 'Sit by the window';
      case 'chart':
        return 'Look at the chart';
      case 'lamp':
        return 'Change the light';
      case 'hearth':
        return 'Warm your hands';
      case 'tape':
        return this.heard(name);
      case 'nest':
        return house.nests()?.label(home, piece) ?? null;
      case 'pot':
        if ((piece.style ?? 0) >= FLOWERS) return `${name} · in flower`;
        return house.left(home, piece) > 0 ? `${name} · growing` : 'Water the plant';
      default:
        return null;
    }
  }

  /** A window seat that somebody has put things on: next to them, on the side with more room. */
  private beside(home: Home, piece: Piece, spot: Spot, room = KNEES): Spot {
    const { habitats } = this.kit;
    const [x, y, z] = spot.eye;
    let [low, high] = [-0.75, 0.75];
    for (const other of home.pieces) {
      if (other.host !== piece.id || other.y <= piece.y) continue;
      const [, at] = turnPoint(other.x - piece.x, other.z - piece.z, -piece.turn);
      const { foot } = habitats.shape(other);
      const turn = other.turn - (piece.turn * Math.PI) / 2;
      const half = foot.x1 * Math.abs(Math.sin(turn)) + foot.z1 * Math.abs(Math.cos(turn));
      if (at > 0) high = Math.min(high, at - half - room);
      else low = Math.max(low, at + half + room);
    }
    if (low > high) return room > SQUEEZED ? this.beside(home, piece, spot, SQUEEZED) : spot;
    return { ...spot, eye: [x, y, z + Math.max(low, Math.min(high, 0))] };
  }

  /** Use it. False when it is none of these. */
  work(home: Home, piece: Piece, at: Vec3): boolean {
    const { house, kit } = this;
    const { shape, name } = kit.habitats.module(piece.module);
    switch (shape) {
      case 'tank':
        this.feed(home, piece, at);
        return true;
      case 'galley':
        house.open(this.bench(home, { name: 'Galley', verb: 'Cook', station: 'galley' }), 'make');
        return true;
      case 'lab':
        this.study(home, piece);
        return true;
      case 'vitrine': {
        const page = new CasePage(kit, home, piece, () => {
          house.altered(home);
        });
        house.open(this.bench(home, { name: 'Display case', verb: 'Show', page }), 'make');
        return true;
      }
      case 'holo': {
        const menagerie = house.menagerie();
        if (!menagerie) return false;
        const page = new FigurePage(kit, menagerie, piece, () => {
          house.altered(home);
        });
        house.open(this.bench(home, { name, verb: 'Show', page }), 'make');
        return true;
      }
      case 'armchair':
      case 'window': {
        const spot = spots[shape];
        if (spot)
          house.sit(home, piece, shape === 'window' ? this.beside(home, piece, spot) : spot);
        return !!spot;
      }
      case 'chart':
        house.cue('kit_move');
        house.open(home, 'homes');
        return true;
      case 'lamp': {
        const next = ((piece.style ?? 0) + 1) % lampColours.length;
        piece.style = next;
        house.cue('lamp_click', at);
        house.notify(`${lampNames[next] ?? 'Off'}.`);
        house.altered(home);
        return true;
      }
      case 'hearth':
        house.cue('kit_move');
        house.notify('Warm right through the gloves. Nothing in it is burning.');
        return true;
      case 'tape':
        this.listen(home, piece, at);
        return true;
      case 'nest':
        house.nests()?.use(home, piece);
        return true;
      case 'pot':
        this.water(home, piece, at);
        return true;
      default:
        return false;
    }
  }

  /** The home's own storage and power, under the name of the thing that uses them. */
  private bench(
    { storage, power }: Home,
    what: Pick<Bench, 'name' | 'verb' | 'station' | 'page'>,
  ): Bench {
    return { storage, power, ...what };
  }

  /** How the experiment on a laboratory stands, or null when it has none. */
  private progress(home: Home, piece: Piece): string | null {
    const { house, kit } = this;
    if (!kit.experiments.has(piece.trial ?? '')) return null;
    const left = house.left(home, piece);
    if (!left) return 'See what came of it';
    return `Laboratory · ${house.lit(home) ? `ready in ${minutes(left)}` : 'waiting for power'}`;
  }

  /** Whoever comes back to a finished experiment sees what came of it before anything else. */
  private study(home: Home, piece: Piece): void {
    const { house, kit } = this;
    const ended = kit.experiments.get(piece.trial ?? '');
    const fresh = ended && !house.left(home, piece) ? ended : null;
    if (fresh) {
      piece.trial = undefined;
      kit.conclude(fresh.id);
      house.cue('lab_done');
      house.altered(home);
    }
    const page = new LabPage(
      kit,
      home,
      {
        running: () => piece.trial ?? null,
        left: () => house.left(home, piece),
        lit: () => house.lit(home),
        start: ({ id, seconds }) => {
          piece.trial = id;
          house.wait(home, piece, seconds);
          house.altered(home);
        },
      },
      fresh?.id,
    );
    house.open(this.bench(home, { name: 'Laboratory', verb: 'Study', page }), 'make');
  }

  /** What the tape player has on, after its name. */
  private heard(name: string): string {
    const tape = this.tapes.on(this.house.now());
    const on = tape === null ? this.house.songs()?.playing?.name : TAPE_NAMES[tape - 1];
    return on ? `${name} · ${on}` : name;
  }

  private listen(home: Home, piece: Piece, at: Vec3): void {
    const { house, kit, tapes } = this;
    const { habitats } = kit;
    const { name, tint } = habitats.module(piece.module);
    const songs = house.songs();
    const lit = () => house.lit(home);
    const page = new TapePage(
      {
        tape: () => tapes.on(house.now()),
        putTape: (tape) => {
          // Whatever song was on makes way when it hears of this.
          house.cue(tapes.put(house.now(), tape), at);
        },
        putSong: (song) => {
          if (tapes.playing(house.now())) house.cue(tapes.stop(), at);
          void songs?.play(song, () => {
            if (!habitats.homes.includes(home) || !home.pieces.includes(piece) || !lit())
              return null;
            const { x, y, z } = habitats.pose(home, piece);
            return home.toWorld(x, y + TAPE_HIGH, z);
          });
        },
        stop: () => {
          songs?.stop();
          house.cue(tapes.stop(), at);
        },
        lit,
      },
      songs,
      tint,
    );
    house.open(this.bench(home, { name, verb: 'Play', page }), 'make');
  }

  private feed(home: Home, piece: Piece, at: Vec3): void {
    const { house, kit } = this;
    if (house.left(home, piece) > 0 || !this.hasFeed) {
      house.cue('glass_tap', at);
      house.startle(home);
      return;
    }
    kit.spend(FEED);
    house.wait(home, piece, FED_SECONDS);
    house.cue('fish_feed', at);
    house.startle(home);
    const fish = piece.style ?? 0;
    const hatched = fish < YOUNG;
    if (hatched) piece.style = fish + 1;
    // The glass is only worth scraping when there is somewhere to put it.
    const gel = kit.pack.fits(SCRAPED) && kit.gather(SCRAPED);
    house.notify(
      [
        hatched ? 'The fish eat well, and there is a new one among them.' : 'The fish eat well.',
        gel && 'You scrape some lampjelly from the glass.',
      ]
        .filter(Boolean)
        .join(' '),
    );
    house.altered(home);
  }

  private water(home: Home, piece: Piece, at: Vec3): void {
    const { house } = this;
    const grown = piece.style ?? 0;
    if (grown >= FLOWERS) {
      house.refuse('It is in flower. It smells a little of home.');
      return;
    }
    if (house.left(home, piece) > 0) {
      house.refuse('Its soil is still damp.');
      return;
    }
    piece.style = grown + 1;
    house.wait(home, piece, WATERED_SECONDS);
    house.cue('water_pour', at);
    house.notify(
      piece.style >= FLOWERS
        ? 'It has flowered.'
        : 'It has put out new leaves since the last time.',
    );
    house.altered(home);
  }
}
