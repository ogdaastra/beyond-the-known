/**
 * The game on the loading screen, which runs in a frame of its own. The page round it is too busy
 * to draw anything while a save loads. The frame may not touch that page, and so browsers can give
 * it a process of its own, where it goes on smoothly. It is built on its own into one script
 * (`?framed` in vite.config.ts), and gets everything else through messages.
 */
import { Burble } from './burble';
import type { FromFrame, Smoothness, ToFrame } from './messages';
import { Scene } from './scene';
import { Sound } from './sound';
import { Pilot, Swim } from './swim';
import styles from './frame.css?inline';

/**
 * Seconds of a step. The longest gap that is made up for keeps a stall from ending a leap, but the
 * graphics card often needs most of a tenth for one shader, and that must not slow the leaps down.
 */
const [STEP, LONGEST] = [1 / 120, 0.1];
/** From so many seconds on, a gap counts as standing still. */
const STANDS = 0.1;
/** The most dots that are drawn, whatever the screen has. */
const DOTS = 2_600_000;
/** Seconds without a press after which they are only waiting. */
const WAITING = 4;

const tell = (message: FromFrame) => {
  parent.postMessage(message, '*');
};

document.head.append(Object.assign(document.createElement('style'), { textContent: styles }));
const canvas = document.createElement('canvas');
const words = document.createElement('div');
words.className = 'words';
words.innerHTML = `
  <p class="hint" hidden></p>
  <button class="enter" type="button" hidden><span></span> <small></small></button>
  <div class="bar"><p></p><span><i></i></span></div>`;
document.body.append(canvas, words);
const find = (name: string) => {
  const found = words.querySelector<HTMLElement>(name);
  if (!found) throw new Error(`Missing ${name}`);
  return found;
};
const [bar, fill, enter, hint] = [find('.bar'), find('.bar i'), find('.enter'), find('.hint')];
const key = find('.enter small');
const g = canvas.getContext('2d', { alpha: false });

let volume = 1;
let calm = false;
let device: 'keys' | 'pad' | 'touch' = 'keys';
/** How far it has loaded, and how far it is shown to be. */
let [share, shown] = [0, 0];
let ready = false;
let fresh = false;
let gone = false;
/** They have played, and how long ago. */
let played = false;
let idle = 0;
/** What they have already found out, so that nobody is told twice. */
let [leaps, spins] = [0, 0];
const held = new Set<string>();
const smooth: { -readonly [Key in keyof Smoothness]: number } = {
  ...{ seconds: 0, pictures: 0, stops: 0, stood: 0, longest: 0 },
};
const sound = new Sound(() => volume);

function press(by: string, down: boolean): void {
  if (!down) {
    held.delete(by);
    return;
  }
  // Whoever has only watched wants in with whatever they press.
  if (ready && !played) {
    go();
    return;
  }
  sound.wake();
  played = true;
  idle = 0;
  held.add(by);
}

function go(): void {
  if (!ready || gone) return;
  gone = true;
  sound.hush();
  tell({ kind: 'enter' });
}

/** Everything that is not for something else dives, so that nobody has to look for the right key. */
const DIVES = new Set(['Space', 'ArrowDown', 'ArrowUp', 'KeyW', 'KeyS', 'KeyE', 'KeyF', 'KeyC']);
addEventListener('keydown', (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  use('keys');
  if (event.code === 'Enter' || event.code === 'NumpadEnter' || event.code === 'Escape') {
    if (!event.repeat) go();
  } else if (DIVES.has(event.code)) {
    if (!event.repeat) press(event.code, true);
  } else return;
  event.preventDefault();
});
addEventListener('keyup', (event) => {
  press(event.code, false);
});
addEventListener('pointerdown', (event) => {
  use(event.pointerType === 'mouse' ? 'keys' : 'touch');
  if (event.target instanceof Node && enter.contains(event.target)) return;
  canvas.setPointerCapture(event.pointerId);
  press(`pointer${String(event.pointerId)}`, true);
});
for (const name of ['pointerup', 'pointercancel'] as const)
  addEventListener(name, (event) => {
    press(`pointer${String(event.pointerId)}`, false);
  });
addEventListener('blur', () => {
  held.clear();
});
addEventListener('contextmenu', (event) => {
  event.preventDefault();
});
enter.addEventListener('click', go);

let pressed: readonly boolean[] = [];
/** The four round buttons, the shoulders and the triggers dive. Menu and X go into the game. */
function pads(): void {
  const all = navigator.getGamepads();
  const now = Array.from({ length: 17 }, (_, i) => all.some((pad) => pad?.buttons[i]?.pressed));
  if (now.some((down, i) => down && !pressed[i])) use('pad');
  // Only once it is let go, or the game would take the same press for one of its own.
  if (now.some((down, i) => !down && pressed[i] && (i === 9 || i === 2 || !played))) go();
  for (const i of [0, 1, 3, 4, 5, 6, 7])
    if (!!now[i] !== !!pressed[i] && (played || !ready)) press(`pad${String(i)}`, !!now[i]);
  pressed = now;
}

