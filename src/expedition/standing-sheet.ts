/** Where the sheet of light is this frame: its size in metres, and the way from there to the view. */
export interface Sheet {
  readonly width: number;
  readonly height: number;
  readonly clip: readonly number[];
}

/** No room here for a sheet that stands in the world. It lies across the window. */
const SMALL = '(max-width: 860px), (max-height: 560px)';
/** Pixels on the wrist's sheet for each metre, in heights of the window: about as many as are seen. */
const WRIST = 3.25;
/** Pixels that a corner may be out before the sheet is put right. A resting arm is never quite still. */
const SLACK = 0.25;

/** A dialog that is drawn on a sheet of light somewhere in the world, in place of on the window. */
export class StandingSheet {
  private readonly window = matchMedia(SMALL);
  /** Frames since anybody last said where the sheet is. */
  private adrift = 0;
  /** Where the corners of the sheet were when it was last put in its place. */
  private stood: readonly number[] = [];

  constructor(private readonly dialog: HTMLDialogElement) {}

  get small(): boolean {
    return this.window.matches;
  }

  /** It was opened, and stays out of sight until its place is known. */
  wait(): void {
    this.adrift = 0;
    this.dialog.toggleAttribute('data-waiting', !this.small);
  }

  /** Once a frame. From outside a vehicle there is no arm to hold it, and nobody says where it is. */
  settle(): void {
    if (++this.adrift > 3) this.lay();
  }

  /** Its edges in the view when it lies across that, in shares of it from -1 to 1. */
  across(): readonly [number, number, number, number] | null {
    if (!this.small) return null;
    this.adrift = 0;
    this.lay();
    const { left, right, bottom } = this.dialog.getBoundingClientRect();
    // It reaches down over the wrist.
    const foot = Math.max(-0.55, 1 - (bottom / innerHeight) * 2);
    return [(left / innerWidth) * 2 - 1, (right / innerWidth) * 2 - 1, foot, foot];
  }

  /** `density` is the pixels on it for each metre, in heights of the window. */
  place({ width, height, clip }: Sheet, density = WRIST): void {
    this.adrift = 0;
    const scale = innerHeight * density;
    const [halfWide, halfHigh] = [innerWidth / 2, innerHeight / 2];
    const corners = [0, width].flatMap((x) =>
      [0, height].flatMap((y) => {
        const [right = 0, up = 0, , w = 1] = clip
          .slice(12)
          .map((v, i) => v + x * (clip[i] ?? 0) + y * (clip[i + 4] ?? 0));
        return [halfWide * (1 + right / w), halfHigh * (1 - up / w)];
      }),
    );
    const { stood } = this;
    if (stood.length && corners.every((v, i) => Math.abs(v - (stood[i] ?? 0)) < SLACK)) return;
    this.stood = corners;
    const css: string[] = [];
    for (let column = 0; column < 4; column++) {
      const by = column < 3 ? 1 / scale : 1;
      const [x = 0, y = 0, z = 0, w = 0] = clip.slice(column * 4, column * 4 + 4);
      css.push(
        ...[halfWide * (x + w), halfHigh * (w - y), -400 * z, w].map((v) => (v * by).toFixed(8)),
      );
    }
    const { style } = this.dialog;
    style.transform = `matrix3d(${css.join()})`;
    const [wide, high] = [width, height].map((v) => `${String(Math.round(v * scale))}px`);
    if (wide && high && style.getPropertyValue('--wide') !== wide)
      style.setProperty('--wide', wide);
    if (high && style.getPropertyValue('--high') !== high) style.setProperty('--high', high);
    this.dialog.removeAttribute('data-waiting');
    this.dialog.setAttribute('data-stood', '');
  }

  /** Out of the world: across a small window, or in the middle of one with nothing to hold it. */
  lay(): void {
    const { dialog } = this;
    dialog.removeAttribute('data-waiting');
    if (!dialog.hasAttribute('data-stood')) return;
    dialog.removeAttribute('data-stood');
    this.stood = [];
    dialog.style.removeProperty('--wide');
    dialog.style.removeProperty('--high');
    dialog.style.removeProperty('transform');
  }
}
