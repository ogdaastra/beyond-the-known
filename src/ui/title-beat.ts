import { audioCueId, type AudioHandle, type GameServices } from '../contracts';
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
/** Seconds the recording gets to arrive, once there may be sound. A beat before that is not heard. */
const ARRIVING = 2;
const beat = audioCueId('basin_beat_on');

/**
 * Sets the picture behind the title going: the beat under the sea goes through it every twelve
 * seconds, and is heard. The film is asked for only once the game has loaded, and until it is here
 * the picture stands still, as it goes on doing for somebody who asked for less motion.
 */
export function beating(
  dialog: HTMLDialogElement,
  picture: HTMLImageElement,
  { audio, bus }: Pick<GameServices, 'audio' | 'bus'>,
): () => void {
  let view: HTMLVideoElement | null = null;
  let sound: AudioHandle | null = null;
  let frame = 0;
  let before = 0;
  let asked = 0;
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
    // A browser gives no sound before the first click or key. Then the recording is sent for: asked
    // for only on the beat, it would come after it.
    if (!asked && audio.unlocked) {
      asked = now;
      audio.play(beat)?.stop();
    }
    const heard = asked > 0 && now - asked > ARRIVING * 1000;
    const at = view && shown ? view.currentTime : (now / 1000) % ROUND;
    const due = STRUCK - EARLY;
    if (heard && before < due && at >= due && at < due + LATE) sound = audio.play(beat);
    before = at;
  };
  const off = bus.on('engine:ready', () => {
    frame = requestAnimationFrame(look);
  });
  const hush = () => {
    off();
    cancelAnimationFrame(frame);
    sound?.stop(0.6);
  };
  // The film goes on while the title fades.
  dialog.addEventListener('close', hush, { once: true });
  return () => {
    hush();
    view?.removeAttribute('src');
    view?.load();
  };
}
