/**
 * Content schemas (version 1).
 *
 * Content is data, not code: regions, discoveries, insights and puzzles live as JSON under
 * `content/<kind>/`. These schemas are the single source of truth for that JSON. They are
 * used at runtime (dev builds validate on load) and by `npm run validate:content`, which
 * also checks the mystery graph for broken references and unreachable discoveries.
 */
import { z } from 'zod';
import { MAX_STABLE_ID_LENGTH, STABLE_ID_PATTERN } from './ids';

export const stableIdSchema = z
  .string()
  .max(MAX_STABLE_ID_LENGTH)
  .regex(STABLE_ID_PATTERN, 'IDs must be lowercase snake_case');

const vec3Schema = z.tuple([z.number(), z.number(), z.number()]);

/**
 * 0 = safe for anyone (what a player meets in the first minutes).
 * 1 = minor spoiler. 2 = major spoiler. 3 = core revelation.
 * Tooling uses this to produce spoiler-safe reports.
 */
export const spoilerTierSchema = z.number().int().min(0).max(3);
export type SpoilerTier = z.infer<typeof spoilerTierSchema>;

const base = {
  schemaVersion: z.literal(1),
  id: stableIdSchema,
  /** Retired content stays in the repository so old saves still resolve. */
  deprecated: z.boolean().optional(),
};

// ---------------------------------------------------------------------------------------------
// Regions

export const regionDefinitionSchema = z
  .object({
    ...base,
    /** Player-facing name. Keep it spoiler-safe. */
    name: z.string().min(1).max(60),
    biome: stableIdSchema,
    /** Nothing of the region is outside this box. With no patches, it is the whole shape of it. */
    bounds: z.object({ min: vec3Schema, max: vec3Schema }),
    /** Round patches that it is made of, as [x, z, radius]. A place belongs to the nearest region. */
    patches: z
      .array(z.tuple([z.number(), z.number(), z.number().positive()]))
      .min(1)
      .optional(),
    /** Lies below the others, and owns whatever is inside its patches there. */
    under: z.boolean().optional(),
    adjacent: z.array(stableIdSchema).default([]),
    spawn: vec3Schema.optional(),
    /** Audio cue for the region's ambience bed. */
    ambience: stableIdSchema.optional(),
    /** Internal, spoiler-free notes for other agents. */
    notes: z.string().optional(),
  })
  .strict();
export type RegionDefinition = z.infer<typeof regionDefinitionSchema>;

// ---------------------------------------------------------------------------------------------
// Discoveries: evidence the player observes

export const discoveryTypeSchema = z.enum([
  'signal',
  'structure',
  'symbol',
  'organism',
  'artifact',
  'phenomenon',
  'location',
  'record',
]);
export type DiscoveryType = z.infer<typeof discoveryTypeSchema>;

export const discoveryTriggerSchema = z.enum(['scan', 'proximity', 'interact', 'listen', 'read']);
export type DiscoveryTrigger = z.infer<typeof discoveryTriggerSchema>;

export const storyMomentKindSchema = z.enum(['read', 'listen', 'witness']);
export type StoryMomentKind = z.infer<typeof storyMomentKindSchema>;

const degree = z.number().int().min(0).max(4);
export const fieldMotifSchema = z.tuple([degree, degree, degree]);
export type FieldMotif = z.infer<typeof fieldMotifSchema>;

export const storyMomentSchema = z
  .object({
    kind: storyMomentKindSchema,
    /** Three scale degrees shared by the site's light and music. */
    motif: fieldMotifSchema.optional(),
    heading: z.string().min(1).max(80),
    /** Evocative, observation-only story beat shown in the story-moment reader. */
    body: z.string().min(1),
    /** Short sound or atmospheric caption for captions/accessibility. */
    caption: z.string().min(1).max(120).optional(),
    audioCue: stableIdSchema.optional(),
  })
  .strict();
export type StoryMoment = z.infer<typeof storyMomentSchema>;

/** The scientific name of a living thing: genus and species, such as "Lucisquama concors". */
export const speciesSchema = z.string().regex(/^[A-Z][a-z]+ [a-z]+$/);

export const discoveryDefinitionSchema = z
  .object({
    ...base,
    region: stableIdSchema,
    type: discoveryTypeSchema,
    /**
     * Journal heading: what a diver would call it, in a few words and without an article. For a
     * living thing it is the nickname, the same as the `name` of the creature.
     */
    title: z.string().min(1).max(80),
    /** What the player factually perceives. Evidence only: no conclusions. */
    observation: z.string().min(1),
    trigger: discoveryTriggerSchema,
    location: z.object({ position: vec3Schema, radius: z.number().positive() }).optional(),
    /** For an `organism`: whether it is rooted. Decides the section that it is recorded in. */
    living: z.enum(['flora', 'fauna']).optional(),
    /** For an `organism` that is there itself, and not only something that it left. */
    species: speciesSchema.optional(),
    /** For what an animal left behind: the discovery of that animal. Not told before it is found. */
    trace: stableIdSchema.optional(),
    /** Optional authored story moment presented when this site is experienced. */
    storyMoment: storyMomentSchema.optional(),
    /** Author-facing links used by graph validation and editors. Never shown as "these connect". */
    relatedDiscoveries: z.array(stableIdSchema).default([]),
    /** Pattern IDs this evidence exhibits. Patterns are author-facing tags, never shown as text. */
    reveals: z.array(stableIdSchema).default([]),
    /**
     * Discoveries that must already be recorded for this one to register (recognising a signal
     * as "the same one" requires having heard it). Never used to block physical access.
     */
    prerequisites: z.array(stableIdSchema).default([]),
    spoilerTier: spoilerTierSchema,
  })
  .strict();
