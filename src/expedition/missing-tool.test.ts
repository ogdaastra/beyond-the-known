import { expect, it } from 'vitest';
import type { ItemDefinition } from '../contracts';
import { missingTool } from './deposits';

const tool = (name: string, toolTier: number, gatherSpeed: number) =>
  ({ name, equipment: { slot: 'hand', effects: { toolTier, gatherSpeed } } }) as ItemDefinition;

it('names the first tool that opens a site, whatever order they are read in', () => {
  const tools = [
    tool('Better pick', 1, 2.4),
    tool('Pick', 1, 1.6),
    tool('Better cutter', 2, 1.8),
    tool('Old cutter', 2, 1.2),
    tool('Drill', 3, 2.1),
  ];
  for (const items of [tools, [...tools].reverse()]) {
    expect(missingTool(items, 1)).toBe('a Pick');
    expect(missingTool(items, 2)).toBe('an Old cutter');
    expect(missingTool(items, 3)).toBe('a Drill');
  }
  expect(missingTool(tools, 4)).toBe('a better tool');
});

it('names no tool for what no hand can cut', () => {
  const best = tool('Drill', 9, 9);
  expect(missingTool([best], 1, 'cutting')).toBe(missingTool([], 1, 'cutting'));
  expect(missingTool([best], 1, 'cutting')).not.toContain('Drill');
});
