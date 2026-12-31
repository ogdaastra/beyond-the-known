import { lastLoading } from './loading/last';
import { SYSTEM_ORDER, type GameServices, type GameSystem, type InputAction } from '../contracts';
import { ELSEWHERE, type PerfMonitor, type Tape } from '../core';
import { copyReport } from './performance-report';
import { askForSpeedTest } from './speed-flag';
import './speed-test.css';

interface Spot {
  readonly name: string;
  readonly going: string;
  /** On the ground, where there is no height. */
  readonly feet: readonly [x: number, y: number | null, z: number];
  readonly yaw: number;
  readonly pitch: number;
}
/** Both are close to where everybody starts, and there is a lot to draw at each. */
export const SPOTS: readonly Spot[] = [
  { name: 'On land', going: 'walking', feet: [46, null, 54], yaw: -3.93, pitch: -0.04 },
  { name: 'Under water', going: 'swimming', feet: [-46, -9.3, -100], yaw: -3.14, pitch: -0.12 },
];

/** Seconds for everything to load and grow, to stand still and to be on the way. */
const [SETTLES, STANDS, GOES] = [8, 6, 16];
/** How often to look, at most, whether all of it has grown. */
const PATIENCE = 8;
/** How far the view goes to either side on the way, in radians, and seconds for there and back. */
const [SWINGS, SWING] = [0.7, 8];
/** What the player makes of a mouse that moves by one. */
const TURNS = 0.002;
/** A frame is a stutter from here on, next to the usual one, and in milliseconds at least. */
const [LATE, LEAST] = [1.7, 24];

export interface Reading {
  readonly fps: number;
  readonly p95: number;
  readonly worst: number;
  readonly stutters: number;
  readonly cpu: number;
}

/** How long each step of loading took, from the marks that were left at the end of each. */
export function loadingSteps(
  marks: readonly { readonly name: string; readonly startTime: number }[],
): string[] {
  let before = 0;
  return marks.flatMap(({ name, startTime }) => {
    const [, step] = /^loaded: (.+)/.exec(name) ?? [];
    if (!step) return [];
    const took = (startTime - before) / 1000;
    before = startTime;
    return [`${step} ${took.toFixed(1)}`];
  });
}

/** When how many shaders had been drawn with for the first time, and how long the driver took. */
export function firstDraws(
  marks: readonly { readonly name: string; readonly startTime: number }[],
): string[] {
  return marks.flatMap(({ name, startTime }) => {
    const [, what] = /^drawn: (.+)/.exec(name) ?? [];
    return what ? [`${what} until ${(startTime / 1000).toFixed(1)}`] : [];
  });
}

export function readingOf({ frameMs, cpuMs }: Pick<Tape, 'frameMs' | 'cpuMs'>): Reading {
  const sorted = [...frameMs].sort((a, b) => a - b);
  const at = (share: number) => sorted[Math.floor((sorted.length - 1) * share)] ?? 0;
  const mean = (list: readonly number[]) =>
    list.reduce((sum, ms) => sum + ms, 0) / Math.max(1, list.length);
  const late = Math.max(LEAST, LATE * at(0.5));
  return {
    fps: frameMs.length ? 1000 / mean(frameMs) : 0,
    p95: at(0.95),
    worst: at(1),
    stutters: frameMs.filter((ms) => ms > late).length,
    cpu: mean(cpuMs),
  };
}

/**
 * A frame of the graphics card stands out from here on, next to the usual one. One that takes longer
 * than a picture usually stays misses its turn on the screen, and needs to stand out only a little.
 */
const [SLOW_CARD, SLOWER_CARD] = [1.25, 1.1];
const CARD = 'the graphics card';
type CardTimes = readonly (number | undefined)[];
const timesOf = (card: CardTimes) => card.filter((ms) => ms !== undefined).sort((a, b) => a - b);

/**
 * How many frames came late for each cause. The game only knows which were its own fault. `card` is
 * how long the graphics card took for each of them, where it is known.
 */