export type DiscoveryDefinition = z.infer<typeof discoveryDefinitionSchema>;

// ---------------------------------------------------------------------------------------------
// Patterns: recurring observable features that tie evidence together

export const patternDefinitionSchema = z
  .object({
    ...base,
    /** Internal description for authors. */
    description: z.string().min(1),
    spoilerTier: spoilerTierSchema,
  })
  .strict();
export type PatternDefinition = z.infer<typeof patternDefinitionSchema>;

// ---------------------------------------------------------------------------------------------
// Insights: understanding the player has demonstrated
//
// An insight dawns by itself, in whatever order its evidence comes in, once enough of what belongs
// together has been found, or once the mechanism that it explains has been worked.

export const insightTriggerSchema = z.discriminatedUnion('kind', [
  /** These belong together. `needs` of them are enough, or all of them when it is left out. */
  z
    .object({
      kind: z.literal('connection'),
      discoveries: z.array(stableIdSchema).min(2),
      needs: z.number().int().min(2).optional(),
    })
    .strict()
    .refine(
      ({ discoveries, needs }) => !needs || needs <= discoveries.length,
      'An insight cannot need more evidence than it lists',
    ),
  /** The player solves this puzzle (showing they understood, however they learned it). */
  z.object({ kind: z.literal('solution'), puzzle: stableIdSchema }).strict(),
  /** Rare: the observation is self-evident. Prefer the other two kinds. */
  z.object({ kind: z.literal('observation'), discovery: stableIdSchema }).strict(),
]);
export type InsightTrigger = z.infer<typeof insightTriggerSchema>;
export type InsightTriggerKind = InsightTrigger['kind'];

export const insightDefinitionSchema = z
  .object({
    ...base,
    title: z.string().min(1).max(80),
    /** Shown only once earned, written as the player's own realisation. */
    statement: z.string().min(1),
    /** The evidence that makes this insight reachable. */
    supportedBy: z.array(stableIdSchema).min(1),
    /** Any one trigger earns the insight. */
    earnedBy: z.array(insightTriggerSchema).min(1),
    /** Earlier discoveries whose meaning changes; the journal appends these annotations. */
    recontextualizes: z
      .array(z.object({ discovery: stableIdSchema, annotation: z.string().min(1) }).strict())
      .default([]),
    spoilerTier: spoilerTierSchema,
  })
  .strict();
export type InsightDefinition = z.infer<typeof insightDefinitionSchema>;

// ---------------------------------------------------------------------------------------------
// Puzzles: mechanisms in the world

export const puzzleDefinitionSchema = z
  .object({
    ...base,
    region: stableIdSchema,
    /** Internal description of how the mechanism works. Spoiler content. */
    mechanism: z.string().min(1),
    /**
     * Insights that EXPLAIN the mechanism. Author-facing only: a mechanism must open for any
     * player who performs the correct solution, whether or not they hold these insights.
     */
    explainedBy: z.array(stableIdSchema).default([]),
    spoilerTier: spoilerTierSchema,
  })
  .strict();
export type PuzzleDefinition = z.infer<typeof puzzleDefinitionSchema>;

// ---------------------------------------------------------------------------------------------
// Creatures and structures: minimal v1 shapes, to be extended by their owners via an ICP.

