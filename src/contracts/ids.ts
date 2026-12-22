/**
 * Stable identifiers.
 *
 * Every piece of content and every persistent entity has a stable ID: lowercase snake_case,
 * globally unique across ALL content kinds, and permanent once merged to `main`.
 * Saves reference IDs, so an ID is never renamed or reused. Retire content by setting
 * `deprecated: true` in its definition instead.
 */

declare const brand: unique symbol;

/** Nominal typing: a `DiscoveryId` cannot be passed where a `RegionId` is expected. */
export type Brand<T, B extends string> = T & { readonly [brand]: B };

export type RegionId = Brand<string, 'RegionId'>;
export type DiscoveryId = Brand<string, 'DiscoveryId'>;
export type InsightId = Brand<string, 'InsightId'>;
export type PatternId = Brand<string, 'PatternId'>;
export type PuzzleId = Brand<string, 'PuzzleId'>;
export type CreatureId = Brand<string, 'CreatureId'>;
export type StructureId = Brand<string, 'StructureId'>;
export type StoryId = Brand<string, 'StoryId'>;
export type ItemId = Brand<string, 'ItemId'>;
export type RecipeId = Brand<string, 'RecipeId'>;
export type DepositId = Brand<string, 'DepositId'>;
export type VehicleId = Brand<string, 'VehicleId'>;
/** Runtime entity in the world (an interactable object, a creature instance, a door). */
export type EntityId = Brand<string, 'EntityId'>;
/** Logical sound name; the audio engine maps cues to actual files. */
export type AudioCueId = Brand<string, 'AudioCueId'>;
export type SaveSlotId = Brand<string, 'SaveSlotId'>;

/** `arrival_basin`, `basin_signal_001`. No leading digits, no double underscores. */
export const STABLE_ID_PATTERN = /^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/;

export const MAX_STABLE_ID_LENGTH = 64;

export function isStableId(value: string): boolean {
  return value.length <= MAX_STABLE_ID_LENGTH && STABLE_ID_PATTERN.test(value);
}

function checked(kind: string, value: string): string {
  if (!isStableId(value)) {
    throw new Error(`Invalid ${kind} "${value}": IDs must be lowercase snake_case`);
  }
  return value;
}

export const regionId = (value: string): RegionId => checked('RegionId', value) as RegionId;
export const discoveryId = (value: string): DiscoveryId =>
  checked('DiscoveryId', value) as DiscoveryId;
export const insightId = (value: string): InsightId => checked('InsightId', value) as InsightId;
export const patternId = (value: string): PatternId => checked('PatternId', value) as PatternId;
export const puzzleId = (value: string): PuzzleId => checked('PuzzleId', value) as PuzzleId;
export const creatureId = (value: string): CreatureId => checked('CreatureId', value) as CreatureId;
export const structureId = (value: string): StructureId =>
  checked('StructureId', value) as StructureId;
export const storyId = (value: string): StoryId => checked('StoryId', value) as StoryId;
export const itemId = (value: string): ItemId => checked('ItemId', value) as ItemId;
export const recipeId = (value: string): RecipeId => checked('RecipeId', value) as RecipeId;
export const depositId = (value: string): DepositId => checked('DepositId', value) as DepositId;
export const vehicleId = (value: string): VehicleId => checked('VehicleId', value) as VehicleId;
export const entityId = (value: string): EntityId => checked('EntityId', value) as EntityId;
export const audioCueId = (value: string): AudioCueId => checked('AudioCueId', value) as AudioCueId;
export const saveSlotId = (value: string): SaveSlotId => checked('SaveSlotId', value) as SaveSlotId;
