import { SYSTEM_ORDER, type GameEventMap, type GameSystem } from '../contracts';
import { keyName } from '../core';
import './interaction-prompt.css';

/** Only a focused target has a prompt. Resolve the current binding whenever it or the device changes. */
export function createInteractionPrompt(root: HTMLElement): GameSystem {
  const prompt = document.createElement('div');
  prompt.className = 'interaction-prompt';
  prompt.setAttribute('role', 'status');
  prompt.hidden = true;
  let off = () => {};
  return {
    id: 'interaction-prompt',
    order: SYSTEM_ORDER.ui,
    init({ bus, input }) {
      root.append(prompt);
      type Focus = GameEventMap['interaction:focus-changed'];
      const draw = ({ verb, label, blocked, scan }: Focus) => {
        const key = (action: 'scan' | 'interact', held: boolean) => {
          const name = keyName(input, action);
          if (!name) return [];
          const cap = document.createElement('kbd');
          const hold = document.createElement('i');
          hold.textContent = 'Hold ';
          cap.toggleAttribute('data-hold', held);
          cap.append(...(held ? [hold] : []), name);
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
      };
      let last: Focus | null = null;
      const stops = [
        bus.on('interaction:focus-changed', (focus) => {
          last = focus;
          draw(focus);
        }),
        bus.on('input:device-changed', () => {
          if (last) draw(last);
        }),
      ];
      off = () => {
        for (const stop of stops) stop();
      };
    },
    dispose() {
      off();
      prompt.remove();
    },
  };
}
