import { expect, test } from '@playwright/test';
import type { GameServices } from '../../src/contracts';

// One 4 × 4 UASTC block in a KTX2 container, written with Three's bundled ktx-parse.
// Unlike an uncompressed texture this exercises the Basis worker and WASM path.
const block = Buffer.from(
  'q0tUWCAyMLsNChoKAAAAAAEAAAAEAAAABAAAAAAAAAAAAAAAAQAAAAEAAAAAAAAAaAAAACwAAACUAAAAIAAAAAAAAAAAAAAAAAAAAAAAAADAAAAAAAAAABAAAAAAAAAAEAAAAAAAAAAsAAAAAAAAAAIAKACmAQIAAwMAABAAAAAAAAAAAAB/AAAAAAAAAAAA/////xsAAABLVFh3cml0ZXIAS1RYLVBhcnNlIHYxLjAuMQAAAAAAAAAAAAAAAAAAF////x8AAAAAAAAAAAAAAA==',
  'base64',
);

test('keeps decoder requests out of boot and shares real production decodes', async ({ page }) => {
  const paths: string[] = [];
  page.on('request', (request) => paths.push(new URL(request.url()).pathname));
  await page.route('**/test.glb', (route) =>
    route.fulfill({ path: 'assets/models/modular/doorway-lod0.glb' }),
  );
  await page.route('**/test.ktx2', (route) => route.fulfill({ body: block }));
  await page.goto('/?debug');
  await page.waitForFunction(() =>
    Boolean((window as Window & { __BTK__?: GameServices }).__BTK__),
  );
  expect(
    paths.filter((path) => /asset-loader|basis_transcoder|meshopt|GLTFLoader/.test(path)),
  ).toEqual([]);
  const boot = paths.length;
  const result = await page.evaluate(async () => {
    const assets = (window as Window & { __BTK__?: GameServices }).__BTK__?.render.assets;
    if (!assets) throw new Error('Missing render assets');
    const [a, b, t, u] = await Promise.all([
      assets.loadModel('/test.glb'),
      assets.loadModel('/test.glb'),
      assets.loadTexture('/test.ktx2'),
      assets.loadTexture('/test.ktx2'),
    ]);
    a.release();
    t.release();
    const shared = a.asset.scene === b.asset.scene && t.asset === u.asset;
    const mesh = Boolean(b.asset.scene.getObjectByName('doorway-lod0'));
    const size = u.asset.mipmaps?.[0]?.width;
    b.release();
    u.release();
    return { shared, mesh, size };
  });
  console.info('First use', paths.slice(boot));
  expect(result).toEqual({ shared: true, mesh: true, size: 4 });
  for (const name of ['/test.glb', '/test.ktx2'])
    expect(paths.filter((path) => path === name)).toHaveLength(1);
});
