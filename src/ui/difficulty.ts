import type { SurvivalMode } from '../contracts';

/** Whoever keeps the rules. The menus only show them and pass a choice on. */
export interface Difficulty {
  readonly current: () => SurvivalMode;
  readonly choose: (mode: SurvivalMode) => void;
  /** Permanent death. It is settled when a new game begins, and can only be read after that. */
  readonly oneLife: () => boolean;
  readonly begin: (oneLife: boolean) => void;
}

/** The hard ways to play. There the sea is as it is, and no setting makes it any easier. */
export const unaided = ({ current, oneLife }: Pick<Difficulty, 'current' | 'oneLife'>): boolean =>
  current() === 'survival' || oneLife();

const modes: Readonly<Record<SurvivalMode, readonly [name: string, words: string]>> = {
  explorer: ['Explorer', 'Milder weather and more supplies from each find.'],
  expedition: ['Expedition', 'Watch for cold, deep water and storms.'],
  survival: ['Survival', 'Manage hunger and thirst. A fall costs what you carry.'],
};
const isMode = (value: string): value is SurvivalMode => Object.hasOwn(modes, value);

/** One labelled choice and a line about it. Every mode has the same places and the same story. */
export function difficultyField(
  { current, choose }: Pick<Difficulty, 'current' | 'choose'>,
  id: string,
): { readonly row: HTMLElement; readonly words: HTMLElement; readonly refresh: () => void } {
  const row = document.createElement('label');
  row.className = 'difficulty';
  const name = document.createElement('span');
  name.textContent = 'Difficulty';
  const select = document.createElement('select');
  select.name = 'difficulty';
  const words = document.createElement('p');
  words.className = 'difficulty-words';
  words.id = id;
  select.setAttribute('aria-describedby', id);
  for (const [mode, [label]] of Object.entries(modes)) select.add(new Option(label, mode));
  const refresh = () => {
    const mode = current();
    select.value = mode;
    words.textContent = modes[mode][1];
  };
  select.onchange = () => {
    if (isMode(select.value)) choose(select.value);
    refresh();
  };
  row.append(name, select);
  refresh();
  return { row, words, refresh };
}
