import { CanvasTexture, SRGBColorSpace, type Texture } from 'three';
import type { ItemDefinition, RecipeDefinition } from '../contracts';
import { clock, taken, type Photo, type Photos } from './photos';
import { CARD, FRAME } from './printed/photo';

/** Before the number of a photo, where a bodger takes it for something to make. */
const KEY = 'photo-';
/** What one print takes. Paper is made of whatever grows. */
const PAPER = { item: 'itm_horn_fibre', count: 1 } as const;
const SECONDS = 4.6;
/** Points across a card. */
const WIDE = 720;

/** A picture on its card, for as long as somebody has it. */
export interface Loan {
  readonly texture: Promise<Texture | null>;
  readonly give: () => void;
}

/** Turns what is on the film into cards, and has the pictures of them all for whoever shows one. */
export class Darkroom {
  private readonly lent = new Map<string, { users: number; card: Promise<Texture | null> }>();
  private readonly links = new Map<string, Promise<string | null>>();

  constructor(
    readonly photos: Photos,
    /** What a find is called. */
    private readonly named: (find: string) => string | null,
    /** It is in their hands. */
    private readonly made: (photo: Photo) => void = () => undefined,
  ) {}

  private of(item: string): Photo | null {
    return item.startsWith(KEY) ? this.photos.get(Number(item.slice(KEY.length))) : null;
  }
  title(photo: Photo): string {
    const { find, day, hour } = photo;
    return (find ? this.named(find) : null) ?? `Day ${String(day)}, ${clock(hour)}`;
  }

  /** A picture that waits to be printed, as if it were a thing to make. */
  item(id: string): ItemDefinition | null {
    const photo = this.of(id);
    if (!photo) return null;
    return {
      schemaVersion: 1,
      id,
      name: this.title(photo),
      category: 'equipment',
      description: `${taken(photo)}. It goes on any wall at home.`,
      stack: 1,
      icon: 'nodule',
      tint: '#efe3c2',
    };
  }
  recipe(id: string): RecipeDefinition | null {
    if (!this.of(id)) return null;
    return {
      schemaVersion: 1,
      id,
      result: { item: id, count: 1 },
      ingredients: [PAPER],
      group: 'equipment',
      seconds: SECONDS,
      power: 1,
      unlock: 'start',
    };
  }
  /** Those that wait, the newest first. */
  get waiting(): readonly string[] {
    return this.photos.film.map(({ id }) => KEY + String(id)).reverse();
  }
  get room(): boolean {
    return this.photos.room;
  }
  /** Off the film, and onto a card. */
  print(id: string): boolean {
    const photo = this.of(id);
    if (!photo || photo.printed || !this.photos.print(photo.id)) return false;
    this.made(photo);
    return true;
  }

  private link(photo: Photo): Promise<string | null> {
    let link = this.links.get(photo.picture);
    if (!link) {
      link = this.photos.picture(photo).then((blob) => blob && URL.createObjectURL(blob));
      this.links.set(photo.picture, link);
    }
    return link;
  }
  /** The picture alone, for a menu. */
  picture(photo: Photo): HTMLImageElement {
    const image = document.createElement('img');
    image.className = 'item-icon photo-icon';
    image.alt = '';
    image.draggable = false;
    void this.link(photo).then((link) => {
      if (link) image.src = link;
    });
    return image;
  }
  pictureOf(item: string): HTMLImageElement | null {
    const photo = this.of(item);
    return photo && this.picture(photo);
  }

  /** The card with the picture on it. It is drawn once for all who ask while anybody has it. */
  borrow(photo: Photo): Loan {
    const { picture } = photo;
    const one = this.lent.get(picture) ?? { users: 0, card: this.card(photo) };
    one.users++;
    this.lent.set(picture, one);
    let mine = true;
    return {
      texture: one.card,
      give: () => {
        if (!mine) return;
        mine = false;
        if (--one.users > 0) return;
        this.lent.delete(picture);
        void one.card.then((texture) => texture?.dispose());
      },
    };
  }
  loan(item: string): Loan | null {
    const photo = this.of(item);
    return photo && this.borrow(photo);
  }

  private async card(photo: Photo): Promise<Texture | null> {
    const blob = await this.photos.picture(photo);
    const image = blob && (await createImageBitmap(blob).catch(() => null));
    const canvas = document.createElement('canvas');
    const high = Math.round((WIDE * CARD.high) / CARD.wide);
    [canvas.width, canvas.height] = [WIDE, high];
    const pen = canvas.getContext('2d');
    if (!pen) return null;
    pen.fillStyle = '#f2ede0';
    pen.fillRect(0, 0, WIDE, high);
    const [left, foot, right, top] = FRAME;
    const [x, y, w, h] = [
      left * WIDE,
      (1 - top) * high,
      (right - left) * WIDE,
      (top - foot) * high,
    ];
    if (image) pen.drawImage(image, x, y, w, h);
    else {
      pen.fillStyle = '#3a423c';
      pen.fillRect(x, y, w, h);
    }
    image?.close();
    // A lens gives its corners a little less.
    const fall = pen.createRadialGradient(
      ...([x + w / 2, y + h / 2, h * 0.42] as const),
      ...([x + w / 2, y + h / 2, h * 0.9] as const),
    );
    fall.addColorStop(0, 'rgb(20 14 8 / 0)');
    fall.addColorStop(1, 'rgb(20 14 8 / 0.34)');
    pen.fillStyle = fall;
    pen.fillRect(x, y, w, h);
    const name = photo.find && this.named(photo.find);
    if (name) {
      pen.fillStyle = '#4b4a43';
      pen.font = '500 34px Saira, sans-serif';
      pen.textBaseline = 'middle';
      pen.fillText(name, x + 4, y + h + (high - y - h) * 0.48, w - 8);
    }
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 8;
    return texture;
  }

  dispose(): void {
    for (const link of this.links.values())
      void link.then((url) => {
        if (url) URL.revokeObjectURL(url);
      });
    this.links.clear();
    for (const { card } of this.lent.values()) void card.then((texture) => texture?.dispose());
    this.lent.clear();
  }
}
