import { el } from './el';
import { button, type KitPage, type PageHost } from './kit-parts';
import { clockwork, distance, tale, type Outing, type Trip } from './outing';
import { kindIcon } from './tab-icons';

const total = (count: number, one: string, many: string) =>
  count ? `${String(count)} ${count === 1 ? one : many}` : '';

const nameOf = ({ number }: Trip) => `Trip ${String(number)}`;

/** What one trip came to. Whatever did not happen on it is left out. */
function facts(trip: Trip): string[] {
  const brought = [
    total(trip.gathered, 'thing gathered', 'things gathered'),
    total(trip.built, 'thing built', 'things built'),
    total(trip.discovered, 'entry for the findings', 'entries for the findings'),
  ].filter(Boolean);
  return [
    `${clockwork(trip.seconds)} out, ${distance(trip.metres)} covered.`,
    `${distance(trip.farthest)} from home at the furthest.`,
    trip.deepest >= 1 ? `${distance(trip.deepest)} down at the deepest.` : '',
    trip.piloted >= 1 ? `${distance(trip.piloted)} of it at the controls.` : '',
    brought.length ? `${brought.join(', ')}.` : '',
  ].filter(Boolean);
}

/** The logbook: the trips already made, and the one under way. It never says what to do next. */
export class TripsPage implements KitPage {
  /** By number. Null is the newest. */
  private picked: number | null = null;

  constructor(private readonly outing: Outing) {}

  nodes(host: PageHost): Node[] {
    const { outing } = this;
    const { trip, log } = outing;
    const trips = outing.started ? [trip, ...log] : log;
    const shown = trips.find(({ number }) => number === this.picked) ?? trips[0];
    const list = el('div', 'kit-list', el('h3', '', 'Trips'));
    for (const each of trips) {
      const row = button(
        '',
        () => {
          this.picked = each.number;
          host.redraw();
        },
        `trip-${String(each.number)}`,
      );
      row.setAttribute('aria-pressed', String(each === shown));
      const deep = each.deepest >= 1 ? ` · ${distance(each.deepest)} down` : '';
      row.append(
        kindIcon('trips'),
        el('span', '', nameOf(each)),
        el('small', '', each === trip ? 'Out now' : `${clockwork(each.seconds)}${deep}`),
      );
      list.append(row);
    }
    if (!shown)
      list.append(el('p', 'kit-hint', 'Nothing yet. A trip is written down once you are back.'));
    const panel = el('aside', 'kit-detail');
    if (shown)
      panel.append(
        el('div', 'kit-title', kindIcon('trips'), el('h3', '', nameOf(shown))),
        el('div', 'kit-effects', el('ul', '', ...facts(shown).map((fact) => el('li', '', fact)))),
        ...(shown !== trip || shown.troubles.length ? [el('p', '', tale(shown))] : []),
      );
    return [el('div', 'kit-main', list), panel];
  }
}
