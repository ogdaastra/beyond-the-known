import { z } from 'zod';
import type { PictureStore, SaveSectionProvider, Vec3 } from '../contracts';
import { pictureName } from '../core';

/** Pictures on one roll. */
export const ROLL = 24;
/** Prints that there is room for in the sleeve and on the walls of every home together. */
export const PRINTS = 72;
/** Of those, on the walls of one home. */
export const HUNG = 30;

const triple = z.tuple([z.number(), z.number(), z.number()]);
const hungSchema = z.object({
  home: z.number().int(),
  /** Its middle on the wall and the way out of that wall, both in the frame of the home. */
  at: triple,
  out: triple,
});
const photoSchema = z.object({
  id: z.number().int().min(1),
  picture: z.string().max(40),
  /** The day since the landing, the hour, and the metres of water over the camera. */
  day: z.number().int(),
  hour: z.number().min(0).max(24),
  depth: z.number().min(0),
  /** The find that is in it, for its name. */
  find: z.string().optional(),
  /** Printed. Until then it is on the film. */
  printed: z.boolean(),
  /** Without it, a print is in the sleeve. */
  hung: hungSchema.optional(),
});
export type Photo = z.infer<typeof photoSchema>;
export type Hung = z.infer<typeof hungSchema>;

const saveSchema = z.object({
  next: z.number().int().min(1),
  photos: z.array(photoSchema).max(ROLL + PRINTS),
});
export type PhotosSave = z.infer<typeof saveSchema>;

/** Two digits, as on the back of a camera. */
const two = (n: number) => String(n).padStart(2, '0');
export const clock = (hour: number): string =>
  `${two(Math.floor(hour) % 24)}:${two(Math.floor((hour * 60) % 60))}`;
/** When and where, in words for a list. */
export const taken = ({ day, hour, depth }: Pick<Photo, 'day' | 'hour' | 'depth'>): string =>
  `Day ${String(day)}, ${clock(hour)}, ${depth < 0.5 ? 'above water' : `${String(Math.round(depth))} m down`}`;

/** Every picture that was taken: on the film, in the sleeve, or on a wall. Holds no scene. */
export class Photos {
  private photos: Photo[] = [];
  private next = 1;
  /** Told whenever any of them is somewhere else, or gone. */
  private readonly watchers = new Set<() => void>();
  /** Pictures that are read already, or on their way. */
  private readonly read = new Map<string, Promise<Blob | null>>();
  /** Sounds that there was no storage for. They last until the game is closed. */
  private readonly unkept = new Map<string, Blob>();

  constructor(
    private readonly store: PictureStore,
    /** What was heard with each of them, by the same names. The older ones have none. */
    private readonly sounds: PictureStore,
  ) {}

  get all(): readonly Photo[] {
    return this.photos;
  }
  /** On the film, the oldest first. */
  get film(): readonly Photo[] {
    return this.photos.filter(({ printed }) => !printed);
  }
  get left(): number {
    return Math.max(0, ROLL - this.film.length);
  }
  get sleeve(): readonly Photo[] {
    return this.photos.filter(({ printed, hung }) => printed && !hung);
  }
  on(home: number): readonly Photo[] {
    return this.photos.filter(({ hung }) => hung?.home === home);
  }
  /** There is a place for one more print. */
  get room(): boolean {
    return this.photos.length - this.film.length < PRINTS;
  }
  get(id: number | null): Photo | null {
    return this.photos.find((one) => one.id === id) ?? null;
  }

  watch(tell: () => void): () => void {
    this.watchers.add(tell);
    return () => this.watchers.delete(tell);
  }
  private tell(): void {
    for (const watcher of [...this.watchers]) watcher();
  }
  private put(id: number, change: (photo: Photo) => Photo): boolean {
    const at = this.photos.findIndex((one) => one.id === id);
    const old = this.photos[at];
    if (!old) return false;
    this.photos[at] = change(old);
    this.tell();
    return true;
  }

  /** One more on the film. Null when it is full. */
  add(what: Omit<Photo, 'id' | 'picture' | 'printed' | 'hung'>, picture: Blob): Photo | null {
    if (!this.left) return null;
    const photo: Photo = { ...what, id: this.next++, picture: pictureName(), printed: false };
    this.photos.push(photo);
    this.read.set(photo.picture, Promise.resolve(picture));
    // Without storage they still last until the game is closed.
    this.store.write(photo.picture, picture).catch(() => undefined);
    this.tell();
    return photo;
  }
  /** What it sounded like there. That is only known some seconds after the picture. */
  async hear({ picture }: Pick<Photo, 'picture'>, sound: Promise<Blob | null>): Promise<void> {
    const heard = await sound.catch(() => null);
    if (!heard) return;
    await this.sounds.write(picture, heard).catch(() => {
      this.unkept.set(picture, heard);
    });
  }
  /** Null when there is none, or it is not on this computer. */
  async sound({ picture }: Pick<Photo, 'picture'>): Promise<Blob | null> {
    const unkept = this.unkept.get(picture);
    return unkept ?? (await this.sounds.read(picture).catch(() => undefined)) ?? null;
  }
  print(id: number): boolean {
    if (!this.room) return false;
    return this.put(id, (photo) => ({ ...photo, printed: true }));
  }
  hang(id: number, hung: Hung): boolean {
    if (!this.get(id)?.printed || this.on(hung.home).length >= HUNG) return false;
    return this.put(id, (photo) => ({ ...photo, hung }));
  }
  takeDown(id: number): boolean {
    return this.put(id, ({ hung: _, ...photo }) => photo);
  }
  /** Only the record goes. The picture itself may be in another save. See `sweepPictures`. */
  remove(id: number): void {
    const before = this.photos.length;
    this.photos = this.photos.filter((one) => one.id !== id);
    if (this.photos.length !== before) this.tell();
  }

  /** The picture itself. Null when it is not on this computer. */
  picture({ picture }: Pick<Photo, 'picture'>): Promise<Blob | null> {
    let found = this.read.get(picture);
    if (!found) {
      found = this.store.read(picture).then(
        (blob) => blob ?? null,
        () => null,
      );
      this.read.set(picture, found);
    }
    return found;
  }

  saveProvider(): SaveSectionProvider<PhotosSave> {
    const start = ({ next, photos }: PhotosSave) => {
      this.next = Math.max(next, ...photos.map(({ id }) => id + 1));
      this.photos = [...photos];
      this.read.clear();
      this.tell();
    };
    return {
      key: 'photos',
      version: 1,
      migrations: [],
      parse: (data) => saveSchema.parse(data),
      capture: () => ({ next: this.next, photos: [...this.photos] }),
      restore: start,
      reset: () => {
        start({ next: 1, photos: [] });
      },
    };
  }
}

/** Which way along a wall is to the right of somebody who looks at it, and which way is up. */
export function frameOf([x, y, z]: Vec3): { readonly right: Vec3; readonly up: Vec3 } {
  const flat = Math.hypot(x, z) || 1;
  const right: Vec3 = [z / flat, 0, -x / flat];
  const up: Vec3 = [
    y * right[2] - z * right[1],
    z * right[0] - x * right[2],
    x * right[1] - y * right[0],
  ];
  return { right, up };
}
