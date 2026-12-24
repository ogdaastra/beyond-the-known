import type { ContentBundle, ItemAmount, Vec3 } from '../contracts';
import type { Expedition } from './expedition';
import type { Home } from './habitats';
import { shortfall, type Shortfall } from './needs';
import { RIDE, type AimId, type Outing } from './outing';
import { craftOrigin } from './survey-craft';

/** What a step can look at. */
export interface Sight {
  readonly kit: Expedition;
  readonly outing: Outing;
  readonly content: Pick<ContentBundle, 'deposits' | 'salvage' | 'fragments' | 'modules'>;
  /** Where the explorer is. */
  readonly at: Vec3;
  /** Seconds of play, by which worked sites recover. */
  readonly now: number;
}

/** Somewhere worth walking to, and what to call it. */
export interface Lead {
  readonly name: string;
  readonly at: readonly [x: number, z: number];
}

export interface Step {
  readonly title: string;
  done(sight: Sight): boolean;
  /** What to do about it now. */
  say(sight: Sight): string;
  /** Materials that this step is waiting for. */
  needs?(sight: Sight): readonly ItemAmount[];
  lead?(sight: Sight): Lead | null;
}

export interface Aim {
  readonly id: AimId;
  readonly title: string;
  readonly about: string;
  readonly steps: readonly Step[];
}

const CAMP = 60;

const near = ([x, , z]: Vec3, [tx, tz]: readonly [number, number]) => Math.hypot(tx - x, tz - z);
const nearest = (at: Vec3, leads: readonly Lead[]): Lead | null =>
  leads.reduce<Lead | null>(
    (best, lead) => (!best || near(at, lead.at) < near(at, best.at) ? lead : best),
    null,
  );

function listed(kit: Expedition, items: readonly ItemAmount[], most = 3): string {
  const words = items
    .slice(0, most)
    .map(({ item, count }) => `${String(count)} ${kit.name(item).toLowerCase()}`);
  const rest = items.length - words.length;
  if (rest > 0) words.push(`${String(rest)} more`);
  const last = words.pop() ?? '';
  return words.length ? `${words.join(', ')} and ${last}` : last;
}

/** The closest place that the explorer already knows to hold something that is missing. */
export function source(sight: Sight, { gather }: Shortfall): Lead | null {
  const { kit, content, at, now } = sight;
  const wanted = new Set(gather.map(({ item }) => item));
  const leads: Lead[] = [];
  for (const deposit of content.deposits ?? []) {
    const { id, yields, sites, toolTier } = deposit;
    const found = yields.find(({ item }) => wanted.has(item));
    if (!found || deposit.deprecated || !kit.canWork(toolTier)) continue;
    if (!kit.surveyed.has(id) && !kit.handled.has(found.item)) continue;
    for (const [i, [x, z]] of sites.entries())
      if ((kit.resting.get(`${id}:${String(i)}`) ?? 0) <= now)
        leads.push({ name: kit.name(found.item), at: [x, z] });
  }
  for (const { id, at: spot, parts, deprecated } of content.salvage ?? [])
    if (
      !deprecated &&
      parts.some(
        ({ part, yields, toolTier }) =>
          !kit.opened.has(`${id}:${part}`) &&
          kit.canWork(toolTier) &&
          yields.some(({ item }) => wanted.has(item)),
      )
    )
      leads.push({ name: 'Equipment sled', at: [spot[0], spot[1]] });
  return nearest(at, leads);
}

/** The closest broken piece that says something new about a plan. */
function piece(sight: Sight, plan: string): Lead | null {
  const { kit, content, at } = sight;
  return nearest(
    at,
    (content.fragments ?? []).flatMap((site) =>
      site.pieces.flatMap((one) =>
        one.blueprint === plan && kit.unread(site, one) !== null
          ? [{ name: 'Broken equipment', at: [one.at[0], one.at[2]] as const }]
          : [],
      ),
    ),
  );
}

/** What to say about something that has to be made. */
function making(sight: Sight, name: string, needs: readonly ItemAmount[], where: string): string {
  const { kit } = sight;
  const { gather, make } = shortfall(kit, needs);
  const [first] = gather;
  if (first) {
    const item = kit.items.get(first.item);
    const deposit = sight.content.deposits?.find(({ yields }) =>
      yields.some((entry) => entry.item === first.item),
    );
    const blunt = deposit && !kit.canWork(deposit.toolTier) ? ' It takes a pick.' : '';
    const { source: found = '' } = item ?? {};
    const known =
      kit.handled.has(first.item) || !found
        ? ''
        : ` ${kit.name(first.item)}: ${found.charAt(0).toLowerCase()}${found.slice(1)}`;
    return `For the ${name}: ${listed(kit, gather)}.${known || blunt}`;
  }
  if (make.length) return `You have what the ${name} needs. Make ${listed(kit, make)} first.`;
  return `Everything for the ${name} is ready. ${where}`;
}

