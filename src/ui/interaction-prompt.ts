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
      off = bus.on('interaction:focus-changed', ({ verb }) => {
        prompt.hidden = !verb;
        const action = verb === 'scan' ? 'scan' : 'interact';
        const code = input.bindings()[action][0]?.replace(/^Key(?=[A-Z]$)/, '');
        const key = code && verb === 'scan' ? 'Hold ' + code : code;
        prompt.textContent = verb ? [key, verb].filter(Boolean).join(' · ') : '';
      });
    },
    dispose() {
      off?.();
      prompt.remove();
    },
  };
}
