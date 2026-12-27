import { audioCueId, type GameServices, type OpeningBeat, type PuzzleId } from '../contracts';
import { mayMove, shut } from '../core';
import './opening.css';

/** How long the last page takes to give way to the world. src/ui/motion.css says the same. */
const LEAVING_MS = 600;
const SETTLES = 'cubic-bezier(0.215, 0.61, 0.355, 1)';

/** How long the page is dark between two pictures, and how long the next one takes to come up. */
const CUT_MS = 170;
const RISES_MS = 900;
/** How long the eyes take to fall shut on the last of them. */
const SHUTS_MS = 480;

/** What there is to see behind the words. */
export interface Scene {
  show(page: number): void;
  leave(): void;
}
interface Staging {
  readonly scene?: Scene;
  /** Their eyes fall shut, and open once the game goes on. */
  readonly sleep: () => void;
}

interface Reel {
  readonly lines: readonly OpeningBeat[];
  /** What it is, for whoever cannot see it. */
  readonly title: string;
  /** What the last button says, and the one that leaves early. */
  readonly end: string;
  readonly skip: string;
  /** One sound for each page. */
  readonly cues: readonly (string | undefined)[];
  readonly staging?: Staging;
  readonly score?: { readonly cue: string; readonly caption: string };
}

export function showOpening(
  root: HTMLElement,
  services: GameServices,
  captions: boolean,
  staging: Staging,
): void {
  show(root, services, captions, {
    staging,
    lines: services.content.bundle.story?.[0]?.opening.beats ?? [],
    title: 'Arrival',
    end: 'Explore',
    skip: 'Skip opening',
    cues: ['range_hum', 'shelf_water', 'basin_beat_on'],
    score: { cue: 'score_opening', caption: 'Music · piano over a low swell.' },
  });
}
/** What follows from one of the two last things that can be done. The game goes on after it. */
export function showEnding(
  root: HTMLElement,
  services: GameServices,
  captions: boolean,
  puzzle: PuzzleId,
): void {
  const ending = services.content.bundle.story?.[0]?.endings?.find(
    (each) => each.puzzle === puzzle,
  );
  if (!ending) return;
  show(root, services, captions, {
    lines: ending.beats,
    title: ending.title,
    end: 'Go on',
    skip: 'Skip',
    cues: [],
    score: { cue: 'score_opening', caption: 'Music · piano over a low swell.' },
  });
}

function show(
  root: HTMLElement,
  { clock, bus, audio, input }: GameServices,
  captions: boolean,
  { lines, title, end, skip: leave, cues, score, staging }: Reel,
): void {
  if (!lines.length) return;
  const paused = clock.paused;
  const film = document.createElement('dialog');
  film.className = 'opening';
  const scene = staging?.scene;
  if (staging) film.dataset[scene ? 'scene' : 'bare'] = '';
  film.setAttribute('aria-label', title === 'Arrival' ? 'Opening' : title);
  const panel = document.createElement('section');
  const heading = document.createElement('h2');
  const line = document.createElement('p');
  const note = document.createElement('div');
  const words = document.createElement('div');
  words.setAttribute('aria-live', 'polite');
  words.setAttribute('aria-atomic', 'true');
  words.append(heading, line, note);
  const next = document.createElement('button');
  const auto = document.createElement('button');
  auto.textContent = 'Auto';
  auto.setAttribute('aria-pressed', 'false');
  const back = document.createElement('button');
  const skip = document.createElement('button');
  skip.textContent = leave;
  back.textContent = 'Previous';
  panel.append(words, next, back, auto, skip);
  film.append(panel);
  const music = score && audio.play(audioCueId(score.cue));
  let step = 0;
  let timer = 0;
  let cut = 0;
  let left = false;
  let sound: ReturnType<GameServices['audio']['play']> = null;
  const schedule = () => {
    window.clearTimeout(timer);
    const beat = lines[step];
    if (beat && auto.getAttribute('aria-pressed') === 'true')
      timer = window.setTimeout(() => {
        next.click();
      }, beat.durationSeconds * 1000);
  };
  auto.onclick = () => {
    auto.setAttribute('aria-pressed', String(auto.getAttribute('aria-pressed') !== 'true'));
    schedule();
  };
  /** Behind the dark a page's picture takes the place of the one before it. */
  const picture = () => {
    if (!scene) return;
    window.clearTimeout(cut);
    const page = step;
    if (!mayMove(film)) {
      scene.show(page);
      return;
    }
    const dark = 'rgb(var(--night))';
    const first = !film.dataset['step'];
    if (first) scene.show(page);
    else
      cut = window.setTimeout(() => {
        scene.show(page);
      }, CUT_MS);
    const whole = CUT_MS + RISES_MS;
    film.animate(
      [
        { backgroundColor: first ? dark : 'transparent' },
        { backgroundColor: dark, offset: CUT_MS / whole },
        { backgroundColor: dark, offset: (CUT_MS + 60) / whole, easing: 'ease-out' },
        { backgroundColor: 'transparent' },
      ],
      { duration: whole },
    );
  };
  const finish = (early = true) => {
    if (left) return;
    left = true;
    window.clearTimeout(timer);
    window.clearTimeout(cut);
    sound?.stop(0.2);
    music?.stop(0.6);
    shut(
      film,
      () => {
        film.remove();
      },
      LEAVING_MS,
    );
    if (paused) {
      scene?.leave();
      return;
    }
    input.requestPointerLock();
    staging?.sleep();
    const begin = () => {
      scene?.leave();
      clock.setPaused(false);
      bus.emit('engine:paused', { paused: false });
    };
    // Whoever read to the end sees the eyes fall shut. Whoever skips it is there at once.
    if (scene && !early && mayMove(root)) window.setTimeout(begin, SHUTS_MS);
    else begin();
  };
  const draw = () => {
    const text = lines[step];
    if (!text) {
      finish(false);
      return;
    }
    heading.textContent = text.heading ?? '';
    line.textContent = text.text;
    next.textContent = step === lines.length - 1 ? end : 'Next';
    back.hidden = step === 0;
    picture();
    film.dataset['step'] = String(step);
    next.focus();
    sound?.stop(0.2);
    const cue = cues[step];
    sound = cue ? audio.play(audioCueId(cue)) : null;
    note.textContent = captions
      ? [step === 0 && music ? score.caption : '', text.caption]
          .filter(Boolean)
          .map((caption) => '♪ ' + String(caption))
          .join('  ')
      : '';
    schedule();
    if (mayMove(film))
      for (const [i, part] of [heading, line, note].entries())
        part.animate(
          { opacity: [0, 1], transform: ['translateY(0.5em)', 'none'] },
          { duration: 520, delay: 70 * i, easing: SETTLES, fill: 'backwards' },
        );
  };
  back.onclick = () => {
    step--;
    draw();
  };
  next.onclick = () => {
    step++;
    draw();
  };
  film.onkeydown = (e) => {
    if (e.repeat && e.key === 'Enter') e.preventDefault();
    e.stopPropagation();
  };
  skip.onclick = () => {
    finish();
  };
  film.oncancel = (e) => {
    e.preventDefault();
    finish();
  };
  if (!paused) {
    clock.setPaused(true);
    bus.emit('engine:paused', { paused: true });
  }
  root.append(film);
  // The modal must exist before the pointer is released, or the pause menu takes over.
  film.showModal();
  if (document.pointerLockElement) document.exitPointerLock();
  draw();
}
