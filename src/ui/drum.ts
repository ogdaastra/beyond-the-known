import swell from '../../assets/audio/recorded/world/ground-swell-1.ogg?url';
import type { Drum } from './title-beat';

/** As loud and as slow as the game plays `basin_beat`, which this is. */
const [LOUD, SPEED] = [0.31, 0.3];
/** Seconds it takes to fall silent when the title goes. */
const FADES = 0.6;

/**
 * The one sound of the title. All that the game needs for its own sound is a hundred times as large,
 * so this does without it. A browser gives no sound before the first click or key, and the recording
 * is only sent for then.
 */
export function createDrum(volume: () => number): Drum & { dispose(): void } {
  const events = new AbortController();
  let context: AudioContext | null = null;
  let recording: AudioBuffer | null = null;
  const wake = async () => {
    if (context || typeof AudioContext === 'undefined') return;
    const ctx = (context = new AudioContext());
    // A denied gesture can be retried. The title works without sound.
    const answer = await fetch(swell, { signal: events.signal });
    recording = await ctx.decodeAudioData(await answer.arrayBuffer());
  };
  const again = () => {
    wake().catch(() => undefined);
    if (context?.state === 'suspended') void context.resume().catch(() => undefined);
  };
  for (const name of ['pointerdown', 'pointerup', 'keydown'] as const)
    window.addEventListener(name, again, { signal: events.signal, capture: true });
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) void context?.suspend().catch(() => undefined);
      else void context?.resume().catch(() => undefined);
    },
    { signal: events.signal },
  );
  return {
    get ready() {
      return !!recording && context?.state === 'running';
    },
    strike() {
      if (!context || !recording) return null;
      const ctx = context;
      const source = ctx.createBufferSource();
      source.buffer = recording;
      source.playbackRate.value = SPEED;
      const level = ctx.createGain();
      level.gain.value = LOUD * volume();
      source.connect(level).connect(ctx.destination);
      source.start();
      return () => {
        level.gain.setTargetAtTime(0, ctx.currentTime, FADES / 4);
        source.stop(ctx.currentTime + FADES);
      };
    },
    dispose() {
      events.abort();
      const ctx = context;
      if (ctx)
        window.setTimeout(() => {
          void ctx.close().catch(() => undefined);
        }, FADES * 1000);
    },
  };
}
