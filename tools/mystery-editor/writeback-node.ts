/**
 * Dev-only Node write-back helper and optional localhost HTTP bridge for Mystery Editor v1.
 *
 * Usage (alongside `npm run dev`):
 *   npx tsx tools/mystery-editor/writeback-node.ts
 *
 * Strictly confined to `<repoRoot>/content/*.json`, validating every entry against
 * `CONTENT_KINDS` before touching disk. Never imported by game runtime code.
 */
import { createServer } from 'node:http';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONTENT_KINDS } from '../../src/contracts';
import { classifyContentPath } from '../../src/core/content';
import type { SerializedContentFile } from './editor-state';

export function writeContentFilesToDisk(
  rootDir: string,
  files: readonly SerializedContentFile[],
): readonly string[] {
  const contentRoot = resolve(rootDir, 'content');
  const validated: { absolute: string; path: string; json: string }[] = [];

  for (const file of files) {
    const normalized = file.path.replace(/\\/g, '/').replace(/^\.?\//, '');
    if (!normalized.startsWith('content/') || !normalized.endsWith('.json')) {
      throw new Error(`Refusing non-content path: "${file.path}"`);
    }
    const classified = classifyContentPath(normalized);
    if (!classified) {
      throw new Error(`Unknown content folder in path: "${file.path}"`);
    }

    const absolute = resolve(rootDir, normalized);
    const rel = relative(contentRoot, absolute);
    if (rel.startsWith('..') || isAbsolute(rel)) {
      throw new Error(`Path escapes content/ root: "${file.path}"`);
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(file.json) as unknown;
    } catch (error) {
      throw new Error(`Invalid JSON for "${file.path}": ${(error as Error).message}`, {
        cause: error,
      });
    }

    const schema = CONTENT_KINDS[classified.kind];
    const entries = Array.isArray(parsed) ? parsed : [parsed];
    for (const [index, entry] of entries.entries()) {
      const check = schema.safeParse(entry);
      if (!check.success) {
        const first = check.error.issues[0];
        const where = [
          Array.isArray(parsed) ? `[${index}]` : '',
          ...(first ? first.path.map(String) : []),
        ]
          .filter(Boolean)
          .join('.');
        throw new Error(
          `Schema error in "${file.path}"${where ? ` (${where})` : ''}: ${first?.message ?? 'invalid entry'}`,
        );
      }
    }

    const formatted = `${JSON.stringify(parsed, null, 2)}\n`;
    validated.push({ absolute, path: normalized, json: formatted });
  }

  for (const item of validated) {
    mkdirSync(dirname(item.absolute), { recursive: true });
    writeFileSync(item.absolute, item.json, 'utf8');
  }

  return validated.map((v) => v.path);
}

function startBridgeServer(rootDir: string, port = 5174): void {
  const server = createServer((req, res) => {
    res.setHeader('access-control-allow-origin', 'http://localhost:5173');
    res.setHeader('access-control-allow-methods', 'POST, OPTIONS');
    res.setHeader('access-control-allow-headers', 'content-type');

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }
    if (req.method !== 'POST' || req.url !== '/write') {
      res.writeHead(404, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: 'Not found' }));
      return;
    }

    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
      try {
        const body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as {
          files?: SerializedContentFile[];
        };
        if (!Array.isArray(body.files)) throw new Error('Expected { files: [...] } payload');
        const written = writeContentFilesToDisk(rootDir, body.files);
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ written }));
      } catch (error) {
        res.writeHead(400, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ error: error instanceof Error ? error.message : String(error) }));
      }
    });
  });

  server.listen(port, '127.0.0.1', () => {
    console.info(`[mystery-editor] write-back bridge listening on http://127.0.0.1:${port}/write`);
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
  startBridgeServer(repoRoot);
}
