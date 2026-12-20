import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { parseContent, type ContentFile } from '../../src/core/content';
import { validateContentGraph } from '../validators/content-graph';
import { MysteryEditorState } from './editor-state';
import { writeFilesToDirectoryHandle, type DirectoryHandleLike } from './writeback';
import { writeContentFilesToDisk } from './writeback-node';

function baseFiles(): ContentFile[] {
  return [
    {
      path: 'content/regions/reg_a.json',
      data: {
        schemaVersion: 1,
        id: 'reg_a',
        name: 'Region A',
        biome: 'coast',
        bounds: { min: [-64, -16, -64], max: [64, 64, 64] },
        adjacent: [],
      },
    },
    {
      path: 'content/discoveries/reg_a.json',
      data: [
        {
          schemaVersion: 1,
          id: 'disc_a',
          region: 'reg_a',
          type: 'signal',
          title: 'Signal A',
          observation: 'Observed a steady pulse.',
          trigger: 'listen',
          relatedDiscoveries: [],
          reveals: ['pat_a'],
          prerequisites: [],
          spoilerTier: 0,
        },
        {
          schemaVersion: 1,
          id: 'disc_b',
          region: 'reg_a',
          type: 'structure',
          title: 'Structure B',
          observation: 'Observed carved notches.',
          trigger: 'scan',
          relatedDiscoveries: [],
          reveals: ['pat_a'],
          prerequisites: [],
          spoilerTier: 1,
        },
      ],
    },
    {
      path: 'content/patterns/core.json',
      data: [
        {
          schemaVersion: 1,
          id: 'pat_a',
          description: 'Shared pulse pattern.',
          spoilerTier: 1,
        },
      ],
    },
  ];
}

function makeMockDirectory(
  name: string,
  files: Map<string, string>,
  prefix = '',
): DirectoryHandleLike {
  return {
    name,
    getDirectoryHandle(childName: string): Promise<DirectoryHandleLike> {
      const next = prefix ? `${prefix}/${childName}` : childName;
      return Promise.resolve(makeMockDirectory(childName, files, next));
    },
    getFileHandle(fileName: string) {
      const fullKey = prefix ? `${prefix}/${fileName}` : fileName;
      return Promise.resolve({
        createWritable() {
          let buf = '';
          return Promise.resolve({
            write(data: string) {
              buf += data;
              return Promise.resolve();
            },
            close() {
              files.set(fullKey, buf);
              return Promise.resolve();
            },
          });
        },
      });
    },
  };
}

describe('Mystery Editor write-back', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir) rmSync(dir, { recursive: true, force: true });
    }
  });

  it('writes modified files to disk and round-trips cleanly through parseContent + validateContentGraph', () => {
    const root = mkdtempSync(join(tmpdir(), 'btk-mystery-wb-'));
    tempDirs.push(root);

    const files = baseFiles();
    const editor = new MysteryEditorState(files, 'main');
    expect(editor.addDiscoveryRelated('disc_a', 'disc_b', true)).toBe(true);

    const prepared = editor.prepareWriteBack();
    expect(prepared.ok).toBe(true);
    if (!prepared.ok) return;

    const written = writeContentFilesToDisk(root, prepared.files);
    expect(written).toEqual(['content/discoveries/reg_a.json']);

    const onDisk = JSON.parse(
      readFileSync(join(root, 'content/discoveries/reg_a.json'), 'utf8'),
    ) as unknown;
    const reloadedFiles: ContentFile[] = files.map((f) =>
      f.path === 'content/discoveries/reg_a.json' ? { path: f.path, data: onDisk } : f,
    );
    const parsed = parseContent(reloadedFiles, 'main');
    expect(parsed.issues).toHaveLength(0);

    const report = validateContentGraph(parsed.bundle);
    expect(report.errors).toHaveLength(0);
    expect(report.warnings).toHaveLength(0);
    expect(parsed.bundle.discoveries.find((d) => d.id === 'disc_a')?.relatedDiscoveries).toEqual([
      'disc_b',
    ]);
  });

  it('rejects path traversal and schema-invalid writes without touching disk', () => {
    const root = mkdtempSync(join(tmpdir(), 'btk-mystery-sec-'));
    tempDirs.push(root);

    expect(() =>
      writeContentFilesToDisk(root, [{ path: 'content/../package.json', json: '{}' }]),
    ).toThrow(/escapes content\/|Unknown content folder/i);

    expect(() => writeContentFilesToDisk(root, [{ path: 'src/main.ts', json: '{}' }])).toThrow(
      /non-content path/i,
    );

    expect(() =>
      writeContentFilesToDisk(root, [
        {
          path: 'content/patterns/bad.json',
          json: JSON.stringify({ schemaVersion: 1, id: 'pat_bad' }),
        },
      ]),
    ).toThrow(/Schema error/i);
  });

  it('writes dirty files through a File System Access DirectoryHandleLike', async () => {
    const stored = new Map<string, string>();
    const contentHandle = makeMockDirectory('content', stored);

    const editor = new MysteryEditorState(baseFiles(), 'main');
    expect(editor.addDiscoveryPrerequisite('disc_b', 'disc_a')).toBe(true);

    const prepared = editor.prepareWriteBack();
    expect(prepared.ok).toBe(true);
    if (!prepared.ok) return;

    const written = await writeFilesToDirectoryHandle(contentHandle, prepared.files);
    expect(written).toEqual(['content/discoveries/reg_a.json']);
    expect(stored.has('discoveries/reg_a.json')).toBe(true);
    expect(stored.get('discoveries/reg_a.json')).toContain(
      '"prerequisites": [\n      "disc_a"\n    ]',
    );

    await expect(
      writeFilesToDirectoryHandle(contentHandle, [{ path: '../evil.json', json: '{}' }]),
    ).rejects.toThrow(/outside content\//i);
  });
});
