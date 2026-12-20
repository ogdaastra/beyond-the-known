import {
  SYSTEM_ORDER,
  type GameServices,
  type GameSystem,
  type NotificationKind,
} from '../contracts';
import type { PerfMonitor } from '../core';
import { createReportControls } from './performance-report';
import './hud.css';

export interface HudOptions {
  readonly root: HTMLElement;
  readonly perf: PerfMonitor;
  readonly version: string;
  readonly showDebug: boolean;
}

const NOTIFICATION_MS = 4000;
const DEBUG_REFRESH_SECONDS = 0.25;

/**
 * Minimal DOM HUD: a debug readout (toggle with F3) and an accessible notification stack.
 * M0 scaffold; Agent 6 owns the interface framework, journal and menus.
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

  const notifications = document.createElement('div');
  notifications.className = 'hud-notifications';
  notifications.setAttribute('role', 'status');
  notifications.setAttribute('aria-live', 'polite');

  hud.append(debug, notifications);

  let services: GameServices | null = null;
  let sinceRefresh = DEBUG_REFRESH_SECONDS;

  // Repeated system captions share one row until four seconds after the last arrival.
  // Keep individual discoveries and insights distinct, even when their titles match.
  const active = new Map<string, { item: HTMLElement; count: number; timer: number }>();
  const notify = (kind: NotificationKind, text: string): void => {
    const prior = kind === 'system' ? active.get(text) : undefined;
    const item = prior?.item ?? document.createElement('div');
    const count = (prior?.count ?? 0) + 1;
    if (prior) {
      window.clearTimeout(prior.timer);
      item.textContent = text + ' × ' + String(count);
    } else {
      item.className = 'hud-notification';
      item.dataset['kind'] = kind;
      item.textContent = text;
      notifications.append(item);
    }
    const timer = window.setTimeout(() => {
      if (kind === 'system') active.delete(text);
      item.remove();
    }, NOTIFICATION_MS);
    if (kind === 'system') active.set(text, { item, count, timer });
  };

  const onKey = (event: KeyboardEvent): void => {
    if (event.code === 'F3') {
      event.preventDefault();
      if (event.repeat) return;
      if (event.shiftKey && !debug.hidden) {
        copy.click();
        return;
      }
      debug.hidden = !debug.hidden;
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
      s.bus.on('ui:notification', (e) => {
        notify(e.kind, e.text);
      });
      s.bus.on('discovery:recorded', (e) => {
        notify(
          'discovery',
          `New journal entry: ${s.content.discovery(e.discovery)?.title ?? e.discovery}`,
        );
      });
      s.bus.on('insight:earned', (e) => {
        notify('insight', `Insight: ${s.content.insight(e.insight)?.title ?? e.insight}`);
      });
    },
    update(dt) {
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
      readout.textContent = [
        `Beyond the Known ${options.version}`,
        `fps ${perf.fps.toFixed(0)}  frame ${perf.frameMsAvg.toFixed(1)} ms  p95 ${perf.frameMsP95.toFixed(1)} ms`,
        `cpu ${perf.cpuMsAvg.toFixed(2)} ms  draws ${render.drawCalls}  tris ${render.triangles}`,
        `quality ${services.render.quality.preset}`,
        systems,
      ].join('\n');
    },
    dispose() {
      window.removeEventListener('keydown', onKey);
      for (const { timer } of active.values()) window.clearTimeout(timer);
      active.clear();
      hud.remove();
    },
  };
}
