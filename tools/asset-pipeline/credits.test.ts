import { readFileSync, readdirSync } from 'node:fs';
import { relative, sep, join } from 'node:path';
import { expect, it } from 'vitest';
import { kit } from './kit';
import { model } from './model';

const generated = kit.map(({ name }) => 'models/modular/' + name + '.glb');

/** What a source may be free under. The text of Apache-2.0 has to lie beside what is under it. */
const FREE = new Set(['CC0', 'Public domain', 'Apache-2.0']);

function checkCredits(markdown: string, files: string[]) {
  const remaining = new Set(files);
  const claimed = new Set<string>();
  for (const line of markdown.split('\n')) {
    if (!line.startsWith('|')) continue;
    const cells = line
      .slice(1, -1)
      .split('|')
      .map((s) => s.trim());
    const [asset, source, author, licence] = cells;
    if (asset === 'Asset' || asset?.match(/^-+$/)) continue;
    const path = asset?.match(/^`([^`]+)`$/)?.[1];
    if (!line.endsWith('|') || cells.length !== 4 || !path || !source || !author)
      throw new Error('Incomplete credit ' + line);
    // Something made from several recordings names each of them, and what each is free under.
    if (licence?.split(' + ').every((each) => FREE.has(each))) {
      if (source.split(' + ').some((page) => !/^https:\/\/\S+$/.test(page) || !URL.canParse(page)))
        throw new Error('Missing source page for ' + path);
    } else if (licence !== 'Self-made') throw new Error('Unsupported licence for ' + path);

    const isKit = path === 'models/modular/*.glb';
    if (isKit && (source !== 'tools/asset-pipeline/kit.ts' || licence !== 'Self-made'))
      throw new Error('Incorrect kit provenance');
    for (const file of isKit ? generated : [path]) {
      if (claimed.has(file)) throw new Error('Duplicate credit for ' + file);
      if (!remaining.delete(file)) throw new Error('Unknown asset ' + file);
      claimed.add(file);
    }
  }
  if (remaining.size) throw new Error('Uncredited assets: ' + [...remaining].join(', '));
}

it('accounts for every shipped asset exactly once, including audio and shaders', () => {
  const files = readdirSync('assets', { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile() && !/^(?:\.gitkeep|.*\.(?:md|json|txt))$/.test(f.name))
    .map((f) => relative('assets', join(f.parentPath, f.name)).split(sep).join('/'));
  checkCredits(readFileSync('assets/CREDITS.md', 'utf8'), files);
});

it('reproduces each credited kit GLB from the original profiles', async () => {
  for (const item of kit) {
    const { glb, name } = await model(item);
    expect(glb.equals(readFileSync('assets/models/modular/' + name + '.glb')), name).toBe(true);
  }
});

it('does not let an extra file inherit a generated credit', () => {
  const row =
    '| `models/modular/*.glb` | tools/asset-pipeline/kit.ts | Beyond the Known | Self-made |';
  expect(() => {
    checkCredits(row, [...generated, 'models/modular/extra.glb']);
  }).toThrow('extra.glb');
});

it('requires authors, exact coverage, allowed licences and CC0 source links', () => {
  const files = ['audio/example.ogg'];
  const row = '| `audio/example.ogg` | https://example.org/item | Artist | CC0 |';
  checkCredits(row, files);
  expect(() => {
    checkCredits(row.replace('Artist', ''), files);
  }).toThrow('Incomplete');
  expect(() => {
    checkCredits(row.replace('CC0', 'CC-BY'), files);
  }).toThrow('Unsupported');
  expect(() => {
    checkCredits(row.replace('https://', ''), files);
  }).toThrow('source page');
  expect(() => {
    checkCredits(row + '\n' + row, files);
  }).toThrow('Duplicate');
  expect(() => {
    checkCredits(row, []);
  }).toThrow('Unknown');
});
