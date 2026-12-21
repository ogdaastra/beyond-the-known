/**
 * Content schemas (version 1).
 *
 * Content is data, not code: regions, discoveries, insights and puzzles live as JSON under
 * `content/<kind>/`. These schemas are the single source of truth for that JSON. They are
 * used at runtime (dev builds validate on load) and by `npm run validate:content`, which
 * also checks the mystery graph for broken references and unreachable discoveries.
 *
 * Changing a schema is an Interface Change: see docs/technical/INTERFACES.md.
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
 * Tooling uses this to produce spoiler-safe reports for the creative director.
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
// Regions (owner: Agent 2)

export const regionDefinitionSchema = z
  .object({
    ...base,
    /** Player-facing name. Keep it spoiler-safe. */
    name: z.string().min(1).max(60),
    biome: stableIdSchema,
    bounds: z.object({ min: vec3Schema, max: vec3Schema }),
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
// Discoveries: evidence the player observes (owner: Agent 3)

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
    chapter: z.number().int().min(1).max(6),
    order: z.number().int().min(1),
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

export const discoveryDefinitionSchema = z
  .object({
    ...base,
    region: stableIdSchema,
    type: discoveryTypeSchema,
    /** Journal heading. Descriptive, never interpretive ("Unidentified Transmission"). */
    title: z.string().min(1).max(80),
    /** What the player factually perceives. Evidence only: no conclusions. */
    observation: z.string().min(1),
    trigger: discoveryTriggerSchema,
    location: z.object({ position: vec3Schema, radius: z.number().positive() }).optional(),
    /** Optional chapter index (1–6) for chaptered journal organisation. */
    chapter: z.number().int().min(1).max(6).optional(),
    /** Optional authored story moment presented when this route site is experienced. */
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
// Patterns: recurring observable features that tie evidence together (owner: Agent 3)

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
// Insights: understanding the player has demonstrated (owner: Agent 3)
//
// Collecting evidence is not understanding it. An insight is recorded only when the player
// demonstrates it: by connecting evidence in the journal, or by solving the mechanism it explains.

export const insightTriggerSchema = z.discriminatedUnion('kind', [
  /** The player links these discoveries together in the journal. */
  z.object({ kind: z.literal('connection'), discoveries: z.array(stableIdSchema).min(2) }).strict(),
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
// Puzzles: mechanisms in the world (owners: Agent 5 mechanics, Agent 3 meaning)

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

export const creatureDefinitionSchema = z
  .object({
    ...base,
    name: z.string().min(1).max(60),
    regions: z.array(stableIdSchema).min(1),
    /** Path under assets/, e.g. "models/creatures/drifter.glb". */
    model: z.string().optional(),
    /** Discovery recorded when the creature is scanned. */
    scanDiscovery: stableIdSchema.optional(),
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
// Story slices: opening beats, arrival cards, chapters and goal lines (owner: Agent 3)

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

export const arrivalCardSchema = z
  .object({
    region: stableIdSchema,
    title: z.string().min(1).max(60),
    subtitle: z.string().min(1).max(100),
  })
  .strict();
export type ArrivalCard = z.infer<typeof arrivalCardSchema>;

export const goalConditionSchema = z.discriminatedUnion('kind', [
  z
    .object({ kind: z.literal('any_discovery'), discoveries: z.array(stableIdSchema).min(1) })
    .strict(),
  z
    .object({
      kind: z.literal('min_discoveries'),
      discoveries: z.array(stableIdSchema).min(2),
      count: z.number().int().min(1),
    })
    .strict(),
  z
    .object({
      kind: z.literal('all_discoveries'),
      discoveries: z.array(stableIdSchema).min(1),
      /** Optional questions keyed by outstanding discovery, after the first observation. */
      followUps: z.record(stableIdSchema, z.string().min(1).max(140)).optional(),
    })
    .strict()
    .refine(
      ({ discoveries, followUps }) =>
        Object.keys(followUps ?? {}).every((id) => discoveries.includes(id)),
      'Follow-up questions must belong to the same investigation',
    ),
  z.object({ kind: z.literal('any_insight'), insights: z.array(stableIdSchema).min(1) }).strict(),
  z.object({ kind: z.literal('puzzle_solved'), puzzle: stableIdSchema }).strict(),
]);
export type GoalCondition = z.infer<typeof goalConditionSchema>;

export const goalStepSchema = z
  .object({
    id: stableIdSchema,
    order: z.number().int().min(1),
    chapter: z.number().int().min(1).max(6),
    region: stableIdSchema,
    /** On-screen investigation line: what to look into next, never a conclusion. */
    prompt: z.string().min(1).max(140),
    detail: z.string().min(1).max(260).optional(),
    completeWhen: goalConditionSchema.optional(),
  })
  .strict();
export type GoalStep = z.infer<typeof goalStepSchema>;

export const chapterDefinitionSchema = z
  .object({
    number: z.number().int().min(1).max(6),
    id: stableIdSchema,
    title: z.string().min(1).max(60),
    summary: z.string().min(1).max(200),
  })
  .strict();
export type ChapterDefinition = z.infer<typeof chapterDefinitionSchema>;

export const equipmentCapabilitySchema = z.enum(['signal_range', 'dive_depth', 'dive_light']);
export type EquipmentCapability = z.infer<typeof equipmentCapabilitySchema>;

export const equipmentGrantSchema = z
  .object({
    id: stableIdSchema,
    name: z.string().min(1).max(60),
    /** Physical discovery that grants this equipment (never an insight, Pillar 1 / D-006). */
    discovery: stableIdSchema,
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
    returnPrompt: z.string().min(1).max(160),
    beats: z.array(revelationBeatSchema).min(2),
    spoilerTier: spoilerTierSchema,
  })
  .strict();
export type RevelationStaging = z.infer<typeof revelationStagingSchema>;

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
        firstGoal: stableIdSchema,
      })
      .strict(),
    arrivalCards: z.array(arrivalCardSchema).default([]),
    chapters: z.array(chapterDefinitionSchema).min(1),
    goals: z.array(goalStepSchema).min(1),
    equipmentGrants: z.array(equipmentGrantSchema).default([]),
    revelation: revelationStagingSchema.optional(),
    spoilerTier: spoilerTierSchema,
  })
  .strict();
export type StorySliceDefinition = z.infer<typeof storySliceSchema>;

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
  };
}
