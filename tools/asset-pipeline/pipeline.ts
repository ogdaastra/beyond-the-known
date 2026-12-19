import { execFileSync } from 'node:child_process';
import {
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
  mkdirSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, basename, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { model } from './model';

export function checkTexture(bytes: Buffer) {
  if (
    !bytes.subarray(0, 12).equals(Buffer.from('ab4b5458203230bb0d0a1a0a', 'hex')) ||
    bytes.length < 80 ||
    bytes.readUInt32LE(12) !== 0 ||
    bytes.readUInt32LE(44) !== 1
  )
    throw new Error('Expected ETC1S BasisLZ KTX2');
  const width = bytes.readUInt32LE(20),
    height = bytes.readUInt32LE(24);
  if (![width, height].every((n) => n > 0 && n <= 2048 && Number.isInteger(Math.log2(n))))
    throw new Error('Use power-of-two sizes up to 2048');
  if (bytes.readUInt32LE(40) !== 1 + Math.log2(Math.max(width, height)))
    throw new Error('Incomplete mip chain');
  return { width, height };
}

export function texture(source: string) {
  const temp = mkdtempSync(join(tmpdir(), 'btk-'));
  try {
    const out = join(temp, 'atlas.ktx2');
    execFileSync(process.env['BASISU'] ?? 'basisu', [
      '-ktx2',
      '-mipmap',
      '-no_multithreading',
      '-file',
      resolve(source),
      '-output_file',
      out,
    ]);
    const bytes = readFileSync(out);
    checkTexture(bytes);
    return bytes;
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

export function budget(root: string, pending: ReadonlyMap<string, Buffer>) {
  const sizes = new Map<string, number>();
  for (const entry of readdirSync(root, { recursive: true, withFileTypes: true })) {
    const file = join(entry.parentPath, entry.name);
    if (entry.isFile()) sizes.set(file, statSync(file).size);
  }
  for (const [file, data] of pending) sizes.set(file, data.length);
  let total = 0;
  for (const [file, size] of sizes) {
    if (size > 8 * 1024 * 1024) throw new Error('Over 8 MiB: ' + file);
    total += size;
  }
  if (total > 150 * 1024 * 1024) throw new Error('Assets exceed 150 MiB');
  return total;
}

export async function build(root: string, sources: string[]) {
  const pending = new Map<string, Buffer>();
  for (const source of sources) {
    if (source.endsWith('.png')) {
      const name = basename(source, '.png');
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name))
        throw new Error('Expected kebab-case atlas name');
      const bytes = texture(source);
      const file = join(root, 'textures', name + '.ktx2');
      if (pending.has(file)) throw new Error('Duplicate ' + file);
      pending.set(file, bytes);
      console.info(file, checkTexture(bytes), bytes.length, 'bytes');
    } else {
      const data: unknown = JSON.parse(readFileSync(source, 'utf8'));
      if (!Array.isArray(data) || !data.length) throw new Error('Expected an array of models');
      for (const input of data) {
        const { name, glb, ...stats } = await model(input);
        const file = join(root, 'models', 'modular', name + '.glb');
        if (pending.has(file)) throw new Error('Duplicate ' + file);
        pending.set(file, glb);
        console.info(file, stats, glb.length, 'bytes, one draw');
      }
    }
  }
  const total = budget(root, pending);
  console.info('Assets after generation:', total, 'of', 150 * 1024 * 1024, 'bytes');
  for (const [file, bytes] of pending) {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, bytes);
  }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await build('assets', process.argv.slice(2));
}
