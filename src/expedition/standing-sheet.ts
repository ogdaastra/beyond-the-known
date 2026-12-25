/** Where the sheet of light is this frame: its size in metres, and the way from there to the view. */
export interface Sheet {
  readonly width: number;
  readonly height: number;
  readonly clip: readonly number[];
  /**
   * How far what hangs behind the sheet is still behind when that swings: radians clockwise about
   * its foot, and shares of its height to the right, down, and away. A sheet on a wall never does.
   */
  readonly trail?: {
    readonly turn: number;
    readonly x: number;
    readonly y: number;
    readonly away: number;
  };
  /** How far up it the light is that draws it, from 0 to 1, or null when that is not to be seen. */
  readonly sweep?: number | null;
  /** Something has just shaken it. */
  readonly shaken?: boolean;
}

/** No room here for a sheet that stands in the world. It lies across the window. */
const SMALL = '(max-width: 860px), (max-height: 560px)';
/** Pixels on the wrist's sheet for each metre, in heights of the window: about as many as are seen. */
const WRIST = 3.25;
/** Pixels that a corner may be out before the sheet is put right. A resting arm is never quite still. */
const SLACK = 0.25;
/** How much of the way each echo is behind, the nearest first, and how much they shift with the pointer. */
const LATE = [0.75, 1.7];
const ASIDE = 0.018;

/** A dialog that is drawn on a sheet of light somewhere in the world, in place of on the window. */
export class StandingSheet {
  private readonly window = matchMedia(SMALL);
  /** Frames since anybody last said where the sheet is. */
  private adrift = 0;
  /** Where the corners of the sheet were when it was last put in its place. */
  private stood: readonly number[] = [];

  private echoes: readonly HTMLElement[] | null = null;
  private band: HTMLElement | null = null;
  /** Where the pointer is from the middle of the window, from -1 to 1, and where the echoes think so. */
  private readonly pointer = [0, 0];
  private readonly eyed = [0, 0];

  constructor(
    private readonly dialog: HTMLDialogElement,
    /** The one who wears it has come down hard. */
    private readonly shake: () => void = () => undefined,
  ) {
    dialog.addEventListener('pointermove', ({ clientX, clientY }) => {
      this.pointer[0] = (clientX / innerWidth) * 2 - 1;
      this.pointer[1] = (clientY / innerHeight) * 2 - 1;
    });
  }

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
  place(sheet: Sheet, density = WRIST): void {
    const { width, height, clip } = sheet;
    this.adrift = 0;
    const scale = innerHeight * density;
    if (sheet.trail) this.follow(sheet, height * scale);
    if (sheet.shaken) this.shake();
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

  /** What hangs behind the sheet comes after it, and the light that draws it goes down it. */
  private follow({ trail, sweep = null }: Sheet, high: number): void {
    const { dialog, pointer, eyed } = this;
    this.echoes ??= [...dialog.querySelectorAll<HTMLElement>('.holo-echo')];
    this.band ??= dialog.querySelector<HTMLElement>('.holo-band');
    for (const i of [0, 1]) eyed[i] = (eyed[i] ?? 0) + 0.12 * ((pointer[i] ?? 0) - (eyed[i] ?? 0));
    const [across = 0, down = 0] = eyed;
    const { turn = 0, x = 0, y = 0, away = 0 } = trail ?? {};
    for (const [i, echo] of this.echoes.entries()) {
      const late = LATE[i] ?? 1;
      const at = [x * late - across * ASIDE * (i + 1), y * late - down * ASIDE * (i + 1)];
      const [right, low] = at.map((v) => `${(v * high).toFixed(1)}px`);
      const back = `calc(${String(-1.5 * (i + 1))}em - ${(away * late * 0.6 * high).toFixed(1)}px)`;
      echo.style.transform = `translate3d(${String(right)}, ${String(low)}, ${back}) rotate(${(turn * late).toFixed(4)}rad)`;
    }
    this.band?.style.setProperty(
      '--at',
      sweep === null ? '-20%' : `${((1 - sweep) * 100).toFixed(1)}%`,
    );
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