function use(next: typeof device): void {
  if (next === device) return;
  device = next;
  say();
}

const HOLD = {
  keys: 'Hold Space or the mouse button to dive. Let go to leap.',
  pad: 'Hold A to dive. Let go to leap.',
  touch: 'Hold to dive. Let go to leap.',
} as const;
function say(): void {
  const text =
    ready && !played
      ? ''
      : leaps < 2
        ? HOLD[device]
        : spins || calm
          ? ''
          : 'Hold in the air to somersault. Land nose first.';
  if (hint.textContent !== text) {
    // Taken out for a moment, so that the new one comes in as the first one did.
    hint.hidden = true;
    hint.textContent = text;
    hint.getBoundingClientRect();
  }
  hint.hidden = !text;
  key.textContent = { keys: 'Enter', pad: 'X', touch: 'Tap here' }[device];
  enter.hidden = !ready;
  bar.hidden = ready;
}

function note(gap: number): void {
  smooth.seconds += gap;
  smooth.pictures++;
  smooth.longest = Math.max(smooth.longest, gap);
  if (gap < STANDS) return;
  smooth.stops++;
  smooth.stood += gap;
}

async function open(best: number): Promise<void> {
  if (!g) return;
  // The frame has only just come into view, and may not know its own size yet.
  const metre = Scene.metre(screen.width, screen.height) * Math.min(2, devicePixelRatio);
  const burble = await Burble.load(metre);
  const swim = new Swim(best);
  const pilot = new Pilot();
  const scene = new Scene(g, burble, swim, calm);
  let before = performance.now();
  let first = true;
  let owed = 0;
  let still = true;
  const draw = (now: number) => {
    requestAnimationFrame(draw);
    if (gone || !innerWidth || !innerHeight) return;
    const dt = Math.min(LONGEST, Math.max(0, (now - before) / 1000));
    if (!ready && !first) note((now - before) / 1000);
    before = now;
    pads();
    idle = held.size ? 0 : idle + dt;
    // A new game begins with words that wait. A save goes on at once, maybe in deep water, so that
    // waits here until somebody is there. The mouse can only be caught after a press, too.
    if (ready && fresh && (!played || idle > WAITING)) go();
    const size = Math.min(2, devicePixelRatio, Math.sqrt(DOTS / (innerWidth * innerHeight)));
    const [width, height] = [Math.round(innerWidth * size), Math.round(innerHeight * size)];
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    // Between two reports it creeps on, so that it never looks stuck.
    if (shown < share) shown += (share - shown) * Math.min(1, 2.2 * dt);
    else if (shown < Math.min(0.97, share + 0.12)) shown += 0.006 * dt;
    fill.style.transform = `scaleX(${shown.toFixed(4)})`;
    still = calm && !played;
    owed = still ? 0 : owed + dt;
    const hold = played ? held.size > 0 : undefined;
    let down = false;
    for (; owed > 0; owed -= STEP) {
      down = hold ?? pilot.holds(swim);
      // What it does by itself is no record of theirs.
      if (!played) swim.best = best;
      swim.step(STEP, down, (one) => {
        scene.tell(one, played);
        if (!played) return;
        sound.tell(one, swim.row);
        if (one.kind !== 'in') return;
        if (one.leap.record) tell({ kind: 'best', best: one.leap.height });
        if (one.leap.height > 3) leaps++;
        if (one.leap.turns || one.leap.landing === 'flop') spins++;
        say();
      });
    }
    scene.move(still ? 0 : dt, shown, down);
    scene.draw(width, height, first ? 1 : dt);
    if (first) tell({ kind: 'drawn' });
    first = false;
  };
  say();
  requestAnimationFrame(draw);
}

addEventListener('message', ({ data, source }: MessageEvent<ToFrame>) => {
  if (source !== parent) return;
  switch (data.kind) {
    case 'open':
      ({ volume, calm, device, fresh } = data);
      find('.bar p').textContent = fresh ? 'Loading a new game' : 'Loading your save';
      find('.enter span').textContent = fresh ? 'Your game is ready' : 'Your save is ready';
      void open(data.best);
      break;
    case 'font':
      new FontFace('Saira', data.file, { weight: '100 900' }).load().then(
        (font) => document.fonts.add(font),
        () => undefined,
      );
      break;
    case 'sound':
      sound.add(data.name, data.file);
      break;
    case 'share':
      share = Math.max(share, data.share);
      break;
    case 'ready':
      share = 1;
      ready = true;
      tell({ kind: 'ran', smooth });
      say();
      break;
  }
});
tell({ kind: 'here' });
