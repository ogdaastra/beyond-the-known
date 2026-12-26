import { expect, type Page } from './play';
import type { GameServices, Vec3 } from '../../src/contracts';

export type Host = Window & { __BTK__?: GameServices };

export async function enter(page: Page, address = '/?debug') {
  await page.goto(address);
  await page.waitForFunction(() => Boolean((window as Host).__BTK__));
  await page.locator('#game-canvas').click();
  await page.waitForFunction(() => !!document.pointerLockElement);
}

/** What an animal does is the same on every setting, and Low draws several times faster here. */
export const drawLess = (page: Page) =>
  page.evaluate(() => (window as Host).__BTK__?.render.setQuality('low'));

// Skip the walk between places, as in journey.spec. Items, recipes and saves only change
// through the controls that a player has.
export const ground = (page: Page, x: number, z: number) =>
  page.evaluate(([x, z]) => (window as Host).__BTK__?.world.heightAt(x, z) ?? NaN, [x, z] as const);

/** Face something that lies on the ground, from beside it. */
export async function site(page: Page, x: number, z: number) {
  const at: Vec3 = [x, (await ground(page, x, z)) + 0.1, z];
  await face(page, await beside(page, at, 0.45), [x, at[1] + 0.35, z]);
}

/** Middle of a place that an animal keeps to. */
export const grounds = (page: Page, creature: string, which = 0) =>
  page.evaluate(
    ([creature, which]) => {
      const { creatures } = (window as Host).__BTK__?.content.bundle ?? {};
      const at = creatures?.find(({ id }) => id === creature)?.grounds?.[which]?.at;
      if (!at) throw new Error('Nowhere for ' + creature);
      return at;
    },
    [creature, which] as const,
  );

/** Where a material lies nearest to the landing. */
export const nearest = (page: Page, deposit: string, skip = 0) =>
  page.evaluate(
    ([deposit, skip]) => {
      const game = (window as Host).__BTK__;
      const [x, , z] = game?.world.spawnPoint() ?? [0, 0, 0];
      const sites = game?.content.bundle.deposits?.find(({ id }) => id === deposit)?.sites ?? [];
      const far = ([sx, sz]: readonly [number, number, ...unknown[]]) => Math.hypot(sx - x, sz - z);
      const [at] = sites.toSorted((a, b) => far(a) - far(b)).slice(skip);
      if (!at) throw new Error('None of ' + deposit);
      return [at[0], at[1]] as const;
    },
    [deposit, skip] as const,
  );

/**
 * Move somebody, and wait until they are there. Looks at every frame from the first, all in the
 * page: a current or a slope may carry them on again before the test hears of anything.
 */
export const putDown = (page: Page, position: Vec3, near: number) =>
  page.evaluate(
    async ([position, near]) => {
      const game = (window as Host).__BTK__;
      if (!game) throw new Error('No game');
      const { position: eye } = game.render.camera;
      for (let frame = 0; ; frame++) {
        // A slow frame can last long enough for a current to have carried them off within it.
        if (frame % 30 === 0) game.bus.emit('debug:teleport-requested', { position });
        await new Promise(requestAnimationFrame);
        if (Math.hypot(eye.x - position[0], eye.z - position[2]) < near) return;
      }
    },
    [position, near] as const,
  );

export async function face(page: Page, stand: Vec3, target: Vec3) {
  await putDown(page, stand, 0.2);
  await look(page, target);
}

/** Turn to something. Somebody still on the move, or aboard something that is, settles first. */
export async function look(page: Page, target: Vec3) {
  await page.evaluate(async ([x, y, z]) => {
    const camera = (window as Host).__BTK__?.render.camera;
    if (!camera) throw new Error('No camera');
    const last = camera.position.clone();
    for (let i = 0, still = 0; i < 12 && still < 4; i++) {
      await new Promise(requestAnimationFrame);
      still = last.distanceTo(camera.position) < 0.001 ? still + 1 : 0;
      last.copy(camera.position);
    }
    const { position: p, rotation: r } = camera;
    document.dispatchEvent(
      new MouseEvent('mousemove', {
        movementX: Math.round((r.y - Math.atan2(p.x - x, p.z - z)) / 0.002),
        movementY: Math.round((r.x - Math.atan2(y - p.y, Math.hypot(x - p.x, z - p.z))) / 0.002),
      }),
    );
  }, target);
}