/** How an animal lives. The body is made for the species, but the way it lives can be shared. */
export const creatureHabitSchema = z.enum([
  /** Moves as one with its own kind and scatters from anything large. */
  'shoals',
  /** Comes up at night and gathers round lights. */
  'comes_to_light',
  /** Rushes through shoals from dusk until dawn. */
  'hunts',
  /** Warns, then shoves, anybody who stays on its ground. */
  'keeps_ground',
  /** Rooted, and draws in from light and haste. */
  'furls',
  /** Enormous, on one long round, and takes no notice of anybody. */
  'roams',
  /** Small and quick. Feeds by day round its burrows, and runs for them. */
  'burrows',
  /** Tall and slow. Sleeps on the sea bed, and walks the shore from dusk until dawn. */
  'wades',
  /** Shut tight under a shell until it rains. */
  'comes_with_rain',
  /** Circles in rising air by day, and roosts on high rock. */
  'soars',
  /** Very small, very many, and lit. Out over the plants after dusk. */
  'swarms',
  /** Rises from damp ground in mist and early light, and goes where the air goes. */
  'drifts',
  /** Curious. Comes to look at anything with a hull, and hides behind it. */
  'visits_hulls',
  /** Follows the hum of motors through the dark and grates at the plating. Shuns light. */
  'gnaws_hulls',
  /** Large, and grazes. Warns, then bluffs, then shoves anybody who still will not go. */
  'stands_ground',
  /** Slow, on bare rock. Lets its shells down when somebody comes, and they ring. */
  'rings_rock',
  /** Rooted, tall and close together. Whoever is in it is hard to see. */
  'veils',
  /** Runs across open courts on three long legs, and stands out of the wind for each gust. */
  'crosses_courts',
  /** Grazes up the faces of standing stone, and moves only on the beat. */
  'climbs_stone',
  /** Heavy, and crops the ground in a line abreast. */
  'grazes_in_line',
  /** Turns in a column of warm air, thin enough to see through. */
  'rides_warm_air',
  /** Comes up out of deep water at night, and follows the one in front round the stones. */
  'circles_at_night',
  /** Enormous, and mostly a curtain. Goes round the deep at one level, and folds on the beat. */
  'strains_water',
  /** Hangs under a bag of gas. Comes down to feed, and blows itself up to get away. */
  'lofts',
  /** Very small, winged and lit. Comes to look at anybody who stands still. */
  'keeps_evening',
  /** Swims nose to tail in one long string, and ties itself up while the water pulls. */
  'threads_current',
  /** Walks up falling sand, and holds on whenever that is drawn from under it. */
  'climbs_sand',
  /** Hangs under a forest in a herd, and pulls down the ends of it to eat. */
  'browses_roof',
  /** Buried under a lamp. Shuts on whoever stays beside it, once it has rattled at them. */
  'lies_in_wait',
  /** Armoured, and keeps to warm ground. Raises its plates, and only then runs at anybody. */
  'guards_heat',
  /** Stands on the skin of heavy water, and slides across it. */
  'skates_brine',
  /** Stands still on long legs, turned towards whatever is calling. */
  'stands_in_ooze',
  /** Enormous, the last of its kind, and calls on every beat of a long round. */
  'calls_round',
  /** Crops the beds in a herd by day, and sleeps upright under the surface at night. */
  'mows_beds',
  /** Small, on the bed, and there wherever something has sunk. Carries it off a piece at a time. */
  'clears_falls',
  /** Hunts by day, four together. They drive a shoal into a ball and take turns at it. */
  'drives_shoals',
  /** Curious. Swims beside somebody, looks where they look, and stops when they stop. */
  'keeps_step',
  /** Alone, in calm water. Shy one day, and the next it comes and asks to be stroked. */
  'asks_for_touch',
  /** Schools. All of them stop dead on the beat, edge on, and are gone. */
  'stops_dead',
  /** Schools in the deep by day, and comes up for the night. */
  'rises_at_dusk',
  /** Schools in the dark, and goes by sound alone. */
  'hears_all',
  /** Too small to see one of. A cloud of them drifts, and lights up where it is touched. */
  'blooms',
  /** Enormous, on six legs, and always on its way from one region to the next. Harmless. */
  'walks_shelf',
  /** Enormous, and flies through the water over everybody. Harmless. */
  'soars_under',
  /** Hunts along the walls of the trench. Goes round whoever it finds before it does anything. */
  'haunts_walls',
  /** Lives in a hole. Stands up out of it at whoever comes close. */
  'rears_up',
  /** Enormous, and asleep for most of the day. Breathes on the beat. */
  'breathes_slowly',
  /** Walks over the plains in single file, each holding on to the one in front. */
  'walks_in_line',
  /** A drifting chain of small ones. Its lights run together before it stings. */
  'strings_lights',
  /** Alone on the slopes. Turns itself inside out at whoever comes close, and then it is gone. */
  'turns_out',
  /** Hangs from the roofs of halls on lit threads, which go dark for anybody in a hurry. */
  'hangs_lit',
  /** Large, alone and harmless. Goes along behind lamps in the dark, and sleeps on the bed by day. */
  'keeps_behind',
  /** Small, flat on the bed and alone. Repeats after dark what it has heard. */
  'does_impressions',
  /** A few small ones that keep under the wings of anything that has wings, and swim along with it. */
  'rides_along',
  /** Small and nervous. Comes to a hand on a window, lays a fin there, and bolts. */
  'touches_glass',
  /** One of its kind, out in deep dark water, and it calls. */
  'goes_looking',
  /** Enormous, old and alone. Goes round over one place at night and sings, and then never again. */
  'sings_last',
  /** Comes for something very large that has sunk, bores into it, and stays until that is empty. */
  'empties_rooms',
  /** Rooted on old bones, with a light of its own. Draws in when it is touched. */
  'sits_on_bones',
  /** Carries its young on its back for years. One that hatches in somebody's hands takes to them. */
  'carries_its_young',
]);
export type CreatureHabit = z.infer<typeof creatureHabitSchema>;