/** The closest place with a fabricator that works. */
function bench({ kit, at }: Sight): Lead | null {
  return nearest(at, [
    { name: 'Survey craft', at: [craftOrigin[0], craftOrigin[2]] },
    ...kit.habitats.homes
      .filter(
        ({ power, pieces }) =>
          power.charge > 0 &&
          pieces.some(({ module }) => kit.habitats.module(module).shape === 'fabricator'),
      )
      .map(({ origin }) => ({ name: 'Your habitat', at: [origin[0], origin[2]] as const })),
  ]);
}

/** Make one piece of equipment. */
function make(recipe: string, title: string): Step {
  const plan = ({ kit }: Sight) => kit.recipes.get(recipe);
  const needs = (sight: Sight) => plan(sight)?.ingredients ?? [];
  return {
    title,
    done: (sight) => sight.kit.handled.has(plan(sight)?.result.item ?? ''),
    needs,
    say: (sight) =>
      making(
        sight,
        sight.kit.name(plan(sight)?.result.item ?? '').toLowerCase(),
        needs(sight),
        'Any fabricator can make it.',
      ),
    lead: (sight) => {
      const short = shortfall(sight.kit, needs(sight));
      return short.gather.length ? source(sight, short) : bench(sight);
    },
  };
}

/** Scan enough broken pieces to know how something is made. */
function study(plan: string, title: string, about: string): Step {
  const entry = ({ kit }: Sight) => kit.recipes.get(plan) ?? kit.vehicles.get(plan);
  return {
    title,
    done: (sight) => {
      const found = entry(sight);
      return !!found && sight.kit.knows(found);
    },
    say: (sight) => {
      const found = entry(sight);
      const { found: scanned, needed } = found
        ? sight.kit.fragments(found)
        : { found: 0, needed: 1 };
      return needed > 1 ? `${about} ${String(scanned)} of ${String(needed)} scanned.` : about;
    },
    lead: (sight) => piece(sight, plan),
  };
}

const pick = make('rcp_survey_pick', 'Make a survey pick');
const cutter = [
  study(
    'rcp_arc_cutter',
    'Learn to cut sealed bays',
    'Some of your equipment broke up over the water. Scan what is left of the cutting tools.',
  ),
  make('rcp_arc_cutter', 'Make the arc cutter'),
];
const discover: Step = {
  title: 'Discover something',
  done: ({ outing }) => outing.stages().discover,
  say: () => 'Go further than you have been, and record something new.',
};
const home = (back: string): Step => ({
  title: 'Come home',
  done: () => false,
  say: ({ outing }) =>
    outing.missing().length ? 'Finish what you came for, then head back.' : back,
  lead: ({ kit, at }) => {
    const doors: Lead[] = [
      { name: 'Survey craft', at: [craftOrigin[0], craftOrigin[2]] },
      ...kit.habitats.homes.map(({ origin }) => ({
        name: 'Your habitat',
        at: [origin[0], origin[2]] as const,
      })),
    ];
    return nearest(at, doors);
  },
});
const ride = (say: string): Step => ({
  title: `Travel ${String(RIDE)} metres at the controls`,
  done: ({ outing }) => outing.trip.piloted >= RIDE,
  say: ({ outing }) =>
    `${say} ${String(Math.floor(outing.trip.piloted))} of ${String(RIDE)} metres so far.`,
});

/** A home of the player's own, far enough out to be worth sleeping in. */
export function camp({ kit }: Pick<Sight, 'kit'>): Home | null {
  const { habitats } = kit;
  return (
    habitats.homes.find(
      ({ origin }) => Math.hypot(origin[0] - craftOrigin[0], origin[2] - craftOrigin[2]) >= CAMP,
    ) ?? null
  );
}
const has = (sight: Sight, shapes: readonly string[]): boolean => {
  const place = camp(sight);
  return !!place?.pieces.some(({ module }) =>
    shapes.includes(sight.kit.habitats.module(module).shape),
  );
};
function raise(module: string, shapes: readonly string[], title: string, where: string): Step {
  const needs = ({ content }: Sight) =>
    content.modules?.find(({ id }) => id === module)?.ingredients ?? [];
  return {
    title,
    done: (sight) => has(sight, shapes),
    needs,
    say: (sight) =>
      making(sight, (content(sight, module)?.name ?? 'module').toLowerCase(), needs(sight), where),
    lead: (sight) => source(sight, shortfall(sight.kit, needs(sight))),
  };
}
const content = ({ content: { modules } }: Sight, module: string) =>
  modules?.find(({ id }) => id === module);

