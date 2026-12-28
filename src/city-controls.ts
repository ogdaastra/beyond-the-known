import {
  SYSTEM_ORDER,
  type ContentService,
  type GameSystem,
  type Vec2,
  type Vec3,
} from './contracts';
import { cityDials } from './gameplay/city-dials';
import { CityLifts } from './gameplay/city-lifts';
import type { InteractionSystem } from './gameplay';
import { callPosts, collarStands, crestLift, crestSites, wellLift, type City } from './world/city';

interface Explorer {
  readonly feet: Vec3 | null;
  setDown(feet: Vec3, yaw: number, pitch?: number): void;
}

/** Joins the moving stone of the city to the hands of the explorer. Only main uses it. */
export function cityControls(
  content: Pick<ContentService, 'puzzle'>,
  interaction: InteractionSystem,
  works: City['works'],
  explorer: Explorer,
  { still, wind }: { still: () => boolean; wind: (feet: Vec3) => Vec2 | null },
) {
  const [x, , z] = wellLift.head;
  let awake = false;
  const shaft = cityDials(content, interaction, {
    puzzle: 'puz_city_counterweight_shaft',
    goal: [2, 3, 4],
    stands: collarStands.map((at, i) => ({
      at,
      name: ['the inner collar', 'the middle collar', 'the outer collar'][i] ?? 'the collar',
    })),
    cue: 'city_collar',
    done: {
      text: 'The collars lock. The platform is going down.',
      cue: 'city_weights',
      heart: [x, wellLift.head[1] - 6, z],
    },
    show: (values, solved, now) => {
      works.collars(values, now);
      if (solved && !now && awake) lifts.release('city_well', 'foot');
    },
  });
  const dome = cityDials(content, interaction, {
    puzzle: 'puz_city_observatory_shutter',
    goal: [2, 2],
    stands: crestSites.shutters.map((at, i) => ({
      at,
      name: i ? 'the south shutter' : 'the north shutter',
    })),
    cue: 'city_shutter',
    done: {
      text: 'Light falls down the tube. Something slides open, far below.',
      cue: 'city_light',
      also: 'city_vault',
      heart: crestSites.tube,
    },
    show: (values, solved, now) => {
      works.shutters(values, solved, now);
      works.vault(solved, now);
    },
  });
  const free = () => shaft?.solved ?? true;
  const lifts = new CityLifts(
    [
      {
        id: 'city_well',
        name: 'The platform',
        foot: wellLift.foot,
        head: wellLift.head,
        half: wellLift.half,
        lever: [3.1, 1.12, 0],
        calls: { foot: callPosts.wellFoot.at, head: callPosts.wellHead.at },
        faces: [callPosts.wellFoot.turn, callPosts.wellHead.turn],
        speed: 3.1,
        starts: 'head',
        free,
        held: 'Held fast by the collars',
        draw: works.platform,
        floor: works.floors[0],
      },
      {
        id: 'city_crest',
        name: 'The car',
        foot: crestLift.foot,
        head: crestLift.head,
        half: crestLift.half,
        lever: [1.3, 1.12, 0],
        calls: { foot: callPosts.crestFoot.at, head: callPosts.crestHead.at },
        faces: [callPosts.crestFoot.turn, callPosts.crestHead.turn],
        speed: 4.6,
        starts: 'foot',
        free,
        held: 'The weights are out of balance',
        draw: works.trolley,
        floor: works.floors[1],
      },
    ],
    interaction,
    explorer,
    still,
  );
  const ready: GameSystem = {
    id: 'city-ready',
    order: SYSTEM_ORDER.gameplay,
    init() {
      awake = true;
    },
  };
  let push: Vec2 | null = null;
  return {
    dials: [shaft, dome],
    systems: [lifts, ready],
    lifts,
    get wellOpen() {
      return free();
    },
    /** The wind of the weather and the wind of this place, together. */
    gust(weather: Vec2 | null): Vec2 | null {
      push = explorer.feet && wind(explorer.feet);
      if (!push) return weather;
      return weather ? [weather[0] + push[0], weather[1] + push[1]] : push;
    },
  };
}