export const creatureDefinitionSchema = z
  .object({
    ...base,
    name: z.string().min(1).max(60),
    regions: z.array(stableIdSchema).min(1),
    /** Path under assets/, e.g. "models/creatures/drifter.glb". */
    model: z.string().optional(),
    habit: creatureHabitSchema.optional(),
    /** Where it lives: how many, and how far from the middle they go. */
    grounds: z
      .array(
        z
          .object({
            at: vec3Schema,
            radius: z.number().positive().max(60),
            count: z.number().int().min(1).max(160),
          })
          .strict(),
      )
      .optional(),
    /** A closed course that it follows for ever, in metres. */
    round: z.array(vec3Schema).min(4).optional(),
    /** What it does instead for somebody whose suit goes that deep, and where it takes its time. */
    deeper: z
      .array(
        z
          .object({
            rated: z.number().positive(),
            round: z.array(vec3Schema).min(4),
            stops: z.array(vec3Schema).min(1),
          })
          .strict(),
      )
      .optional(),
    /** The same for a kind that has more than one, each with some of them on it. */
    rounds: z.array(z.array(vec3Schema).min(4)).min(1).optional(),
    /** Where it spends the hours that do not suit it, when that is not on its grounds. */
    roosts: z.array(vec3Schema).min(1).optional(),
    /** Discovery recorded when the creature is scanned. */
    scanDiscovery: stableIdSchema.optional(),
    /** What it can spare, unharmed, once it is in the journal. Each animal then rests. */
    sample: z
      .object({
        label: z.string().min(1).max(32),
        item: stableIdSchema,
        count: z.number().int().min(1).max(5),
        seconds: z.number().min(0.2).max(6),
        restSeconds: z.number().min(60),
      })
      .strict()
      .optional(),
    spoilerTier: spoilerTierSchema,
  })
  .strict();
export type CreatureDefinition = z.infer<typeof creatureDefinitionSchema>;

export const structureDefinitionSchema = z
  .object({
    ...base,
    name: z.string().min(1).max(60),
    region: stableIdSchema,
    model: z.string().optional(),
    position: vec3Schema.optional(),
    discoveries: z.array(stableIdSchema).default([]),
    spoilerTier: spoilerTierSchema,
  })
  .strict();
export type StructureDefinition = z.infer<typeof structureDefinitionSchema>;

// ---------------------------------------------------------------------------------------------
// Story slices: opening beats and the layers of the sea

export const openingBeatSchema = z
  .object({
    id: stableIdSchema,
    heading: z.string().min(1).max(80).optional(),
    text: z.string().min(1),
    caption: z.string().min(1).max(120).optional(),
    durationSeconds: z.number().positive().max(30),
  })
  .strict();
export type OpeningBeat = z.infer<typeof openingBeatSchema>;

/** A layer of the sea, from the surface down. Each one takes a better suit than the last. */
export const depthBandSchema = z
  .object({
    id: stableIdSchema,
    name: z.string().min(1).max(40),
    /** Metres of water at its top. It ends where the next begins. */
    from: z.number().min(0),
    to: z.number().positive(),
  })
  .strict();
export type DepthBandDefinition = z.infer<typeof depthBandSchema>;

export const equipmentCapabilitySchema = z.enum(['dive_depth', 'dive_light']);
export type EquipmentCapability = z.infer<typeof equipmentCapabilitySchema>;

export const equipmentGrantSchema = z
  .object({
    id: stableIdSchema,
    name: z.string().min(1).max(60),
    /** Physical discoveries, any of which grants this equipment (never an insight). */
    discoveries: z.array(stableIdSchema).min(1),
    capability: equipmentCapabilitySchema,
    description: z.string().min(1).max(240),
    notification: z.string().min(1).max(120),
    spoilerTier: spoilerTierSchema,
  })
  .strict();
export type EquipmentGrant = z.infer<typeof equipmentGrantSchema>;

export const revelationBeatSchema = z
  .object({
    id: stableIdSchema,
    heading: z.string().min(1).max(80),
    text: z.string().min(1),
    caption: z.string().min(1).max(120),
    durationSeconds: z.number().positive().max(30),
    audioCue: stableIdSchema.optional(),
  })
  .strict();
export type RevelationBeat = z.infer<typeof revelationBeatSchema>;

export const revelationStagingSchema = z
  .object({
    id: stableIdSchema,
    insight: stableIdSchema,
    puzzle: stableIdSchema,
    region: stableIdSchema,
    position: vec3Schema,
    lightShiftSeconds: z.number().positive().max(15),
    worldChange: z.string().min(1).max(240),
    beats: z.array(revelationBeatSchema).min(2),
    spoilerTier: spoilerTierSchema,
  })
  .strict();
export type RevelationStaging = z.infer<typeof revelationStagingSchema>;

/** What is shown once one of the two last mechanisms has been worked. */
export const endingSchema = z
  .object({
    puzzle: stableIdSchema,
    title: z.string().min(1).max(40),
    beats: z.array(openingBeatSchema).min(2).max(9),
    spoilerTier: spoilerTierSchema,
  })
  .strict();
export type Ending = z.infer<typeof endingSchema>;

