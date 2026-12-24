import { SYSTEM_ORDER, type GameServices, type GameSystem, type Unsubscribe } from '../contracts';
import { FADE_MS, mayMove, takeOut } from '../core';
import type { Expedition } from './expedition';
import { icon } from './icons';
import './item-feed.css';

const SHOWN_MS = 4000;
const MAX_LINES = 5;

/** Something that somebody just got, or anything else there is to say about the kit. */
type Kind = 'gain' | 'other';

interface Line {
  /** The same again shares one line. */
  readonly key: string;
  readonly kind: Kind;
  readonly title: string;
  readonly note: string;
  /** How many came or went. */
  readonly count?: number;
  readonly picture?: SVGElement | undefined;
}

interface Row {
  readonly line: HTMLElement;
  readonly kind: Kind;
  readonly note: HTMLElement;
  readonly tally: HTMLElement;
  count: number;
  timer: number;
  leaving: boolean;
}

/**
 * Small panes of glass for what went into the pack, and what that means for a tracked recipe.
 * More of the same counts up on the pane that is there. It fades after a while.
 */
export class ItemFeed implements GameSystem {
  readonly id = 'item-feed';
  readonly order = SYSTEM_ORDER.ui;
  private readonly panel = document.createElement('div');
  private readonly rows = new Map<string, Row>();
  private readonly off: Unsubscribe[] = [];
  private readonly learned: string[] = [];

  constructor(
    private readonly root: HTMLElement,
    private readonly kit: Expedition,
  ) {}

  init({ bus }: Pick<GameServices, 'bus'>): void {
    const { kit, panel } = this;
    panel.className = 'item-feed';
    panel.setAttribute('role', 'status');
    this.root.append(panel);
    this.off.push(
      bus.on('inventory:changed', ({ item, delta, total, hold, reason }) => {
        // Putting something down, or sorting through a locker, needs no telling.
        if (reason === 'discarded') return;
        if (reason === 'moved' && (delta < 0 || this.root.querySelector('dialog[open]'))) return;
        const definition = kit.items.get(item);
        this.show({
          key: [item, hold ? 'hold' : 'pack', delta > 0 ? 'in' : 'out'].join(' '),
          kind: delta > 0 ? 'gain' : 'other',
          title: kit.name(item),
          note: this.progress(item) ?? `${String(total)} in ${hold ? 'the hold' : 'pack'}`,
          count: delta,
          picture: definition && icon(definition.icon, definition.tint),
        });
      }),
      bus.on('inventory:full', () => {
        this.say('Pack full', 'Store or discard something first.');
      }),
      bus.on('recipe:learned', ({ recipe }) => {
        // One find can open several recipes. Announce them together.
        if (!this.learned.length)
          queueMicrotask(() => {
            const names = this.learned.splice(0);
            this.say(names.length > 1 ? 'New recipes' : 'New recipe', names.join(', '));
          });
        const name = this.result(recipe)?.name;
        if (name) this.learned.push(name);
      }),
      bus.on('blueprint:recovered', ({ recipe, found, needed }) => {
        const result = this.result(recipe);
        // The last plate opens the recipe, which has its own line.
        if (!result || found >= needed) return;
        this.say(
          'Blueprint fragment',
          `${result.name} · ${String(found)} of ${String(needed)}`,
          icon(result.icon, result.tint),
        );
      }),
      bus.on('save:loaded', () => {
        this.clear();
      }),
    );
  }

  /** What a recipe makes, or the vehicle a blueprint is for. */
  private result(plan: string) {
    const { items, recipes, vehicles } = this.kit;
    return vehicles.get(plan) ?? items.get(recipes.get(plan)?.result.item ?? '');
  }

  private progress(item: string): string | null {
    const { kit } = this;
    const recipe = kit.recipes.get(kit.tracked ?? '');
    const part = recipe?.ingredients.find((entry) => entry.item === item);
    if (!recipe || !part) return null;
    const state = kit.describe(recipe, kit.craft);
    const name = kit.name(recipe.result.item);
    if (state && state.blocked !== 'materials') return `Everything ready for ${name}`;
    const held = kit.pack.count(item) + kit.craft.storage.count(item);
    return `${String(held)} of ${String(part.count)} for ${name}`;
  }

  private say(title: string, note: string, picture?: SVGElement): void {
    this.show({ key: `${title} ${note}`, kind: 'other', title, note, picture });
  }

  private show(line: Line): void {
    const row = this.rows.get(line.key) ?? this.add(line);
    row.count += line.count ?? 0;
    row.note.textContent = line.note;
    if (line.count) {
      const again = row.tally.textContent !== '';
      row.tally.textContent = `${row.count > 0 ? '+' : '−'}${String(Math.abs(row.count))}`;
      if (again && mayMove(row.tally))
        row.tally.animate({ scale: ['1.35', '1'] }, { duration: 280, easing: 'ease-out' });
    }
    // One that is fading already comes back.
    window.clearTimeout(row.timer);
    row.leaving = false;
    delete row.line.dataset['leaving'];
    row.timer = window.setTimeout(() => {
      this.fade(line.key, row);
    }, SHOWN_MS);
  }

  private add({ key, kind, title, picture }: Line): Row {
    const line = document.createElement('div');
    const words = document.createElement('span');
    const name = document.createElement('strong');
    const note = document.createElement('small');
    const tally = document.createElement('b');
    line.dataset['kind'] = kind;
    name.textContent = title;
    words.append(name, note);
    if (picture) line.append(picture);
    line.append(tally, words);
    this.panel.append(line);
    const row: Row = { line, kind, note, tally, count: 0, timer: 0, leaving: false };
    this.rows.set(key, row);
    // Settings can hide one kind, so each has its own room.
    const shown = [...this.rows].filter(([, other]) => other.kind === kind && !other.leaving);
    for (const [first, oldest] of shown.slice(0, -MAX_LINES)) this.fade(first, oldest);
    return row;
  }

  private fade(key: string, row: Row): void {
    window.clearTimeout(row.timer);
    row.leaving = true;
    row.line.dataset['leaving'] = '';
    row.timer = window.setTimeout(() => {
      this.rows.delete(key);
      takeOut(row.line);
    }, FADE_MS);
  }

  private clear(): void {
    for (const { line, timer } of this.rows.values()) {
      window.clearTimeout(timer);
      line.remove();
    }
    this.rows.clear();
    this.learned.length = 0;
  }

  dispose(): void {
    for (const off of this.off.splice(0)) off();
    this.clear();
    this.panel.remove();
  }
}
