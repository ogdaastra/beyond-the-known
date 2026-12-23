import { SYSTEM_ORDER, type GameServices, type GameSystem, type Unsubscribe } from '../contracts';
import type { Expedition } from './expedition';
import { icon } from './icons';
import './item-feed.css';

const SHOWN_MS = 3400;
const MAX_LINES = 3;

/** Brief lines for what went into the pack, and what that means for a tracked recipe. */
export class ItemFeed implements GameSystem {
  readonly id = 'item-feed';
  readonly order = SYSTEM_ORDER.ui;
  private readonly panel = document.createElement('div');
  private readonly timers = new Map<HTMLElement, number>();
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
        if (reason === 'moved' || reason === 'discarded') return;
        const definition = kit.items.get(item);
        const sign = delta > 0 ? '+' : '−';
        this.line(
          `${sign}${String(Math.abs(delta))} ${kit.name(item)}`,
          this.progress(item) ?? `${String(total)} in ${hold ? 'the hold' : 'pack'}`,
          definition && icon(definition.icon, definition.tint),
        );
      }),
      bus.on('inventory:full', () => {
        this.line('Pack full', 'Store or discard something first.');
      }),
      bus.on('recipe:learned', ({ recipe }) => {
        // One find can open several recipes. Announce them together.
        if (!this.learned.length)
          queueMicrotask(() => {
            const names = this.learned.splice(0);
            this.line(names.length > 1 ? 'New recipes' : 'New recipe', names.join(', '));
          });
        const name = this.result(recipe)?.name;
        if (name) this.learned.push(name);
      }),
      bus.on('blueprint:recovered', ({ recipe, found, needed }) => {
        const result = this.result(recipe);
        // The last plate opens the recipe, which has its own line.
        if (!result || found >= needed) return;
        this.line(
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

  private line(title: string, note: string, picture?: SVGElement): void {
    const row = document.createElement('div');
    const words = document.createElement('span');
    const strong = document.createElement('strong');
    const small = document.createElement('small');
    strong.textContent = title;
    small.textContent = note;
    words.append(strong, small);
    if (picture) row.append(picture);
    row.append(words);
    this.panel.append(row);
    this.timers.set(
      row,
      window.setTimeout(() => {
        this.drop(row);
      }, SHOWN_MS),
    );
    while (this.panel.childElementCount > MAX_LINES) {
      const first = this.panel.firstElementChild;
      if (!(first instanceof HTMLElement)) break;
      this.drop(first);
    }
  }

  private drop(row: HTMLElement): void {
    window.clearTimeout(this.timers.get(row));
    this.timers.delete(row);
    row.remove();
  }

  private clear(): void {
    for (const row of [...this.timers.keys()]) this.drop(row);
    this.learned.length = 0;
  }

  dispose(): void {
    for (const off of this.off.splice(0)) off();
    this.clear();
    this.panel.remove();
  }
}