export const storySliceSchema = z
  .object({
    ...base,
    title: z.string().min(1).max(80),
    regions: z.array(stableIdSchema).min(1),
    opening: z
      .object({
        title: z.string().min(1).max(80),
        subtitle: z.string().min(1).max(120),
        beats: z.array(openingBeatSchema).min(1),
      })
      .strict(),
    depths: z.array(depthBandSchema).min(1),
    equipmentGrants: z.array(equipmentGrantSchema).default([]),
    revelation: revelationStagingSchema.optional(),
    endings: z.array(endingSchema).optional(),
    spoilerTier: spoilerTierSchema,
  })
  .strict();
export type StorySliceDefinition = z.infer<typeof storySliceSchema>;

// ---------------------------------------------------------------------------------------------
// Expedition: materials, equipment, recipes and gathering sites

export const itemCategorySchema = z.enum([
  'mineral',
  'crystal',
  'organic',
  /** Formed in heat, cold or pressure that nobody can touch with a bare glove. */
  'extreme',
  /** Few places have it. */
  'rare',
  'salvage',
  'component',
  'supply',
  'equipment',
  /** Good for nothing but to be kept. */
  'keepsake',
]);
export type ItemCategory = z.infer<typeof itemCategorySchema>;

export const equipmentSlotSchema = z.enum([
  'hand',
  'head',
  'body',
  'back',
  'belt',
  'feet',
  'drive',
]);
export type EquipmentSlot = z.infer<typeof equipmentSlotSchema>;

const factor = z.number().positive().max(10);

/** What fitted equipment changes. Factors multiply together; everything else adds up. */
export const itemEffectsSchema = z
  .object({
    packSlots: z.number().int().min(1).max(40),
    airCapacity: factor,
    swimSpeed: factor,
    runSpeed: factor,
    gatherSpeed: factor,
    /** Opens sites that name this tier or a lower one. Bare hands are tier 0. */
    toolTier: z.number().int().min(1).max(5),
    lampMetres: z.number().positive().max(120),
    /** Handheld propulsion: metres per second at full throttle. */
    driveSpeed: z.number().positive().max(12),
    /** Seconds of full throttle in one charge. */
    driveSeconds: z.number().positive().max(900),
    /** Seconds of cutting in one charge. A tool without it needs no battery. */
    cutSeconds: z.number().positive().max(900),
    /** How quickly the drive answers a turn or the brake. */
    driveHandling: factor,
    /** Assembles habitat modules up to this many metres away, worn or carried. */
    buildMetres: z.number().positive().max(30),
    /** How slowly warmth is lost. 2 keeps it for twice as long. */
    insulation: factor,
    /** Metres of water added to what the suit is rated for. */
    ratedMetres: z.number().positive().max(1000),
    /** Turns aside this much of the harm from heat, fumes and pressure. */
    shielding: z.number().positive().max(1),
    /** How much of the wearer animals still hear and see. Lower is better. */
    quiet: z.number().positive().max(1),
    /** Takes a sample from a living thing without hurting it. */
    sampling: z.number().int().min(1).max(5),
    /** Lifts and holds what is too hot, too cold or too unstable to touch. */
    containment: z.number().int().min(1).max(5),
    /** Metres per second over the ground under an open sail. */
    glideSpeed: z.number().positive().max(16),
  })
  .partial()
  .strict();
export type ItemEffects = z.infer<typeof itemEffectsSchema>;

/** What a module changes in the vehicle it is fitted to. Factors multiply; the rest adds up. */
export const vehicleEffectsSchema = z
  .object({
    /** Metres added to what the hull is rated for. */
    depthMetres: z.number().min(-100).max(1000),
    speed: factor,
    /** Charge used by the motors for the same work. */
    drain: factor,
    /** How far the motors can be heard. */
    noise: factor,
    /** Damage taken from knocks and from pressure. */
    wear: factor,
    /** How well wheels hold the ground. */
    grip: factor,
    /** What the film on its roof makes of daylight. */
    film: factor,
    /** How fast its arm goes through rock. */
    cutting: factor,
    /** How hard its jets push, and how much longer they last for it. */
    thrust: factor,
    /** Charge it can hold. */
    cell: z.number().int().min(1).max(500),
    /** Cargo spaces. */
    spaces: z.number().int().min(1).max(40),
    lightMetres: z.number().positive().max(120),
    /** Reach of a sounding pulse. */
    sonarMetres: z.number().positive().max(400),
    /** It has a scanner of its own, which its pilot can use from the seat. */
    scans: z.literal(true),
  })
  .partial()
  .strict();
export type VehicleEffects = z.infer<typeof vehicleEffectsSchema>;

