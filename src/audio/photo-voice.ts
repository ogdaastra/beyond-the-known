import type { NearPhoto, Vec3 } from '../contracts';
import type { Aim, Field } from './field';
import type { SoundLayer } from './layer';

/** How loud a photo is from right before it. */
const SOFT = 0.5;
/** Seconds that somebody stands before one until it is heard, so that nobody sets off a whole wall. */
const DWELLS = 0.35;
/** Seconds for it to come, to go at its end, and to go when they walk away. */
const [COMES, ENDS, LEAVES] = [1.4, 2.2, 0.9];
/** Seconds that a look aside may take, and away from one that was heard to its end until it is again. */
const [ASIDE, AGAIN] = [0.6, 4];
/** How wide it is from an arm away, and from as far as it can be heard: from all round, or a small thing. */
const [WIDE, SMALL] = [0.85, 0.3];
/** Sounds that are kept ready. */
const READY = 4;

/** The photo that they are at. */
interface Visit {
  readonly name: string;
  /** Since when, and when they last were, by the audio clock. */
  readonly since: number;
  last: number;
  asked: boolean;
  heard: boolean;
}

/** The photos on a wall at home, each with what was heard when it was taken. */
export class PhotoVoice implements SoundLayer {
  private context: AudioContext | null = null;
  private field: Field | null = null;
  private caption: (text: string) => void = () => undefined;
  private aim: Aim | null = null;
  private visit: Visit | null = null;
  private playing: { readonly level: GainNode; readonly fade: GainNode; near: number } | null =
    null;
  private readonly ready = new Map<string, AudioBuffer>();
  private readonly told = new Set<string>();

  connect(
    context: AudioContext,
    _output: AudioNode,
    signal: AbortSignal,
    caption: (text: string) => void,
    _library: unknown,
    field: Field,
  ): void {
    Object.assign(this, { context, caption, field });
    signal.addEventListener(
      'abort',
      () => {
        this.leave();
        this.context = this.field = null;
      },
      { once: true },
    );
  }

  /** Which photo they stand before, if any. Call it with every frame. */
  near(photo: NearPhoto | null): void {
    const { context } = this;
    if (!context) return;
    const now = context.currentTime;
    const { visit } = this;
    if (visit && visit.name !== photo?.name) {
      if (photo || now - visit.last > ASIDE) this.leave();
      if (photo || now - visit.last > (visit.heard ? AGAIN : ASIDE)) this.visit = null;
    }
    if (!photo) return;
    const { name } = photo;
    const here = (this.visit ??= { name, since: now, last: now, asked: false, heard: false });
    here.last = now;
    if (!here.asked && now - here.since >= DWELLS) {
      here.asked = true;
      void this.begin(photo, here).catch(() => undefined);
    }
    this.place(photo.from, photo.near);
  }

  private place(from: Vec3, near: number): void {
    const { playing, context, aim } = this;
    if (!playing || !context || !aim) return;
    aim.point(from, SMALL + (WIDE - SMALL) * near);
    if (Math.abs(near - playing.near) < 0.01) return;
    playing.near = near;
    playing.level.gain.setTargetAtTime(SOFT * near, context.currentTime, 0.12);
  }

  private async begin(photo: NearPhoto, visit: Visit): Promise<void> {
    const { context: ctx, field } = this;
    if (!ctx || !field) return;
    const { name } = photo;
    let buffer = this.ready.get(name);
    if (!buffer) {
      const file = await photo.sound();
      // Those from before the camera could hear have none.
      if (!file) return;
      // It is played at its own pace, so it needs no more samples than the speakers do.
      buffer = await ctx.decodeAudioData(await file.arrayBuffer());
    }
    this.ready.delete(name);
    this.ready.set(name, buffer);
    for (const old of this.ready.keys()) if (this.ready.size > READY) this.ready.delete(old);
    if (this.visit !== visit || this.context !== ctx) return;

    this.aim ??= field.aim();
    const [level, fade] = [ctx.createGain(), ctx.createGain()];
    level.gain.value = SOFT * photo.near;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(level).connect(fade).connect(this.aim.input);
    const now = ctx.currentTime;
    const end = now + buffer.duration;
    fade.gain.setValueAtTime(0, now);
    fade.gain.linearRampToValueAtTime(1, now + COMES);
    fade.gain.setValueAtTime(1, end - ENDS);
    fade.gain.linearRampToValueAtTime(0, end);
    source.start(now);
    const playing = { level, fade, near: photo.near };
    this.playing = playing;
    source.onended = () => {
      fade.disconnect();
      if (this.playing !== playing) return;
      this.playing = null;
      visit.heard = true;
    };
    if (this.told.has(name)) return;
    this.told.add(name);
    this.caption('The photo sounds like it did when you took it.');
  }

  private leave(): void {
    const { context, playing } = this;
    this.playing = null;
    if (!context || !playing) return;
    const now = context.currentTime;
    const { gain } = playing.level;
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(0, now, LEAVES / 3);
    window.setTimeout(() => {
      playing.fade.disconnect();
    }, 2500 * LEAVES);
  }
}
