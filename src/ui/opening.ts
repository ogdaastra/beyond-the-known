import { audioCueId, type GameServices } from '../contracts';
import fallback from './arrival.json';
import './opening.css';

// The optional story collection comes from A3. Retire the mirror once their slice lands.
interface Beat {
  heading?: string | undefined;
  text: string;
  caption?: string | undefined;
  durationSeconds: number;
}
interface Slice {
  opening: { beats: readonly Beat[] };
}
export function showOpening(
  root: HTMLElement,
  { clock, bus, content, audio }: GameServices,
  captions: boolean,
): void {
  const bundle: typeof content.bundle & { story?: readonly Slice[] } = content.bundle;
  const lines = bundle.story?.[0]?.opening.beats ?? fallback;
  const cues = ['range_hum', undefined, 'shelf_water'];
  const paused = clock.paused;
  const film = document.createElement('dialog');
  film.className = 'opening';
  film.setAttribute('aria-label', 'Opening');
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
  skip.textContent = 'Skip opening';
  back.textContent = 'Previous';
  panel.append(words, next, back, auto, skip);
  film.append(panel);
  const music = audio.play(audioCueId('score_opening'));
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
    film.close();
    film.remove();
    if (!paused) {
      clock.setPaused(false);
      bus.emit('engine:paused', { paused: false });
    }
  };
  const draw = () => {
    const text = lines[step];
    if (!text) {
      finish();
      return;
    }
    page.textContent = `Arrival   /   0${step + 1}   —   0${lines.length}`;
    heading.textContent = text.heading ?? '';
    line.textContent = text.text;
    next.textContent = step === lines.length - 1 ? 'Explore' : 'Next';
    back.hidden = step === 0;
    film.dataset['step'] = String(step);
    next.focus();
    sound?.stop(0.2);
    const cue = cues[step];
    sound = cue ? audio.play(audioCueId(cue)) : null;
    note.textContent = captions
      ? [step === 0 && music ? 'Music · piano over a low swell.' : '', text.caption]
          .filter(Boolean)
          .map((caption) => '♪ ' + String(caption))
          .join('  ')
      : '';
    schedule();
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
  film.showModal();
  draw();
}
