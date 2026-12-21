import { SYSTEM_ORDER, type GameSystem, type Unsubscribe } from '../contracts';
import './interaction-prompt.css';

/** Only a focused target has a prompt. Resolve the current binding on each focus change. */
export function createInteractionPrompt(root: HTMLElement): GameSystem {
  const prompt = document.createElement('div');
  prompt.className = 'interaction-prompt';
  prompt.setAttribute('role', 'status');
  prompt.hidden = true;
  let off: Unsubscribe | undefined;
  return {
    id: 'interaction-prompt',
    order: SYSTEM_ORDER.ui,
    init({ bus, input }) {
      root.append(prompt);
      off = bus.on('interaction:focus-changed', ({ verb, label, blocked, scan }) => {
        prompt.hidden = !verb;
        const action = verb === 'scan' ? 'scan' : 'interact';
        const name = (key: 'scan' | 'interact') =>
          input.bindings()[key][0]?.replace(/^Key(?=[A-Z]$)/, '');
        const code = name(action);
        const held = verb === 'scan' || verb === 'take';
        const key = code && held ? 'Hold ' + code : code;
        prompt.toggleAttribute('data-blocked', !!blocked);
        prompt.toggleAttribute('data-named', !!label);
        prompt.textContent = verb
          ? [blocked ? '' : key, label ?? verb].filter(Boolean).join(' · ')
          : '';
        const second = scan && name('scan');
        if (!second) return;
        const line = document.createElement('small');
        line.textContent = `Hold ${second} · ${scan}`;
        prompt.append(line);
      });
    },
    dispose() {
      off?.();
      prompt.remove();
    },
  };
}
