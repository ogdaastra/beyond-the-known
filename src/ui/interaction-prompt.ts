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
        const key = (action: 'scan' | 'interact', held: boolean) => {
          const code = input.bindings()[action][0]?.replace(/^Key(?=[A-Z]$)/, '');
          if (!code) return [];
          const cap = document.createElement('kbd');
          const hold = document.createElement('i');
          hold.textContent = 'Hold ';
          cap.toggleAttribute('data-hold', held);
          cap.append(...(held ? [hold] : []), code);
          return [cap];
        };
        const words = (text: string, after: boolean) => {
          const span = document.createElement('span');
          span.textContent = (after ? ' · ' : '') + text;
          return span;
        };
        prompt.hidden = !verb;
        prompt.toggleAttribute('data-blocked', !!blocked);
        prompt.toggleAttribute('data-named', !!label);
        prompt.replaceChildren();
        if (!verb) return;
        // What cannot be used yet has no key.
        const cap = blocked
          ? []
          : key(verb === 'scan' ? 'scan' : 'interact', verb === 'scan' || verb === 'take');
        prompt.append(...cap, words(label ?? verb, cap.length > 0));
        const second = scan ? key('scan', true) : [];
        if (!scan || !second.length) return;
        const line = document.createElement('small');
        line.append(...second, words(scan, true));
        prompt.append(line);
      });
    },
    dispose() {
      off?.();
      prompt.remove();
    },
  };
}
