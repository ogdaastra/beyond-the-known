/**
 * Composition root: the ONLY place where concrete implementations are chosen and wired.
 * Every other module depends on src/contracts interfaces. Owned by Agent 6 (integration).
 *
 * As each workstream lands its real implementation, swap the stub here in one line.
 */
import { saveSlotId, type GameEventMap, type GameServices, type GameSystem } from './contracts';
import {
  GameLoop,
  PerfMonitor,
  SimulationClock,
  TypedEventBus,
  createContentService,
  parseContent,
  type ContentFile,
  type ContentSet,
} from './core';
import { WebAudio } from './audio';
import { DiscoveryEngine } from './discovery';
import { createSaveSystem } from './ui/save-controls';
import { Persistence } from './persistence';
import { createNullInput } from './player';
import { createHeightFieldPhysicsStub } from './physics';
import {
  buildTestEnvironment,
  createDebugOrbitCameraSystem,
  createRenderSystem,
  createThreeRenderService,
} from './rendering';
import { createPauseMenu } from './ui/pause-menu';
import { Settings } from './ui/settings';
import { createHudSystem } from './ui';
import { createTestWorld } from './world';

const VERSION = `${__APP_VERSION__}+${__APP_COMMIT__}`;

interface BootStatus {
  ready: boolean;
  error: string | null;
  version: string;
  contentSet: ContentSet | null;
  frames: number;
}

declare global {
  interface Window {
    /** Read-only status for automated browser tests. */
    __BTK_STATUS__?: BootStatus;
    /** Full service access for debugging; only with ?debug or in dev builds. */
    __BTK__?: GameServices;
  }
}

const params = new URLSearchParams(window.location.search);
const status: BootStatus = {
  ready: false,
  error: null,
  version: VERSION,
  contentSet: null,
  frames: 0,
};
window.__BTK_STATUS__ = status;

function loadContent(): { files: ContentFile[]; set: ContentSet } {
  const modules = import.meta.glob<unknown>('../content/**/*.json', {
    eager: true,
    import: 'default',
  });
  const files = Object.entries(modules).map(([path, data]) => ({
    path: path.replace(/^(\.\.\/)+/, ''),
    data,
  }));
  const requested = params.get('content');
  const hasMain = files.some((f) => f.path.startsWith('content/discoveries/'));
  const set: ContentSet =
    requested === 'mock' || (!hasMain && requested !== 'main') ? 'mock' : 'main';
  return { files, set };
}

function showBootError(message: string): void {
  const element = document.getElementById('boot-error');
  if (element) {
    element.hidden = false;
    element.textContent = message;
  }
}

async function boot(): Promise<void> {
  const canvas = document.getElementById('game-canvas');
  const uiRoot = document.getElementById('ui-root');
  if (!(canvas instanceof HTMLCanvasElement) || !uiRoot)
    throw new Error('Page is missing #game-canvas or #ui-root');

  const { files, set } = loadContent();
  const { bundle, issues } = parseContent(files, set);
  for (const issue of issues) console.error(`[content] ${issue.path}: ${issue.message}`);
  status.contentSet = set;

  const bus = new TypedEventBus<GameEventMap>();
  const clock = new SimulationClock();
  const perf = new PerfMonitor();
  const settings = new Settings(
    createNullInput(),
    matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const content = createContentService(bundle);
  const render = createThreeRenderService(canvas);
  const world = createTestWorld();
  const physics = createHeightFieldPhysicsStub((x, z) => world.heightAt(x, z) ?? 0);
  const discovery = new DiscoveryEngine({ content, bus, clock });
  const persistence = new Persistence({
    bus,
    clock,
    gameVersion: VERSION,
    restoreElapsed: (seconds) => {
      clock.restoreElapsed(seconds);
    },
  });
  persistence.register(discovery.saveProvider());

  const audio = new WebAudio();
  const services: GameServices = {
    bus,
    clock,
    content,
    render,
    physics,
    world,
    input: settings.input,
    audio,
    discovery,
    persistence,
  };

  buildTestEnvironment(render);

  // The temporary orbit is a render update, so the fixed-step pause alone cannot stop it.
  const orbit = createDebugOrbitCameraSystem();
  const systems: GameSystem[] = [
    createPauseMenu(uiRoot, settings),
    {
      ...orbit,
      update(dt, alpha) {
        orbit.update?.(clock.paused || settings.values.reducedMotion ? 0 : dt, alpha);
      },
    },
    createRenderSystem(render),
    createHudSystem({ root: uiRoot, perf, version: VERSION, showDebug: params.has('debug') }),
    audio,
    createSaveSystem(uiRoot, saveSlotId('slot_1')),
    {
      id: 'boot-status',
      order: Number.MAX_SAFE_INTEGER,
      update: () => (status.frames = clock.frame),
    },
  ];
  for (const system of systems) await system.init?.(services);

  if (import.meta.env.DEV || params.has('debug')) {
    window.__BTK__ = services;
    // Quick manual test of the save path from the console: __BTK__.persistence.save(...)
    console.info('[debug] services exposed as window.__BTK__; default slot:', saveSlotId('slot_1'));
  }

  new GameLoop({ systems, clock, perf }).start();
  status.ready = true;
  bus.emit('engine:ready', { startedAt: performance.now() });
}

boot().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  status.error = message;
  console.error('[boot] failed', error);
  showBootError(
    `Beyond the Known could not start: ${message}. A desktop browser with WebGL 2 enabled is required.`,
  );
});
