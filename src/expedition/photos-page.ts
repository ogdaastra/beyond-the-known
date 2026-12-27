import type { Darkroom } from './darkroom';
import { el } from './el';
import { button, type KitPage, type PageHost } from './kit-parts';
import { taken, type Photo } from './photos';
import './photos-page.css';

/** What the sleeve is good for, besides looking at. main.ts says how. */
export interface Sleeve {
  /** Take a print in both hands. */
  readonly carry: (id: number) => void;
  /** Why they cannot hold one now. */
  readonly refusal: () => string | null;
  /** What a home is called. */
  readonly home: (id: number) => string | null;
}

/** Every photo there is: on the film, in the sleeve and on the walls. */
export class PhotosPage implements KitPage {
  private picked: number | null = null;
  private throwing = false;

  constructor(
    private readonly darkroom: Darkroom,
    private readonly sleeve: Sleeve,
  ) {}

  get any(): boolean {
    return this.darkroom.photos.all.length > 0;
  }

  nodes(host: PageHost): Node[] {
    const { photos } = this.darkroom;
    const newest = (some: readonly Photo[]) => [...some].reverse();
    const parts = [
      ['In the sleeve', newest(photos.sleeve)],
      ['On the film', newest(photos.film)],
      ['On the walls', newest(photos.all.filter(({ hung }) => hung))],
    ] as const;
    const all = parts.flatMap(([, some]) => some);
    const panel = el('aside', 'kit-detail');
    if (!all.length)
      return [el('div', 'kit-main', el('p', 'kit-hint', 'There are no photos.')), panel];
    if (!all.some(({ id }) => id === this.picked)) this.picked = all[0]?.id ?? null;
    const main = el('div', 'kit-main kit-stock');
    for (const [heading, some] of parts) {
      if (!some.length) continue;
      main.append(
        el('div', 'kit-bar', el('h3', '', heading, el('span', '', String(some.length)))),
        el('div', 'photo-grid', ...some.map((photo) => this.cell(host, photo))),
      );
    }
    const chosen = photos.get(this.picked);
    if (chosen) panel.append(...this.about(host, chosen));
    return [main, panel];
  }

  private cell(host: PageHost, photo: Photo): HTMLButtonElement {
    const { darkroom } = this;
    const { id } = photo;
    const cell = button(
      '',
      () => {
        this.picked = id;
        this.throwing = false;
        host.redraw();
      },
      `photo-${String(id)}`,
    );
    cell.className = 'kit-cell photo-cell';
    cell.setAttribute('aria-pressed', String(this.picked === id));
    cell.setAttribute('aria-label', `${darkroom.title(photo)}, ${taken(photo)}`);
    cell.append(darkroom.picture(photo));
    return cell;
  }

  private about(host: PageHost, photo: Photo): Node[] {
    const { darkroom, sleeve, throwing } = this;
    const { id, printed, hung } = photo;
    const title = darkroom.title(photo);
    const where = hung
      ? `On a wall${named(sleeve.home(hung.home))}. Look at it there to take it down.`
      : printed
        ? 'Hold it, look at a wall at home and hang it there.'
        : 'Any bodger prints it.';
    const actions: HTMLButtonElement[] = [];
    const refusal = printed && !hung ? sleeve.refusal() : null;
    if (printed && !hung && !refusal)
      actions.push(
        button(
          'Hold',
          () => {
            host.leave(() => {
              sleeve.carry(id);
            });
          },
          'photo-hold',
        ),
      );
    if (!hung)
      actions.push(
        button(
          throwing ? 'Throw it away for good?' : 'Throw away',
          () => {
            this.throwing = !throwing;
            if (throwing) darkroom.photos.remove(id);
            host.redraw();
          },
          'discard',
        ),
      );
    const picture = darkroom.picture(photo);
    picture.alt = title;
    return [
      el(
        'div',
        'kit-title photo-title',
        picture,
        el('h3', '', title),
        el('small', '', taken(photo).replace(`${title}, `, '')),
      ),
      el('p', 'kit-hint', refusal ?? where),
      ...(actions.length ? [el('div', 'kit-actions', ...actions)] : []),
    ];
  }
}

const named = (home: string | null): string => (home ? ` of ${home}` : '');