/** Three ways to spend the same day. Each of them goes out, makes, builds, pilots and comes home. */
export const aims: readonly Aim[] = [
  {
    id: 'hand',
    title: 'Under your own power',
    about:
      'Build a skimmer and let it pull you. The quickest way out, with nothing between you and the sea.',
    steps: [
      pick,
      ...cutter,
      study(
        'rcp_skimmer',
        'Learn how the skimmer goes together',
        'Three of them went down with the sleds, and none in one piece. Scan enough of what is left.',
      ),
      make('rcp_skimmer', 'Build the skimmer'),
      ride('Fit the skimmer, get in the water and hold sprint.'),
      discover,
      home('That is everything. Go home and dry off.'),
    ],
  },
  {
    id: 'hull',
    title: 'Behind glass',
    about:
      'Build the Manta. The longest list of parts, and then dry air, warm light and a hold for the deep water.',
    steps: [
      pick,
      ...cutter,
      study(
        'veh_manta',
        'Learn how the Manta goes together',
        'One came down in pieces, further out than the small equipment. Scan enough of them.',
      ),
      {
        title: 'Build the Manta',
        done: ({ kit }) => kit.fleet.of('manta').length > 0,
        needs: ({ kit }) => kit.vehicles.get('veh_manta')?.ingredients ?? [],
        say: (sight) =>
          making(
            sight,
            'Manta',
            sight.kit.vehicles.get('veh_manta')?.ingredients ?? [],
            'Stand by deep water with the habitat builder in hand, and launch it from there.',
          ),
        lead: (sight) =>
          source(
            sight,
            shortfall(sight.kit, sight.kit.vehicles.get('veh_manta')?.ingredients ?? []),
          ),
      },
      ride('Take the Manta out. Carry seal paste and a spare cell.'),
      {
        title: 'Go down 15 metres',
        done: ({ outing }) => outing.trip.deepest >= 15,
        say: ({ outing }) =>
          `Take her deep. ${String(Math.floor(outing.trip.deepest))} metres is your best so far.`,
      },
      discover,
      home('That is everything. Bring her home.'),
    ],
  },
  {
    id: 'camp',
    title: 'A light in the window',
    about:
      'Build a small home of your own, far from the survey craft, and explore from its door. Slow, safe and yours.',
    steps: [
      pick,
      make('rcp_assembler', 'Make the habitat builder'),
      raise(
        'hab_room',
        ['room', 'dome'],
        'Build a room away from the craft',
        `Choose level ground, or a sea bed, ${String(CAMP)} metres or more from the craft.`,
      ),
      raise(
        'hab_airlock',
        ['airlock'],
        'Give it a door',
        'Set it against an open side of the room.',
      ),
      raise(
        'hab_solar',
        ['solar', 'thermal'],
        'Give it power',
        'Stand it close by, where the sun reaches.',
      ),
      {
        title: 'Have something to ride',
        done: ({ kit }) =>
          kit.fleet.vessels.length > 0 ||
          kit.handled.has('itm_skimmer') ||
          kit.handled.has('itm_long_skimmer'),
        say: () =>
          'Build a skimmer, or one of the vehicles that carry you. Broken ones lie under water, and the sleds hold motors for them all.',
        lead: (sight) =>
          piece(sight, 'rcp_skimmer') ??
          piece(sight, 'veh_strider') ??
          piece(sight, 'veh_manta') ??
          piece(sight, 'veh_atlas'),
      },
      ride('Ride out from your own door.'),
      discover,
      home('That is everything. The light is on at home.'),
    ],
  },
];

export const aimOf = (id: AimId): Aim => {
  const found = aims.find((aim) => aim.id === id) ?? aims[0];
  if (!found) throw new Error('No expeditions planned');
  return found;
};

/** The first thing on the list that is not done, and how far along the list it is. */
export function nextStep(aim: Aim, sight: Sight): { readonly step: Step; readonly done: number } {
  const open = aim.steps.filter((step) => !step.done(sight));
  const step = open[0] ?? aim.steps[aim.steps.length - 1];
  if (!step) throw new Error(`Nothing to do in ${aim.id}`);
  return { step, done: aim.steps.length - open.length };
}
