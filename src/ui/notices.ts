import type { GameEventMap, GameServices, InputAction, Unsubscribe, Whence } from '../contracts';
import { FADE_MS, keyName, linger, MENU, takeOut } from '../core';
import { icon, type MenuIcon } from './menu-icons';
import './notices.css';
import './waterline.css';

type Added = GameEventMap['findings:added'];

const CAPTION_MS = 4000;
const FOUND_MS = 6500;
/** Longer, for what somebody stopped to read. */
const NOTE_MS = 9000;
/** Until then it is still coming in, and is not yet anything that has to be moved out of the way. */
const COMING_MS = 400;
/** More than this at once is a wall of them. The others wait for their turn. */
const AT_ONCE = 3;

const senses: Readonly<Record<Added['how'], readonly [MenuIcon, string]>> = {
  scanned: ['scan', 'Scanned'],
  heard: ['hear', 'Heard'],
  read: ['read', 'Read'],
  seen: ['see', 'Seen'],
  understood: ['insight', 'Understood'],
};
/** The sign on it and the small words over the title. */
export function heading({ entry, how }: Pick<Added, 'entry' | 'how'>): readonly [MenuIcon, string] {
  if (entry === 'realisation') return ['insight', 'Understood'];
  if (entry === 'depth') return ['depth', 'New depth reached'];
  return senses[how];
}

/** An arrow that the eye finds first, and the word for whoever has it read to them. */
const whence: Readonly<Record<Whence, readonly [arrow: string, word: string]>> = {
  ahead: ['↑', 'Ahead'],
  behind: ['↓', 'Behind you'],
  left: ['←', 'Left'],
  right: ['→', 'Right'],
};

interface Found {
  readonly sign: MenuIcon;
  readonly over: string;
  readonly title: string;
  /** The scientific name under it. */
  readonly species?: string | undefined;
  /** The name of a place to dive in, which stands in large letters and not in a pill. */
  readonly deep?: boolean;
  /** Where to go on with it, and the key that opens that, if one does. */
  readonly way: string;
  readonly key?: InputAction;
  /**
   * The page of the jotter that has the details, and what to choose on it. While the pill stands,
   * the jotter's key goes there, and so does the button on a controller that opens the pack.
   */
  readonly page?: 'findings' | 'materials';
  readonly entry?: string | undefined;
}

/**
 * Pills of blue glass that drop in at the top of the view: what was scanned or found out, and where
 * it can be read. Captions of the game come the same way, for whoever has them on.
 */
