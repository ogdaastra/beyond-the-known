import type { QualitySettings } from '../contracts';

/** Shares of the full width and height to draw at, from the sharpest to the fastest. */
const STEPS = [1, 0.88, 0.77, 0.67, 0.58, 0.5] as const;
/** Frames looked at before deciding anything. */
const WINDOW = 40;
/** Longer than this was a pause or a load, and says nothing about the drawing. */
const INTERRUPTION = 0.2;
/**
 * The least that each preset draws. Grass and small plants are only a few pixels wide twenty metres
 * off, so a coarse picture does not just look soft: they are gone from it, and the land looks bare.
 * Whoever asks for the best picture gets all of it, however many frames that leaves.
 */
const LEAST: Readonly<Record<QualitySettings['preset'], number>> = {
  low: 0.5,
  medium: 0.77,
  high: 1,
};

const lastStep = (preset: QualitySettings['preset']) =>
  STEPS.findLastIndex((scale) => scale >= LEAST[preset]);

/**
 * Chooses how finely to draw so that the game keeps its pace. It only sees how long frames take.
 * A display shows no frame faster than it can, so the way back up is to try, and to wait longer
 * after each try that fails.
 *
 * It goes for the pace of the preset and no further. A faster display is no reason to leave
 * anything out of the picture.
 */
export function createResolutionGovernor(quality: Pick<QualitySettings, 'preset' | 'targetFps'>) {
  let goal = 1 / quality.targetFps;
  let last = lastStep(quality.preset);
  let step = 0;
  let sum = 0;
  let frames = 0;
  /** Windows that went well since the last change, and how many are wanted before trying more. */
  let good = 0;
  let patience = 6;
  let climbed = false;
  /** What a window took before the last step down, and steps down that did not help. */
  let before = 0;
  let useless = 0;
  let hold = 0;
  function reset() {
    sum = frames = 0;
  }
  return {
    get scale(): number {
      return STEPS[step] ?? 1;
    },
    setQuality({ preset, targetFps }: typeof quality) {
      goal = 1 / targetFps;
      last = lastStep(preset);
      step = good = useless = hold = before = 0;
      patience = 6;
      climbed = false;
      reset();
    },
    /** Tell it how long the last frame took, in seconds. Returns whether the scale changed. */
    feed(seconds: number): boolean {
      if (!last || !(seconds > 0) || seconds > INTERRUPTION) {
        reset();
        return false;
      }
      sum += seconds;
      if (++frames < WINDOW) return false;
      const mean = sum / frames;
      reset();
      if (hold > 0) hold--;
      if (mean > goal * 1.12) {
        good = 0;
        if (climbed) {
          // That was too much. Go back, and leave it alone for longer.
          climbed = false;
          before = 0;
          patience = Math.min(96, patience * 2);
          step = Math.min(last, step + 1);
          return true;
        }
        if (before && mean > before * 0.95) useless++;
        else useless = 0;
        if (useless >= 2) {
          // Fewer pixels make no difference, so something else is slow. Give them back.
          step = Math.max(0, step - 2);
          useless = before = 0;
          hold = 30;
          return true;
        }
        if (hold > 0 || step === last) return false;
        before = mean;
        // Far behind, one step at a time takes too long to catch up.
        step = Math.min(last, step + (mean > goal * 1.8 ? 2 : 1));
        return true;
      }
      before = useless = 0;
      if (climbed && good > 1) climbed = false;
      if (++good < patience || step === 0) return false;
      good = 0;
      climbed = true;
      step--;
      return true;
    },
  };
}
