import { SYSTEM_ORDER, type GameServices, type GameSystem } from '../contracts';
import type { PerfMonitor } from '../core';
import { createNotices } from './notices';
import { createReportControls } from './performance-report';
import './hud.css';
import './quiet.css';
import './motion.css';

export interface HudOptions {
  readonly root: HTMLElement;
  readonly perf: PerfMonitor;
  readonly version: string;
  readonly showDebug: boolean;
}

const DEBUG_REFRESH_SECONDS = 0.25;

/**
 * Minimal DOM HUD: a debug readout (toggle with F3) and the notices along the top.
 */
export function createHudSystem(options: HudOptions): GameSystem {
  const hud = document.createElement('div');
  hud.className = 'hud';

  const debug = document.createElement('div');
  debug.className = 'hud-debug';
  debug.hidden = !options.showDebug;
  const readout = document.createElement('div');
  const { copy, status, manual } = createReportControls(readout);
  debug.append(readout, copy, status, manual);

  const notices = createNotices(options.root);
  hud.append(debug, notices.stack);

  let services: GameServices | null = null;
  let sinceRefresh = DEBUG_REFRESH_SECONDS;
  /** What the last look at the whole view found, and where it is. */
  let measured = 'F8: stand still for 15 s to find what is slow';

  const measure = async () => {
    const report = services?.render.measure?.();
    if (!report) return;
    measured = 'Measuring. Stand still…';
    measured = await report;
  };

  const onKey = (event: KeyboardEvent): void => {
    if (event.code === 'F8' && !debug.hidden && !event.repeat) {
      event.preventDefault();
      void measure();
    }
    if (event.code === 'F3') {
      event.preventDefault();
      if (event.repeat) return;
      if (event.shiftKey && !debug.hidden) {
        copy.click();
        return;
      }
      debug.hidden = !debug.hidden;
      if (!debug.hidden) options.perf.watch();
      manual.hidden = true;
      status.textContent = '';
      sinceRefresh = DEBUG_REFRESH_SECONDS;
    }
  };

  return {
    id: 'hud',
    order: SYSTEM_ORDER.ui,
    init(s) {
      services = s;
      options.root.append(hud);
      window.addEventListener('keydown', onKey);
      notices.listen(s);
    },
    update(dt) {
      notices.update();
      if (debug.hidden || !services) return;
      sinceRefresh += dt;
      if (sinceRefresh < DEBUG_REFRESH_SECONDS) return;
      sinceRefresh = 0;
      const perf = options.perf.snapshot();
      const render = services.render.stats();
      const systems = Object.entries(perf.systemsMs)
        .sort(([, a], [, b]) => b - a)
        .slice(0, 6)
        .map(([id, ms]) => `  ${id.padEnd(20)} ${ms.toFixed(2)} ms`)
        .join('\n');
      const causes = Object.entries(perf.late.causes)
        .slice(0, 5)
        .map(([id, times]) => `${id} ${times}`)
        .join(', ');
      readout.textContent = [
        `Beyond the Known ${options.version}`,
        `fps ${perf.fps.toFixed(0)}  frame ${perf.frameMsAvg.toFixed(1)} ms  p95 ${perf.frameMsP95.toFixed(1)} ms`,
        `cpu ${perf.cpuMsAvg.toFixed(2)} ms  draws ${render.drawCalls}  tris ${render.triangles}`,
        `quality ${services.render.quality.preset}  picture ${(100 * render.sharpness).toFixed(0)} %`,
        systems,
        `late frames in ${perf.late.seconds.toFixed(0)} s: ${causes || 'none'}`,
        ...(causes ? [`  the longest took ${perf.late.worst.toFixed(0)} ms`] : []),
        measured,
      ].join('\n');
    },
    dispose() {
      window.removeEventListener('keydown', onKey);
      notices.dispose();
      hud.remove();
    },
  };
}