export function createNotices(root: HTMLElement) {
  const stack = document.createElement('div');
  stack.className = 'hud-notifications';
  stack.setAttribute('role', 'status');
  stack.setAttribute('aria-live', 'polite');
  const off: Unsubscribe[] = [];
  const timers = new Set<number>();
  const waiting: Found[] = [];
  let input: GameServices['input'] | null = null;
  let shown = 0;

  const after = (ms: number, run: () => void) => {
    const timer = window.setTimeout(() => {
      timers.delete(timer);
      run();
    }, ms);
    timers.add(timer);
    return timer;
  };
  const leave = (item: HTMLElement, gone?: () => void) => {
    item.dataset['leaving'] = '';
    after(FADE_MS, () => {
      takeOut(item);
      gone?.();
    });
  };
  const pill = (kind: string) => {
    const item = document.createElement('div');
    item.className = 'hud-notification';
    item.dataset['kind'] = kind;
    after(COMING_MS, () => (item.dataset['stands'] = ''));
    return item;
  };
  const words = (tag: 'small' | 'strong' | 'em' | 'span' | 'kbd', text: string) => {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  };

  // The same words again share one pill, which starts its time again.
  const active = new Map<string, { item: HTMLElement; count: number; timer: number }>();
  const caption = ({ kind, text, from, loud }: GameEventMap['ui:notification']) => {
    const prior = active.get(text);
    const item = prior?.item ?? pill(kind);
    const count = (prior?.count ?? 0) + 1;
    if (prior) {
      window.clearTimeout(prior.timer);
      timers.delete(prior.timer);
    } else stack.append(item);
    item.textContent = count > 1 ? `${text} × ${String(count)}` : text;
    item.toggleAttribute('data-loud', !!loud);
    if (from) {
      const [arrow, word] = whence[from];
      const way = document.createElement('span');
      way.className = 'notice-from';
      const sign = words('span', arrow);
      sign.setAttribute('aria-hidden', 'true');
      way.append(sign, ' ' + word);
      item.append(' ', way);
    }
    const shows = (kind === 'note' ? NOTE_MS : CAPTION_MS) * linger(root);
    const timer = after(shows, () => {
      active.delete(text);
      leave(item);
    });
    active.set(text, { item, count, timer });
  };

  const show = ({ sign, over, title, species, deep, way: where, key, page, entry }: Found) => {
    const item = pill('found');
    if (page) item.dataset['page'] = page;
    if (entry) item.dataset['entry'] = entry;
    const disc = document.createElement('i');
    disc.append(icon(sign));
    const said = document.createElement('span');
    const name = words('strong', title);
    said.append(words('small', over), name);
    if (species) said.append(words('em', species));
    item.toggleAttribute('data-deep', !!deep);
    name.classList.toggle('waterline', !!deep);
    name.dataset['words'] = title;
    const way = document.createElement('span');
    way.className = 'notice-way';
    way.append(words('span', where));
    // A pad has no button for some of the pages. They are beside the pack.
    const press = input && key && (keyName(input, key) || keyName(input, 'inventory'));
    if (press) way.append(words('kbd', press));
    item.append(disc, said, way);
    stack.append(item);
    shown++;
    after(FOUND_MS * linger(root), () => {
      leave(item, () => shown--);
    });
  };

  return {
    stack,
    listen({ bus, input: keys }: Pick<GameServices, 'bus' | 'input'>) {
      input = keys;
      off.push(
        bus.on('ui:notification', caption),
        bus.on('findings:added', (added) => {
          const [sign, over] = heading(added);
          waiting.push({
            sign,
            over,
            title: added.title,
            species: added.species,
            deep: added.entry === 'depth',
            way: 'Jotter · Findings',
            key: 'journal',
            page: 'findings',
            // A depth or a realisation has no row of its own in the list.
            entry: added.entry === 'finding' ? added.id : undefined,
          });
        }),
        bus.on('site:surveyed', ({ name, species, nearby, item }) => {
          waiting.push({
            sign: 'material',
            over: nearby ? 'Surveyed · more of it marked nearby' : 'Surveyed',
            title: name,
            species,
            way: 'Details in jotter · Materials',
            key: 'journal',
            page: 'materials',
            entry: item,
          });
        }),
        bus.on('blueprint:recovered', ({ recipe, name, found, needed }) => {
          const done = found >= needed;
          waiting.push({
            sign: 'blueprint',
            over: done ? 'Worked out' : `Working it out · ${String(found)} of ${String(needed)}`,
            title: name,
            // Whoever builds rooms builds what is ridden in as well.
            way: !done
              ? `${String(needed - found)} more to scan`
              : recipe.startsWith('veh_')
                ? 'Build it with the brickie'
                : 'Make it at a bodger',
          });
        }),
        bus.on('save:loaded', () => {
          waiting.length = 0;
        }),
      );
    },
    /** Nobody reads one behind a menu, so they wait until that is shut. */
    update() {
      if (!waiting.length || shown >= AT_ONCE || root.querySelector(MENU)) return;
      // One name across the view at a time.
      if (waiting[0]?.deep && stack.querySelector('[data-deep]')) return;
      const next = waiting.shift();
      if (next) show(next);
    },
    dispose() {
      for (const stop of off.splice(0)) stop();
      for (const timer of timers) window.clearTimeout(timer);
      timers.clear();
      active.clear();
      waiting.length = 0;
    },
  };
}
