import { audioCueId, type GameServices, type OpeningBeat, type PuzzleId } from '../contracts';
import { mayMove, shut } from '../core';
import './opening.css';

/** How long the last page takes to give way to the world. src/ui/motion.css says the same. */
const LEAVING_MS = 600;
const SETTLES = 'cubic-bezier(0.215, 0.61, 0.355, 1)';

interface Reel {
  readonly lines: readonly OpeningBeat[];
  /** What it is, said over each page. */
  readonly title: string;
  /** What the last button says, and the one that leaves early. */
  readonly end: string;
  readonly skip: string;
  /** One sound for each page. */
  readonly cues: readonly (string | undefined)[];
  readonly score?: { readonly cue: string; readonly caption: string };
}

export function showOpening(root: HTMLElement, services: GameServices, captions: boolean): void {
  show(root, services, captions, {
    lines: services.content.bundle.story?.[0]?.opening.beats ?? [],
    title: 'Arrival',
    end: 'Explore',
    skip: 'Skip opening',
    cues: ['range_hum', undefined, 'shelf_water'],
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
  { lines, title, end, skip: leave, cues, score }: Reel,
): void {
  if (!lines.length) return;
  const paused = clock.paused;
  const film = document.createElement('dialog');
  film.className = 'opening';
  film.setAttribute('aria-label', title === 'Arrival' ? 'Opening' : title);
  const panel = document.createElement('section');
  const page = document.createElement('small');
  const heading = document.createElement('h2');
  const line = document.createElement('p');
  const note = document.createElement('div');
  const words = document.createElement('div');
  words.setAttribute('aria-live', 'polite');
  words.setAttribute('aria-atomic', 'true');
  words.append(page, heading, line, note);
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
  const finish = () => {
    window.clearTimeout(timer);
    sound?.stop(0.2);
    music?.stop(0.6);
    shut(
      film,
      () => {
        film.remove();
      },
      LEAVING_MS,
    );
    if (!paused) {
      clock.setPaused(false);
      bus.emit('engine:paused', { paused: false });
      input.requestPointerLock();
    }
  };
  const draw = () => {
    const text = lines[step];
    if (!text) {
      finish();
      return;
    }
    page.textContent = `${title}   /   0${step + 1}   —   0${lines.length}`;
    heading.textContent = text.heading ?? '';
    line.textContent = text.text;
    next.textContent = step === lines.length - 1 ? end : 'Next';
    back.hidden = step === 0;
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
  skip.onclick = finish;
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
