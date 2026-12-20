import type {
  ContentBundle,
  ContentService,
  CreatureDefinition,
  DiscoveryDefinition,
  InsightDefinition,
  PatternDefinition,
  PuzzleDefinition,
  RegionDefinition,
  StorySliceDefinition,
  StructureDefinition,
} from '../../contracts';

function index<T extends { readonly id: string }>(items: readonly T[]): ReadonlyMap<string, T> {
  return new Map(items.map((item) => [item.id, item]));
}

export function createContentService(bundle: ContentBundle): ContentService {
  const regions = index<RegionDefinition>(bundle.regions);
  const discoveries = index<DiscoveryDefinition>(bundle.discoveries);
  const patterns = index<PatternDefinition>(bundle.patterns);
  const insights = index<InsightDefinition>(bundle.insights);
  const puzzles = index<PuzzleDefinition>(bundle.puzzles);
  const creatures = index<CreatureDefinition>(bundle.creatures);
  const structures = index<StructureDefinition>(bundle.structures);
  const story = index<StorySliceDefinition>(bundle.story ?? []);
  return {
    bundle,
    region: (id) => regions.get(id),
    discovery: (id) => discoveries.get(id),
    pattern: (id) => patterns.get(id),
    insight: (id) => insights.get(id),
    puzzle: (id) => puzzles.get(id),
    creature: (id) => creatures.get(id),
    structure: (id) => structures.get(id),
    story: (id) => story.get(id),
  };
}
