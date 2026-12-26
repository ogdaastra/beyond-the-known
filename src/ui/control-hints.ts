import type { InputAction, InputService } from '../contracts';
import { codeName, keyName, onPad } from '../core';
import './control-hints.css';

function key(code: string): string {
  return codeName(code.replace(/^ControlLeft$/, 'Ctrl'));
}

/** The four keys for walking, or the stick. */
export function moveKeys(input: Pick<InputService, 'bindings' | 'device'>): string {
  if (input.device !== 'keys') return keyName(input, 'move_forward');
  const bindings = input.bindings();
  return (['move_forward', 'move_left', 'move_back', 'move_right'] as const)
    .map((action) => key(bindings[action][0] ?? ''))
    .join(' ');
}

export function controlHints(input: Pick<InputService, 'bindings' | 'device' | 'once'>) {
  const [scan, listen] = input.once ? ['Scan', 'Listen'] : ['Hold to scan', 'Hold to listen'];
  if (input.device !== 'keys')
    return [
      [moveKeys(input), 'Move'],
      [keyName(input, 'scan'), scan],
      [keyName(input, 'use_equipment'), listen],
      [keyName(input, 'swim_down'), 'Dive'],
      [keyName(input, 'jump'), 'Climb or rise'],
      [keyName(input, 'glance'), 'Bracelet'],
    ] as const;
  const bindings = input.bindings();
  const first = (action: InputAction) => key(bindings[action][0] ?? '');
  const [jump, rise] = [first('jump'), first('swim_up')];
  return [
    [moveKeys(input), 'Move'],
    [first('scan'), scan],
    [first('use_equipment'), listen],
    [
      bindings.swim_down
        .filter((code) => !onPad(code))
        .map(key)
        .join(' / '),
      'Dive',
    ],
    [jump, jump === rise ? 'Climb or rise' : 'Climb'],
    ...(jump === rise ? [] : [[rise, 'Rise'] as const]),
    [first('glance'), 'Bracelet'],
  ] as const;
}

export function createControlHints(input: InputService, dismiss: () => void) {
  const panel = document.createElement('aside');
  panel.className = 'control-hints';
  panel.setAttribute('aria-label', 'Control hints');
  const guide = document.createElement('div');
  guide.className = 'control-guide';
  const list = document.createElement('ul');
  const hide = document.createElement('button');
  hide.type = 'button';
  hide.setAttribute('aria-label', 'Dismiss control hints');
  hide.title = 'Show again in Settings';
  hide.textContent = '×';
  hide.onclick = dismiss;
  panel.append(guide, list, hide);
  return {
    panel,
    refresh(enabled: boolean) {
      panel.hidden = !enabled;
      if (!enabled) return;
      const { device } = input;
      const free = device !== 'keys';
      const look = document.createElement('span');
      look.className = 'control-look';
      look.textContent = 'Click the view to look around · ';
      const rest = [
        free ? `Right ${device === 'pad' ? 'stick' : 'thumb'} to look around` : '',
        `${free ? keyName(input, 'pause') : 'Esc'} to pause`,
        `${keyName(input, 'interact')} to interact`,
        `${keyName(input, 'inventory')} for pack, materials and findings`,
      ];
      guide.replaceChildren(...(free ? [] : [look]), rest.filter(Boolean).join(' · '));
      list.replaceChildren(
        ...controlHints(input).map(([keys, action]) => {
          const row = document.createElement('li');
          const binding = document.createElement('kbd');
          binding.textContent = keys;
          row.append(binding, ' ' + action);
          return row;
        }),
      );
    },
  };
}
