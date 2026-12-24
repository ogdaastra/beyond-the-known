import type { InputAction, InputService } from '../contracts';
import './control-hints.css';

function key(code: string): string {
  return code
    .replace(/^Key(?=[A-Z]$)/, '')
    .replace(/^Digit/, '')
    .replace(/^ControlLeft$/, 'Ctrl');
}

export function controlHints(bindings: ReturnType<InputService['bindings']>) {
  const first = (action: InputAction) => key(bindings[action][0] ?? '');
  const [jump, rise] = [first('jump'), first('swim_up')];
  const move = [first('move_forward'), first('move_left'), first('move_back'), first('move_right')];
  return [
    [move.join(' '), 'Move'],
    [first('scan'), 'Hold to scan'],
    [first('use_equipment'), 'Hold to listen'],
    [bindings.swim_down.map(key).join(' / '), 'Dive'],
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
      const { journal, interact, inventory } = input.bindings();
      guide.textContent = `Click the view to look around · Esc to pause · ${key(interact[0] ?? '')} to interact · ${key(journal[0] ?? '')} for journal · ${key(inventory[0] ?? '')} for pack`;
      list.replaceChildren(
        ...controlHints(input.bindings()).map(([keys, action]) => {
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
