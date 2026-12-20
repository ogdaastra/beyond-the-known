import type { SerializedContentFile } from './editor-state';

export interface WritableFileLike {
  write(data: string): Promise<void>;
  close(): Promise<void>;
}

export interface FileHandleLike {
  createWritable(): Promise<WritableFileLike>;
}

export interface DirectoryHandleLike {
  readonly name: string;
  getDirectoryHandle(name: string, options?: { create?: boolean }): Promise<DirectoryHandleLike>;
  getFileHandle(name: string, options?: { create?: boolean }): Promise<FileHandleLike>;
}

interface WindowWithDirectoryPicker {
  showDirectoryPicker?: (options?: {
    id?: string;
    mode?: 'read' | 'readwrite';
  }) => Promise<DirectoryHandleLike>;
}

export function supportsDirectoryPicker(): boolean {
  const host = globalThis as unknown as WindowWithDirectoryPicker;
  return typeof host.showDirectoryPicker === 'function';
}

export async function pickContentDirectory(): Promise<DirectoryHandleLike> {
  const host = globalThis as unknown as WindowWithDirectoryPicker;
  if (typeof host.showDirectoryPicker !== 'function') {
    throw new Error('This browser does not support File System Access directory picking.');
  }
  return host.showDirectoryPicker({ id: 'btk-content-dir', mode: 'readwrite' });
}

function splitContentRelativePath(repoPath: string): string[] {
  const normalized = repoPath.replace(/\\/g, '/').replace(/^\.?\//, '');
  if (!normalized.startsWith('content/') || normalized.includes('..')) {
    throw new Error(`Refusing to write outside content/: "${repoPath}"`);
  }
  return normalized.slice('content/'.length).split('/').filter(Boolean);
}

/**
 * Resolves a handle to either the `content/` folder itself or the repository root containing
 * `content/`, then writes each modified JSON file back to disk.
 */
export async function writeFilesToDirectoryHandle(
  rootHandle: DirectoryHandleLike,
  files: readonly SerializedContentFile[],
): Promise<readonly string[]> {
  let contentDir = rootHandle;
  if (rootHandle.name !== 'content') {
    try {
      contentDir = await rootHandle.getDirectoryHandle('content', { create: false });
    } catch {
      // Allow choosing a folder named differently that directly contains content kinds.
      contentDir = rootHandle;
    }
  }

  const written: string[] = [];
  for (const file of files) {
    const segments = splitContentRelativePath(file.path);
    const fileName = segments.pop();
    if (!fileName) throw new Error(`Invalid content file path: "${file.path}"`);

    let dir = contentDir;
    for (const part of segments) {
      dir = await dir.getDirectoryHandle(part, { create: true });
    }
    const handle = await dir.getFileHandle(fileName, { create: true });
    const writable = await handle.createWritable();
    try {
      await writable.write(file.json);
    } finally {
      await writable.close();
    }
    written.push(file.path);
  }
  return written;
}

export const LOCAL_WRITEBACK_URL = 'http://127.0.0.1:5174/write';

/**
 * Optional local dev write-back bridge (`npx tsx tools/mystery-editor/writeback-node.ts`) for
 * browsers without File System Access API support.
 */
export async function writeFilesToLocalBridge(
  files: readonly SerializedContentFile[],
  endpoint = LOCAL_WRITEBACK_URL,
): Promise<readonly string[]> {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ files }),
  });
  const payload = (await response.json()) as {
    written?: string[];
    error?: string;
  };
  if (!response.ok || !Array.isArray(payload.written)) {
    throw new Error(payload.error ?? `Write-back bridge returned HTTP ${response.status}`);
  }
  return payload.written;
}

export function downloadContentFile(file: SerializedContentFile): void {
  const name = file.path.split('/').pop() ?? 'content.json';
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([file.json], { type: 'application/json' }));
  link.download = name;
  link.click();
  setTimeout(() => {
    URL.revokeObjectURL(link.href);
  }, 1000);
}