export const itemDefinitionSchema = z
  .object({
    ...base,
    name: z.string().min(1).max(32),
    category: itemCategorySchema,
    description: z.string().min(1).max(220),
    /** Where it forms, in the words of a field guide. Shown once the player has handled one. */
    source: z.string().min(1).max(160).optional(),
    stack: z.number().int().min(1).max(50),
    /** Drawing used in the pack, and its main colour. */
    icon: stableIdSchema,
    tint: z.string().regex(/^#[0-9a-f]{6}$/),
    equipment: z
      .object({ slot: equipmentSlotSchema, effects: itemEffectsSchema })
      .strict()
      .optional(),
    /** Fits one of the module bays of this class of vehicle. */
    fits: z.object({ vehicle: stableIdSchema, effects: vehicleEffectsSchema }).strict().optional(),
    /** Used up from the pack. Each is a fraction of the full amount. */
    use: z
      .object({
        /** What does not fit in the lungs at once is breathed after that, from what is in the hand. */
        breath: z.number().min(0).max(4),
        charge: z.number().min(0).max(1),
        warmth: z.number().min(0).max(1),
        /** Condition of the explorer and the suit. */
        mend: z.number().min(0).max(1),
        food: z.number().min(0).max(1),
        water: z.number().min(0).max(1),
        /** Left in place, to be noticed instead of whoever left it. */
        lure: z.enum(['light', 'hum']),
        /** Pays out behind a swimmer, and shows them the way back. */
        line: z.literal(true),
        /** Stands on the sea bed, where every beat of the ground presses a breath of air out of it. */
        bellows: z.literal(true),
        /** Held before the eyes in both hands. What it sees is kept, and is never used up. */
        camera: z.literal(true),
      })
      .partial()
      .strict()
      .optional(),
  })
  .strict();
export type ItemDefinition = z.infer<typeof itemDefinitionSchema>;

export const itemAmountSchema = z
  .object({ item: stableIdSchema, count: z.number().int().min(1).max(50) })
  .strict();
export type ItemAmount = z.infer<typeof itemAmountSchema>;

export const recipeDefinitionSchema = z
  .object({
    ...base,
    result: itemAmountSchema,
    ingredients: z.array(itemAmountSchema).min(1).max(6),
    group: z.enum(['components', 'equipment', 'supplies', 'reworking', 'vehicles']),
    seconds: z.number().min(0).max(20),
    /** Charge drawn from the bench. */
    power: z.number().min(0).max(100),
    /**
     * `start`: known from the beginning. `materials`: worked out once every ingredient has
     * been handled. `blueprint`: pieced together by scanning broken ones under water.
     * `experiment`: taught by a laboratory at home, by the experiment that names it.
     */
    unlock: z.enum(['start', 'materials', 'blueprint', 'experiment']),
    /** How many broken pieces have to be scanned for a `blueprint`. */
    fragments: z.number().int().min(1).max(8).optional(),
    /** Made only at this kind of bench. Any fabricator will do when it is left out. */
    station: z.enum(['galley']).optional(),
  })
  .strict();
export type RecipeDefinition = z.infer<typeof recipeDefinitionSchema>;

/**
 * What a laboratory at home finds out by itself while its owner is out. What comes of it is either
 * worked into the suit or the homes at once, for good, or it is a recipe that nothing else teaches.
 */
export const experimentDefinitionSchema = z
  .object({
    ...base,
    name: z.string().min(1).max(32),
    /** What is tried. */
    description: z.string().min(1).max(220),
    needs: z.array(itemAmountSchema).min(1).max(3),
    /** Playtime for as long as the home has power. */
    seconds: z.number().min(60).max(1800),
    /** Charge drawn when it starts. */
    power: z.number().min(0).max(60),
    /** What was seen in the end. */
    result: z.string().min(1).max(240),
    /** What is better from then on, in plain words. */
    gives: z.string().min(1).max(90),
    /** Factors, on top of whatever is worn. */
    effects: z
      .object({
        airCapacity: factor,
        swimSpeed: factor,
        gatherSpeed: factor,
        insulation: factor,
        lampMetres: factor,
        driveSeconds: factor,
        quiet: z.number().positive().max(1),
        /** Charge that every home can hold. */
        cells: factor,
        /** How fast everything grows at home. */
        growth: factor,
      })
      .partial()
      .strict(),
    /** Recipes that it gives away, by their ids. */
    teaches: z.array(stableIdSchema).min(1).max(3).optional(),
  })
  .strict();
export type ExperimentDefinition = z.infer<typeof experimentDefinitionSchema>;

/**
 * What only one kind of tool can do, however strong the others are. Nothing that is held in the
 * hand is any use for `cutting`: that takes the arm of a machine.
 */
export const toolNeedSchema = z.enum(['sampling', 'containment', 'cutting']);
export type ToolNeed = z.infer<typeof toolNeedSchema>;

/** How a material is taken. It sets the words, the sound and the movement of the hands. */
export const gatherMethodSchema = z.enum(['gather', 'break', 'cut', 'harvest', 'extract']);
export type GatherMethod = z.infer<typeof gatherMethodSchema>;

/** A kind of gathering site and every place it is found. Placements are authored, never rolled. */
export const depositDefinitionSchema = z
  .object({
    ...base,
    name: z.string().min(1).max(32),
    /** For a plant or an animal, or what is left of one. */
    species: speciesSchema.optional(),
    model: stableIdSchema,
    yields: z.array(itemAmountSchema).min(1).max(3),
    seconds: z.number().min(0.2).max(6),
    toolTier: z.number().int().min(0).max(5).default(0),
    /** Simulation seconds until the site can be worked again. */
    regrowSeconds: z.number().min(60),
    /** Metres of water it warms around it. Right beside it, that water scalds. */
    heatMetres: z.number().positive().max(40).optional(),
    method: gatherMethodSchema.optional(),
    needs: toolNeedSchema.optional(),
    /** Comes away in this many pieces. Each takes `seconds` and gives `yields`. */
    pieces: z.number().int().min(2).max(5).optional(),
    /** Stays shut the rest of the time. */
    opens: z.enum(['dark', 'rain']).optional(),
    /** Seconds that it can be worked, and then cannot. `harm` is for anybody still at it then. */
    rhythm: z
      .object({
        open: z.number().min(2).max(60),
        shut: z.number().min(1).max(60),
        harm: z.number().positive().max(0.5).optional(),
      })
      .strict()
      .optional(),
    /**
     * `[x, z, scale]` on the ground, or on the sea bed. The order is permanent: saves refer to
     * a site by its index, so add new places at the end and never remove one. In a cave there is
     * ground overhead as well: a fourth number is a height between the floor and the roof.
     */
    sites: z
      .array(z.tuple([z.number(), z.number(), z.number().min(0.4).max(2.5), z.number().optional()]))
      .min(1),
  })
  .strict();
export type DepositDefinition = z.infer<typeof depositDefinitionSchema>;

/** One thing to open, cut or read on a wreck. Each is recovered once and stays that way. */
export const salvagePartSchema = z
  .object({
    /** Which fixture of the model. Saves refer to `<wreck id>:<part>`, so it is permanent. */
    part: stableIdSchema,
    label: z.string().min(1).max(32),
    toolTier: z.number().int().min(0).max(5).default(0),
    needs: toolNeedSchema.optional(),
    /** Another part of the same wreck that has to be dealt with first. */
    after: stableIdSchema.optional(),
    seconds: z.number().min(0.2).max(8),
    yields: z.array(itemAmountSchema).max(4).default([]),
    /** What is written on it, or found with it. Shown once. */
    note: z.string().min(1).max(160).optional(),
  })
  .strict();
export type SalvagePart = z.infer<typeof salvagePartSchema>;

export const salvageDefinitionSchema = z
  .object({
    ...base,
    name: z.string().min(1).max(32),
    model: stableIdSchema,
    /** `[x, z]` on the ground or the sea bed. */
    at: z.tuple([z.number(), z.number()]),
    /** In a cave, a height between the floor and the roof. */
    below: z.number().optional(),
    /** Radians. The nose points along +X at zero. */
    heading: z.number().default(0),
    parts: z.array(salvagePartSchema).min(1).max(6),
  })
  .strict();
export type SalvageDefinition = z.infer<typeof salvageDefinitionSchema>;

/** One broken thing on the sea bed. With a `blueprint` it can be scanned, once. */
export const fragmentPieceSchema = z
  .object({
    /** Saves refer to `<site id>:<piece>`, so it is permanent. */
    piece: stableIdSchema,
    /** Which of the baked shapes it is. */
    model: stableIdSchema,
    /** The recipe or vehicle that it is a broken part of. */
    blueprint: stableIdSchema.optional(),
    at: vec3Schema,
    /** Its turn as a quaternion. */
    turn: z.tuple([z.number(), z.number(), z.number(), z.number()]),
  })
  .strict();
export type FragmentPiece = z.infer<typeof fragmentPieceSchema>;

/**
 * A place where equipment came to grief. Written by `tools/fragments/place.ts`, which lays every
 * piece on the ground where somebody decided that it should lie.
 */
export const fragmentSiteDefinitionSchema = z
  .object({ ...base, pieces: z.array(fragmentPieceSchema).min(1).max(14) })
  .strict();
export type FragmentSiteDefinition = z.infer<typeof fragmentSiteDefinitionSchema>;

/** One habitat module: what it costs and what it adds. Its size and look belong to its `shape`. */
export const moduleDefinitionSchema = z
  .object({
    ...base,
    name: z.string().min(1).max(32),
    description: z.string().min(1).max(220),
    group: z.enum(['rooms', 'power', 'fittings', 'outside']),
    shape: stableIdSchema,
    icon: stableIdSchema,
    tint: z.string().regex(/^#[0-9a-f]{6}$/),
    ingredients: z.array(itemAmountSchema).min(1).max(6),
    /** As for recipes: known from the beginning, or once every ingredient has been handled. */
    unlock: z.enum(['start', 'materials']),
    /** Charge made each second, or used when negative. */
    power: z.number().min(-1).max(2).default(0),
    /** Makes less power the deeper it stands. */
    sunlit: z.boolean().default(false),
    /** Metres from the nearest room that it can stand in the open. */
    cable: z.number().min(18).max(300).default(18),
    /** Charge it can store. */
    cell: z.number().min(0).max(500).default(0),
    /** Storage spaces it adds to its habitat. */
    spaces: z.number().int().min(0).max(40).default(0),
    /** Metres of water that it can be set down in. */
    depth: z.number().positive().max(1000).default(90),
    /** Cased and ribbed for the bottom of the sea, over the same shape. */
    armoured: z.boolean().default(false),
    /** Works only this close to one kind of gathering site. */
    beside: z
      .object({ deposit: stableIdSchema, metres: z.number().positive().max(20) })
      .strict()
      .optional(),
    /** How much nicer it makes a home. A comfortable home gives better rest. */
    comfort: z.number().int().min(1).max(5).optional(),
    /** Can be harvested, then grows back. Playtime seconds. */
    grows: z
      .object({ yields: z.array(itemAmountSchema).min(1).max(3), seconds: z.number().min(60) })
      .strict()
      .optional(),
  })
  .strict();
export type ModuleDefinition = z.infer<typeof moduleDefinitionSchema>;

/** What one more stage of a large vehicle costs, once the stages before it stand. */
export const vehicleStageSchema = z
  .object({
    name: z.string().min(1).max(32),
    description: z.string().min(1).max(220),
    ingredients: z.array(itemAmountSchema).min(1).max(8),
    /** How long it takes to go up. */
    seconds: z.number().min(1).max(120),
  })
  .strict();
export type VehicleStage = z.infer<typeof vehicleStageSchema>;

/** A vehicle that can be built. How it handles belongs to its `craft`, and its limits stand here. */
export const vehicleDefinitionSchema = z
  .object({
    ...base,
    name: z.string().min(1).max(32),
    description: z.string().min(1).max(220),
    /** Which class it is: its model, controls and berth. */
    craft: stableIdSchema,
    icon: stableIdSchema,
    tint: z.string().regex(/^#[0-9a-f]{6}$/),
    /** What it is put together from, or only its first stage when there are more. */
    ingredients: z.array(itemAmountSchema).min(1).max(6),
    /** The stages after the first, in order. They are built aboard it, wherever it lies. */
    stages: z.array(vehicleStageSchema).max(5).optional(),
    /** As for recipes. */
    unlock: z.enum(['start', 'materials', 'blueprint']),
    fragments: z.number().int().min(1).max(8).optional(),
    /** Metres of water the bare hull is rated for. */
    depth: z.number().positive().max(2000),
    /** Metres per second at cruise. */
    speed: z.number().positive().max(40),
    /** Charge it can store, and what the motors use each second at cruise. */
    cell: z.number().int().min(1).max(2000),
    drain: z.number().positive().max(20),
    /** Cargo spaces, and bays for modules. */
    spaces: z.number().int().min(0).max(60),
    bays: z.number().int().min(0).max(8),
    lightMetres: z.number().positive().max(120),
  })
  .strict();
export type VehicleDefinition = z.infer<typeof vehicleDefinitionSchema>;

// ---------------------------------------------------------------------------------------------
// Registry of content kinds: folder name -> schema. Adding a kind is an Interface Change.

export const CONTENT_KINDS = {
  regions: regionDefinitionSchema,
  discoveries: discoveryDefinitionSchema,
  patterns: patternDefinitionSchema,
  insights: insightDefinitionSchema,
  puzzles: puzzleDefinitionSchema,
  creatures: creatureDefinitionSchema,
  structures: structureDefinitionSchema,
  story: storySliceSchema,
  items: itemDefinitionSchema,
  recipes: recipeDefinitionSchema,
  experiments: experimentDefinitionSchema,
  deposits: depositDefinitionSchema,
  salvage: salvageDefinitionSchema,
  fragments: fragmentSiteDefinitionSchema,
  modules: moduleDefinitionSchema,
  vehicles: vehicleDefinitionSchema,
} as const;

export type ContentKind = keyof typeof CONTENT_KINDS;

export interface ContentBundle {
  readonly regions: readonly RegionDefinition[];
  readonly discoveries: readonly DiscoveryDefinition[];
  readonly patterns: readonly PatternDefinition[];
  readonly insights: readonly InsightDefinition[];
  readonly puzzles: readonly PuzzleDefinition[];
  readonly creatures: readonly CreatureDefinition[];
  readonly structures: readonly StructureDefinition[];
  readonly story?: readonly StorySliceDefinition[];
  readonly items?: readonly ItemDefinition[];
  readonly recipes?: readonly RecipeDefinition[];
  readonly experiments?: readonly ExperimentDefinition[];
  readonly deposits?: readonly DepositDefinition[];
  readonly salvage?: readonly SalvageDefinition[];
  readonly fragments?: readonly FragmentSiteDefinition[];
  readonly modules?: readonly ModuleDefinition[];
  readonly vehicles?: readonly VehicleDefinition[];
}

export const CONTENT_KIND_NAMES = Object.keys(CONTENT_KINDS) as ContentKind[];

export function isContentKind(value: string): value is ContentKind {
  return Object.hasOwn(CONTENT_KINDS, value);
}

export function emptyContentBundle(): ContentBundle {
  return {
    regions: [],
    discoveries: [],
    patterns: [],
    insights: [],
    puzzles: [],
    creatures: [],
    structures: [],
    story: [],
    items: [],
    recipes: [],
    experiments: [],
    deposits: [],
    salvage: [],
    fragments: [],
    modules: [],
    vehicles: [],
  };
}
