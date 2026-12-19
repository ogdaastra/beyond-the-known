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
        const key = input.bindings().interact[0]?.replace(/^Key(?=[A-Z]$)/, '');
        prompt.textContent = verb ? [key, verb].filter(Boolean).join(' · ') : '';
      });
    },
    dispose() {
      off?.();
      prompt.remove();
    },
  };
}