/** Let the game take in what has just happened. Slow machines get fewer frames in the same time. */
const frames = async (page: Page, count: number) => {
  const until = await page.evaluate(
    (count) => ((window as Host).__BTK__?.clock.frame ?? 0) + count,
    count,
  );
  await page.waitForFunction(
    (until) => ((window as Host).__BTK__?.clock.frame ?? 0) >= until,
    until,
  );
};

/** Somewhere clear beside a point, with nothing standing in the way of it. South of it if it can. */
export async function beside(page: Page, point: Vec3, lift = 0.9): Promise<Vec3> {
  // Some things are set a little way into the ground, and nobody can be put down in there.
  await putDown(page, [point[0], point[1] + 0.5, point[2]], 0.6);
  // What is being looked at is worked out once a frame. Somebody moved on before that has never
  // been seen to look away.
  await frames(page, 2);
  return page.evaluate(
    ([[x, y, z], lift]) => {
      const game = (window as Host).__BTK__;
      if (!game) throw new Error('No game');
      const { physics } = game;
      const solid = ['terrain', 'static'] as const;
      for (const away of [2.1, 1.4, 3.2])
        for (let i = 0; i < 24; i++) {
          const turn = ((i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI) / 12;
          const [px, pz] = [x + Math.sin(turn) * away, z + Math.cos(turn) * away];
          const under = physics.raycast([px, y + 1.3, pz], [0, -1, 0], 4.2, solid);
          // A diver hangs in the water where there is nothing to stand on.
          const floor = under?.point[1] ?? (y < -3 ? y - 0.6 : undefined);
          if (floor === undefined) continue;
          const eye: Vec3 = [px, floor + 1.62, pz];
          const line: Vec3 = [x - px, y + lift - eye[1], z - pz];
          if (physics.raycast(eye, line, Math.hypot(...line) - 0.9, solid)) continue;
          const hemmed = [0, 1, 2, 3].some((side) => {
            const way: Vec3 = [Math.sin((side * Math.PI) / 2), 0, Math.cos((side * Math.PI) / 2)];
            return physics.raycast([px, floor + 0.8, pz], way, 0.4, solid);
          });
          if (!hemmed) return [px, floor + 0.05, pz] as Vec3;
        }
      throw new Error('Nowhere to stand by ' + [x, y, z].join());
    },
    [point, lift] as const,
  );
}

const KEYS = { scan: 'q', listen: 'f', read: 'q', interact: 'e', proximity: null } as const;

/** Look at whatever part of a find is in plain sight from here, unless the look is on it already. */
export async function lookAtAny(page: Page, id: string) {
  await frames(page, 3);
  const part = await page.evaluate((id) => {
    const game = (window as Host).__BTK__;
    if (!game) throw new Error('No game');
    const { position: p, rotation: r } = game.render.camera;
    const eye: Vec3 = [p.x, p.y, p.z];
    const seen = (yaw: number, pitch: number) => {
      const way: Vec3 = [
        -Math.sin(yaw) * Math.cos(pitch),
        Math.sin(pitch),
        -Math.cos(yaw) * Math.cos(pitch),
      ];
      const solid = game.physics.raycast(eye, way, 9.5, ['terrain', 'static', 'creature']);
      const unseen = game.physics.raycast(eye, way, solid?.distance ?? 9.5, ['trigger']);
      const hit = unseen ?? solid;
      return hit?.userData === id ? hit.point : null;
    };
    let best: Vec3 | null = null;
    let least = Infinity;
    for (let i = -8; i <= 8; i++)
      for (let j = -8; j <= 6; j++) {
        const [yaw, pitch] = [r.y + i * 0.09, r.x + j * 0.09];
        const at = Math.abs(pitch) < 1.4 && seen(yaw, pitch);
        if (!at) continue;
        // Well inside its edges, because a swimmer does not hang quite still.
        const edges = [
          [0.06, 0],
          [-0.06, 0],
          [0, 0.06],
          [0, -0.06],
        ].filter(([a = 0, b = 0]) => !seen(yaw + a, pitch + b)).length;
        const off = Math.hypot(i, j) + 20 * edges;
        if (off < least) [best, least] = [[at[0], at[1], at[2]], off];
      }
    // Near enough counts as well, so a thin edge is only looked for when nothing else will do.
    const near = document.body.dataset['aimed'] === id;
    return least === 0 || (near && least >= 20) ? null : best;
  }, id);
  if (part) await look(page, part);
}

/** Record a find the way that a player does, from this place or else from somewhere beside it. */
export async function record(page: Page, id: string, from?: Vec3) {
  const find = await page.evaluate((id) => {
    const find = (window as Host).__BTK__?.content.bundle.discoveries.find((d) => d.id === id);
    if (!find?.location) throw new Error('Nowhere to find ' + id);
    const { dataset } = document.body;
    if (dataset['aimed'] === undefined) {
      dataset['aimed'] = '';
      (window as Host).__BTK__?.bus.on('interaction:focus-changed', ({ target }) => {
        dataset['aimed'] = target ?? '';
      });
    }
    return { at: find.location.position, trigger: find.trigger };
  }, id);
  const [x, y, z] = find.at;
  const key = KEYS[find.trigger];
  const stand = from ?? (key ? await beside(page, find.at) : find.at);
  await face(page, stand, [x, y + 0.9, z]);
  if (key) {
    await lookAtAny(page, id);
    // The words for it are hidden while the bracelet is up, as it is after every fall into the deep.
    await seen(page, `body[data-aimed="${id}"]`);
    await page.keyboard.down(key);
  }
  try {
    await page.waitForFunction(
      (id) =>
        (window as Host).__BTK__?.discovery.recordedDiscoveries().some((r) => r.discovery === id),
      id,
      { timeout: 60000 },
    );
  } finally {
    if (key) await page.keyboard.up(key);
  }
}

/** Where somebody stands to use a control: straight in front of it. */
export interface Front {
  readonly at: Vec3;
  readonly turn?: number;
}

/** Walk up to a control and use it. One with no shape of its own name needs its place. */
export async function use(page: Page, target: string, stand?: Front) {
  const at = await page.evaluate(
    ([target, place]) => {
      const game = (window as Host).__BTK__;
      const mark = game?.render.scene.getObjectByName(target)?.matrixWorld.elements;
      const at = place ?? (mark && ([mark[12], mark[13], mark[14]] as Vec3));
      if (!game || !at) throw new Error('Missing ' + target);
      const { dataset } = document.body;
      dataset['focus'] = dataset['used'] = '';
      game.bus.on('interaction:focus-changed', ({ target }) => {
        dataset['focus'] = target ?? '';
      });
      game.bus.on('interaction:performed', ({ target }) => {
        dataset['used'] = target;
      });
      return at;
    },
    [target, stand?.at] as const,
  );
  if (stand) {
    const [[x, y, z], turn = 0] = [stand.at, stand.turn];
    const front: Vec3 = [x + 1.7 * Math.sin(turn), y + 0.1, z + 1.7 * Math.cos(turn)];
    // Away from it for a moment first, or what is looked at may not be seen to change.
    await face(page, front, [x, y + 9, z]);
    await frames(page, 2);
    await look(page, [x, y + 0.9, z]);
  } else await face(page, await beside(page, at, 0), at);
  await seen(page, `body[data-focus="${target}"]`);
  await page.keyboard.press('e');
  // A key counts in the frame after it. Somebody moved away before that has not used anything.
  await seen(page, `body[data-used="${target}"]`);
}

/**
 * Wait until this is on the page. Looks every frame, where an `expect` or a locator soon looks only
 * twice a second, and that adds up in a helper that every test uses many times.
 */
const seen = (page: Page, selector: string, words = '') =>
  page.waitForFunction(
    ([selector, words]) => {
      const found = document.querySelector(selector);
      return !!found?.checkVisibility() && found.textContent.includes(words);
    },
    [selector, words] as const,
  );

/** Walk ahead until something offers this. Stops in that very frame, before it is out of reach. */
export async function walkUpTo(page: Page, words: string) {
  await page.keyboard.down('w');
  await seen(page, '.interaction-prompt', words);
  await page.keyboard.up('w');
}

export const prompt = (page: Page) => page.locator('.interaction-prompt');
export const feed = (page: Page) => page.locator('.item-feed');
export const menu = (page: Page) => page.locator(':is(.kit-menu, .fabricator-menu)[open]');
/** The one that stands in a fabricator. In a small window that has a menu like any other. */
export const wall = (page: Page) => page.locator('.fabricator-menu[open]');

/** Let the game run for a while by its own clock, which a slow machine moves more slowly. */
export const pass = async (page: Page, seconds: number) => {
  const until = await page.evaluate(
    (seconds) => ((window as Host).__BTK__?.clock.elapsed ?? 0) + seconds,
    seconds,
  );
  await page.waitForFunction(
    (until) => ((window as Host).__BTK__?.clock.elapsed ?? 0) >= until,
    until,
  );
};

/** Stand beside an authored site and hold the key until the haul arrives. */
export async function gather(
  page: Page,
  [x, z]: readonly [number, number],
  name: RegExp,
  haul: RegExp,
) {
  await site(page, x, z);
  await expect(prompt(page)).toContainText(name);
  await page.keyboard.down('e');
  await expect(feed(page)).toContainText(haul, { timeout: 60000 });
  await page.keyboard.up('e');
  await expect(prompt(page)).toBeHidden();
}

/** What lies in one of the groups of a bench or of the habitat builder. Its group comes out first. */
export async function thing(page: Page, name: string | RegExp) {
  await expect(menu(page).locator('.kit-drawer, .fab-rail')).toBeVisible();
  const own = await wall(page).isVisible();
  const signs = menu(page).locator(own ? '.fab-group' : '.kit-rail [role="tab"]');
  const things = menu(page).locator(own ? '.fab-tray:not([data-going])' : '.kit-drawer');
  const tile = things.getByRole('button', { name }).first();
  const count = await signs.count();
  for (let i = 0; i < count && !(await tile.isVisible()); i++) {
    const sign = signs.nth(i);
    if (!(await sign.isVisible())) continue;
    // Pressed once more, one that is open would shut.
    if ((await sign.getAttribute('aria-expanded')) !== 'true') await sign.click();
  }
  return tile;
}

/**
 * Take the habitat builder out, and look at what it can put up. If it is out already and has
 * stopped saying how to use it, the key puts it away first. Nothing else to use may be in the
 * middle of the view.
 */
export async function openBuilding(page: Page) {
  const ready = page.locator('.build-prompt:not([hidden])', { hasText: 'Choose what to build' });
  await expect(async () => {
    if (!(await ready.isVisible())) await page.keyboard.press('n');
    await expect(ready).toBeVisible({ timeout: 1000 });
  }).toPass();
  await expect(menu(page)).toBeHidden();
  await page.keyboard.press('e');
  await expect(menu(page)).toBeVisible();
}

export async function make(page: Page, name: string) {
  await (await thing(page, name)).click();
  if (!(await wall(page).isVisible()))
    await menu(page).getByRole('button', { name: 'Make', exact: true }).click();
  await expect(menu(page).getByRole('status')).toContainText('made', { timeout: 60000 });
}

/** Save as the pause menu does, and wait until it is written. */
export const save = (page: Page) =>
  page.evaluate(() => {
    const saved = new Promise<void>((resolve) =>
      (window as Host).__BTK__?.bus.on('save:completed', () => {
        resolve();
      }),
    );
    (window as Host).__BTK__?.bus.emit('save:requested', { reason: 'manual' });
    return saved;
  });

/**
 * Start from a kit that takes a long walk to put together, at an hour that takes a long wait.
 * Nothing below touches either again.
 */
export async function outfit(
  page: Page,
  kit: Record<string, unknown>,
  seconds?: number,
  body: Record<string, unknown> = {},
) {
  await save(page);
  const edit = { kit, seconds, body };
  await page.evaluate(async ({ kit, seconds, body }) => {
    const store = (window as Host).__BTK__?.persistence;
    const slot = 'main_slot_1' as Parameters<NonNullable<typeof store>['load']>[0];
    if (!store) throw new Error('No store');
    const envelope = JSON.parse(await store.exportSlot(slot)) as {
      sections: { expedition: { data: object }; survival: { data: object }; world?: object };
    };
    Object.assign(envelope.sections.expedition.data, kit);
    Object.assign(envelope.sections.survival.data, body);
    if (seconds !== undefined) envelope.sections.world = { version: 1, data: { seconds } };
    await store.importSave(JSON.stringify(envelope));
    await store.load(slot);
  }, edit);
}

/**
 * Every notice drawn on the HUD so far. One stays up for four seconds, which a slow machine can
 * spend on the few frames between a move and the check that follows it.
 */
export const watchNotices = (page: Page) =>
  page.evaluate(() => {
    const stack = document.querySelector('.hud-notifications');
    if (!stack) throw new Error('No notices');
    const shown = new Set<string>();
    new MutationObserver(() => {
      for (const { textContent } of stack.children) if (textContent) shown.add(textContent);
      document.body.dataset['notices'] = [...shown].join('\n');
    }).observe(stack, { childList: true, subtree: true, characterData: true });
  });
export const noticed = (page: Page, text: string, timeout = 20000) =>
  expect(page.locator('body')).toHaveAttribute('data-notices', new RegExp(text), { timeout });

/** Scan a broken piece under water, and wait for the pill to say this. */
export async function scanPiece(page: Page, site: string, piece: string, told: string) {
  const [x, y, z] = await page.evaluate(
    ([site, piece]) => {
      const { fragments } = (window as Host).__BTK__?.content.bundle ?? {};
      const found = fragments?.find(({ id }) => id === site)?.pieces.find((p) => p.piece === piece);
      if (!found) throw new Error(`No ${piece} at ${site}`);
      return found.at;
    },
    [site, piece] as const,
  );
  const id = `${site}_${piece}`;
  const pill = page.locator('.hud-notification[data-kind="found"]', { hasText: told });
  // The sea carries a swimmer along, and maybe off it before the scan is done.
  await expect(async () => {
    await face(page, [x + 0.8, y + 0.4, z + 0.8], [x, y + 0.15, z]);
    await page.waitForFunction(
      ([id, x, y, z]) =>
        (window as Host).__BTK__?.physics.raycast([x, y + 1.5, z], [0, -1, 0], 3, ['trigger'])
          ?.userData === id,
      [id, x, y, z] as const,
      { timeout: 10000 },
    );
    await lookAtAny(page, id);
    await expect(prompt(page)).toContainText('Scan · broken');
    await page.keyboard.down('q');
    try {
      await expect(pill).toBeVisible({ timeout: 8000 });
    } finally {
      await page.keyboard.up('q');
    }
  }).toPass({ timeout: 60000 });
}