export function causesOf(
  { late, frameMs }: Pick<Tape, 'late' | 'frameMs'>,
  card: CardTimes,
): Record<string, number> {
  const sorted = timesOf(card);
  const usual = sorted[sorted.length >> 1] ?? Infinity;
  const stays = [...frameMs].sort((a, b) => a - b)[frameMs.length >> 1] ?? Infinity;
  const slow = Math.min(SLOW_CARD * usual, Math.max(SLOWER_CARD * usual, stays));
  const causes: Record<string, number> = {};
  for (const { frame, cause } of late) {
    // A picture is shown up to three frames after it was asked for.
    const held = [1, 2, 3].some((back) => (card[frame - back] ?? 0) > slow);
    const why = cause === ELSEWHERE && held ? CARD : cause;
    causes[why] = (causes[why] ?? 0) + 1;
  }
  return causes;
}

interface Row {
  readonly name: string;
  readonly reading: Reading;
  readonly draws: number;
  readonly triangles: number;
  readonly causes: readonly string[];
  readonly card: string | null;
  readonly systems: readonly string[];
}

const listed = (all: Iterable<readonly [string, number]>, most: number, digits: number) =>
  [...all]
    .sort(([, a], [, b]) => b - a)
    .slice(0, most)
    .map(([id, value]) => `${id} ${value.toFixed(digits)}`);

export interface SpeedTestOptions {
  readonly root: HTMLElement;
  readonly perf: PerfMonitor;
  readonly version: string;
  /** Keys and a mouse that nobody holds. */
  readonly script: {
    hold(held: readonly InputAction[]): void;
    turn(dx: number, dy: number): void;
  };
  /** Puts the explorer there, once the ground is. */
  place(feet: Spot['feet'], yaw: number, pitch: number): Promise<void>;
  look(): { readonly yaw: number; readonly pitch: number };
  /** The settings that it runs with, for another one. */
  readonly preferences: () => object;
}

/**
 * Goes to two places by itself, stands and moves there in the same way every time, and says how fast
 * the game ran. It has a new game of its own, which is never saved.
 */
