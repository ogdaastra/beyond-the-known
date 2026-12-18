import { describe, expect, it } from 'vitest';
import { classifyContentPath, parseContent } from './parse-content';

const discovery = {
  schemaVersion: 1,
  id: 'mock_signal_a',
  region: 'mock_test_range',
  type: 'signal',
  title: 'Test Signal A',
  observation: 'Placeholder observation.',
  trigger: 'listen',
  spoilerTier: 0,
};

describe('classifyContentPath', () => {
  it('recognises main and mock content folders', () => {
    expect(classifyContentPath('content/discoveries/basin.json')).toEqual({
      set: 'main',
      kind: 'discoveries',
    });
    expect(classifyContentPath('/content/_mock/regions/a.json')).toEqual({
      set: 'mock',
      kind: 'regions',
    });
    expect(classifyContentPath('content/unknown/a.json')).toBeNull();
    expect(classifyContentPath('src/foo.json')).toBeNull();
  });
});

describe('parseContent', () => {
  it('parses single objects and arrays, applying defaults', () => {
    const { bundle, issues } = parseContent(
      [
        { path: 'content/discoveries/a.json', data: discovery },
        { path: 'content/discoveries/b.json', data: [{ ...discovery, id: 'mock_signal_b' }] },
      ],
      'main',
    );
    expect(issues).toEqual([]);
    expect(bundle.discoveries.map((d) => d.id)).toEqual(['mock_signal_a', 'mock_signal_b']);
    expect(bundle.discoveries[0]?.relatedDiscoveries).toEqual([]);
  });

  it('reports invalid entries without throwing', () => {
    const { bundle, issues } = parseContent(
      [{ path: 'content/discoveries/bad.json', data: { ...discovery, id: 'Bad-ID', extra: 1 } }],
      'main',
    );
    expect(bundle.discoveries).toHaveLength(0);
    expect(issues.length).toBeGreaterThan(0);
    expect(issues[0]?.path).toBe('content/discoveries/bad.json');
  });

  it('keeps mock content separate from main content', () => {
    const files = [{ path: 'content/_mock/discoveries/a.json', data: discovery }];
    expect(parseContent(files, 'main').bundle.discoveries).toHaveLength(0);
    expect(parseContent(files, 'mock').bundle.discoveries).toHaveLength(1);
  });
});
