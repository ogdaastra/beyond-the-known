import { mayMove } from '../core';
import film from '../../assets/film/title-beat.webm?url';

/** Seconds from one beat to the next. The film is as long, so it goes round with the beat in it. */
const ROUND = 12;
/** When the ground is struck in the film. */
const STRUCK = 2;
/** The sound swells up to its loudest, so it begins a little before what is seen. */
const EARLY = 0.35;
/** Later than this it is no longer the sound of that beat, such as after a while in another tab. */
const LATE = 0.3;
/** Milliseconds from the picture to the film, which is the largest file of the title. */
const SOON = 400;

/** What the beat is heard from. */
export interface Drum {
  /** The recording is there, and the browser lets it be heard. */
  readonly ready: boolean;
  /** Strikes it once. What comes back stops it. */
  strike(): (() => void) | null;
}

/**
 * Sets the picture behind the title going: the beat under the sea goes through it every twelve
 * seconds, and is heard. The film is asked for once the title stands, and until it is here
 * the picture stands still, as it goes on doing for somebody who asked for less motion.
 */
export function beating(
  dialog: HTMLDialogElement,
  picture: HTMLImageElement,
  drum: Drum,
): () => void {
  let view: HTMLVideoElement | null = null;
  let sound: (() => void) | null = null;
  let frame = 0;
  let before = 0;
  let missing = false;
  const fetch = () => {
    view = document.createElement('video');
    view.className = 'title-film';
    view.muted = true;
    view.loop = true;
    view.playsInline = true;
    view.disablePictureInPicture = true;
    view.tabIndex = -1;
    view.setAttribute('aria-hidden', 'true');
    view.onerror = () => {
      view?.remove();
      view = null;
      missing = true;
    };
    view.src = film;
    picture.after(view);
  };
  const look = (now: number) => {
    frame = requestAnimationFrame(look);
    const moves = mayMove(dialog);
    if (moves && !view && !missing) fetch();
    if (view && moves === view.paused) {
      // A browser that refuses is asked again in the next frame, and the picture is there meanwhile.
      if (moves) void view.play().catch(() => undefined);
      else view.pause();
    }
    const shown = !!view && !view.paused && view.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA;
    view?.toggleAttribute('data-shown', shown);
    const at = view && shown ? view.currentTime : (now / 1000) % ROUND;
    const due = STRUCK - EARLY;
    if (drum.ready && before < due && at >= due && at < due + LATE) sound = drum.strike();
    before = at;
  };
  const soon = window.setTimeout(() => {
    frame = requestAnimationFrame(look);
  }, SOON);
  const hush = () => {
    window.clearTimeout(soon);
    cancelAnimationFrame(frame);
    sound?.();
  };
  // The film goes on while the title fades.
  dialog.addEventListener('close', hush, { once: true });
  return () => {
    hush();
    view?.removeAttribute('src');
    view?.load();
  };
}