export function createSpeedTest(options: SpeedTestOptions): GameSystem {
  const { root, perf, script } = options;
  const page = document.createElement('dialog');
  page.className = 'speed-test';
  page.setAttribute('aria-labelledby', 'speed-test-title');
  const heading = document.createElement('h2');
  heading.id = 'speed-test-title';
  heading.textContent = 'Speed test';
  const words = document.createElement('p');
  const table = document.createElement('table');
  table.hidden = true;
  const buttons = document.createElement('div');
  buttons.className = 'speed-test-buttons';
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  const manual = document.createElement('textarea');
  manual.readOnly = true;
  manual.hidden = true;
  manual.setAttribute('aria-label', 'Result');
  page.append(heading, words, table, buttons, status, manual);
  // It lies over everything while the test runs, so that no click and no finger reaches the game.
  const shield = document.createElement('div');
  shield.className = 'speed-test-shield';
  shield.hidden = true;
  const doing = document.createElement('span');
  const button = (text: string, run: () => void) => {
    const control = document.createElement('button');
    control.type = 'button';
    control.textContent = text;
    control.onclick = run;
    return control;
  };
  let stop: (() => void) | null = null;
  shield.append(
    doing,
    button('Stop', () => stop?.()),
  );
  const leave = () => {
    location.reload();
  };
  const again = () => {
    askForSpeedTest(options.preferences());
    location.reload();
  };

  async function run(services: GameServices, over: AbortSignal): Promise<string> {
    const { render } = services;
    /** Each frame, before the next one is worked out, for so many seconds of real time. */
    const during = (seconds: number, each?: (at: number) => void) =>
      new Promise<void>((resolve, reject) => {
        const began = performance.now();
        const frame = () => {
          if (over.aborted) {
            reject(new Error('Stopped'));
            return;
          }
          const at = (performance.now() - began) / 1000;
          if (at >= seconds) {
            script.hold([]);
            resolve();
            return;
          }
          each?.(at);
          requestAnimationFrame(frame);
        };
        requestAnimationFrame(frame);
      });
    const stopped = new Promise<never>((_, reject) => {
      over.addEventListener('abort', () => {
        reject(new Error('Stopped'));
      });
    });
    // It also ends when nobody waits for it.
    stopped.catch(() => undefined);
    const watch = async (name: string, seconds: number, each?: (at: number) => void) => {
      const tape = perf.record();
      const card = render.timeCard?.();
      let [draws, triangles, frames] = [0, 0, 0];
      await during(seconds, (at) => {
        const stats = render.stats();
        draws += stats.drawCalls;
        triangles += stats.triangles;
        frames++;
        each?.(at);
      });
      perf.stop();
      // The last of them are still on their way.
      await during(0.2);
      card?.stop();
      const reading = readingOf(tape);
      const causes = causesOf(tape, card?.ms ?? []);
      const times = timesOf(card?.ms ?? []);
      const at = (share: number) => (times[Math.floor((times.length - 1) * share)] ?? 0).toFixed(1);
      const count = Math.max(1, tape.frameMs.length);
      return {
        name,
        reading,
        draws: Math.round(draws / Math.max(1, frames)),
        triangles: triangles / Math.max(1, frames),
        causes: reading.stutters ? listed(Object.entries(causes), 6, 0) : [],
        card: times.length ? `usually ${at(0.5)}, p95 ${at(0.95)}, worst ${at(1)}` : null,
        systems: listed(
          [...tape.systems].map(([id, ms]) => [id, ms / count] as const),
          6,
          2,
        ),
      } satisfies Row;
    };

    const rows: Row[] = [];
    const parts: string[] = [];
    // As a game does it before anybody plays. Else some of its stutters would be the test's own.
    await render.warmRest?.();
    render.keepSharp?.(true);
    for (const [i, spot] of SPOTS.entries()) {
      const { name, going, feet, yaw, pitch } = spot;
      const say = (what: string) => {
        doing.textContent = `Speed test ${String(i + 1)} of ${String(SPOTS.length)} · ${name} · ${what}`;
      };
      say('getting ready');
      await options.place(feet, yaw, pitch);
      await during(SETTLES);
      // On a slow computer there can still be more to come.
      for (let i = 0, before = 0; i < PATIENCE; i++) {
        const { triangles } = render.stats();
        if (triangles < 1.02 * before) break;
        before = triangles;
        await during(2);
      }
      say('standing still');
      await options.place(feet, yaw, pitch);
      await during(1);
      rows.push(await watch(`${name}, still`, STANDS));
      say('finding what costs the most');
      const found = await Promise.race([render.measure?.(), stopped]);
      if (found) parts.push(`${name}, what costs the most\n${found}`);
      say(going);
      await options.place(feet, yaw, pitch);
      await during(1);
      rows.push(
        await watch(`${name}, ${going}`, GOES, (at) => {
          script.hold(['move_forward']);
          const now = options.look();
          const wanted = yaw + SWINGS * Math.sin((at / SWING) * 2 * Math.PI);
          const left = Math.atan2(Math.sin(wanted - now.yaw), Math.cos(wanted - now.yaw));
          script.turn(-left / TURNS, (now.pitch - pitch) / TURNS);
        }),
      );
    }
    render.keepSharp?.(false);
    show(rows);
    const cell = (text: string) => text.padStart(9);
    const { preset } = render.quality;
    const { shorter } = render.stats();
    const marks = performance.getEntriesByType('mark');
    const [steps, drawn] = [loadingSteps(marks), firstDraws(marks)];
    const last = lastLoading();
    return [
      `Beyond the Known ${options.version}, speed test, quality ${preset}`,
      `${''.padEnd(24)}${['fps', 'p95 ms', 'worst', 'stutters', 'cpu ms', 'draws', 'tris k'].map(cell).join('')}`,
      ...rows.map(({ name, reading, draws, triangles }) =>
        [
          name.padEnd(24),
          cell(reading.fps.toFixed(1)),
          cell(reading.p95.toFixed(1)),
          cell(reading.worst.toFixed(0)),
          cell(String(reading.stutters)),
          cell(reading.cpu.toFixed(1)),
          cell(String(draws)),
          cell(String(Math.round(triangles / 1000))),
        ].join(''),
      ),
      ...rows.flatMap(({ name, causes, card, systems }) => [
        `${name}: ${systems.join(', ')}`,
        ...(card ? [`  graphics card, in ms: ${card}`] : []),
        ...(causes.length ? [`  stutters by cause: ${causes.join(', ')}`] : []),
      ]),
      ...(shorter
        ? [
            `short shaders: ${String(shorter.count)} of ${String(shorter.of)}, ${shorter.seconds.toFixed(1)} s of loading`,
            ...(shorter.duringPlay
              ? [
                  `new shaders during play, slowest frame in ms before / while built / taken over / first drawn: ${shorter.duringPlay}`,
                ]
              : []),
          ]
        : []),
      ...(steps.length ? [`loading, in s: ${steps.join(', ')}`] : []),
      ...(drawn.length ? [`first draws, how many in s: ${drawn.join(', ')}`] : []),
      ...(last ? [`last time from the title, with the loading screen: ${last}`] : []),
      ...parts,
    ].join('\n');
  }

  function show(rows: readonly Row[]): void {
    const line = (cells: readonly string[], tag: 'th' | 'td') => {
      const row = document.createElement('tr');
      cells.forEach((text, i) => {
        const cell = document.createElement(i ? tag : 'th');
        cell.textContent = text;
        row.append(cell);
      });
      return row;
    };
    table.replaceChildren(
      line(['', 'Frames a second', 'Slowest 5 %', 'Stutters'], 'th'),
      ...rows.map(({ name, reading: { fps, p95, stutters } }) =>
        line([name, fps.toFixed(0), `${p95.toFixed(0)} ms`, String(stutters)], 'td'),
      ),
    );
    table.hidden = false;
  }

  function open(text: string, ...controls: HTMLButtonElement[]): void {
    words.textContent = text;
    controls[0]?.classList.add('primary');
    buttons.replaceChildren(...controls);
    shield.hidden = true;
    page.showModal();
    controls[0]?.focus();
  }

  async function begin(services: GameServices): Promise<void> {
    const { clock, bus } = services;
    page.close();
    shield.hidden = false;
    const over = new AbortController();
    const { signal } = over;
    let why = 'You stopped it.';
    stop = () => {
      over.abort();
    };
    const away = () => {
      why = 'It stopped, because the game was not in front any more.';
      over.abort();
    };
    // Whatever they press now would change the result. The browser still gets its own keys.
    for (const kind of ['keydown', 'keyup'] as const)
      window.addEventListener(
        kind,
        (event) => {
          if (event.target instanceof HTMLButtonElement && event.code !== 'Escape') return;
          event.stopImmediatePropagation();
          if (event.code === 'Escape') over.abort();
        },
        { signal, capture: true },
      );
    document.addEventListener('visibilitychange', away, { signal });
    window.addEventListener(
      'blur',
      (event) => {
        // The game would pause, and say so in a menu of its own.
        event.stopImmediatePropagation();
        away();
      },
      { signal, capture: true },
    );
    clock.setPaused(false);
    bus.emit('engine:paused', { paused: false });
    let report: string | null = null;
    try {
      report = await run(services, signal);
    } catch (error) {
      if (!signal.aborted) {
        why = 'Something went wrong, so there is no result.';
        console.error('[speed test]', error);
      }
    }
    over.abort();
    stop = null;
    perf.stop();
    script.hold([]);
    clock.setPaused(true);
    bus.emit('engine:paused', { paused: true });
    const [back, more] = [button('Back to my game', leave), button('Test again', again)];
    if (report === null) {
      open(why, more, back);
      return;
    }
    const result = report;
    const copy = button('Copy the result', () => {
      void copyReport(result, status, manual);
    });
    open(
      'Copy the result to keep it or send it on. It shows what slows the game down.',
      copy,
      more,
      back,
    );
  }

  return {
    id: 'speed-test',
    order: SYSTEM_ORDER.ui,
    init(services) {
      root.append(page, shield);
      root.dataset['speedTest'] = '';
      services.clock.setPaused(true);
      page.oncancel = (event) => {
        event.preventDefault();
      };
      page.onkeydown = (event) => {
        event.stopPropagation();
      };
      services.bus.on('engine:ready', () => {
        open(
          'It goes to two places near the start by itself, one on land and one under water. That takes about two minutes. Leave everything alone until it is done. Your save is not touched.',
          button('Start', () => void begin(services)),
          button('Back to my game', leave),
        );
      });
    },
    dispose() {
      stop?.();
      page.remove();
      shield.remove();
    },
  };
}
