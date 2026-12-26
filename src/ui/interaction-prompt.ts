import { SYSTEM_ORDER, type GameEventMap, type GameSystem } from '../contracts';
import { keyName } from '../core';
import { icon } from './menu-icons';
import './interaction-prompt.css';

/** Only a focused target has a prompt. Resolve the current binding whenever it or the device changes. */
export function createInteractionPrompt(root: HTMLElement): GameSystem {
  const prompt = document.createElement('div');
  prompt.className = 'interaction-prompt';
  prompt.setAttribute('role', 'status');
  prompt.hidden = true;
  let off = () => {};
  let press = () => {};
  return {
    id: 'interaction-prompt',
    order: SYSTEM_ORDER.ui,
    init({ bus, input }) {
      root.append(prompt);
      type Focus = GameEventMap['interaction:focus-changed'];
      let caps: (readonly ['scan' | 'interact', HTMLElement])[] = [];
      const draw = ({ verb, label, name, blocked, scan }: Focus) => {
        const key = (action: 'scan' | 'interact', held: boolean) => {
          const name = keyName(input, action);
          if (!name) return [];
          const cap = document.createElement('kbd');
          const hold = document.createElement('i');
          hold.textContent = 'Hold ';
          const holds = held && !input.once;
          cap.toggleAttribute('data-hold', holds);
          cap.append(...(holds ? [hold] : []), name);
          caps.push([action, cap]);
          // The same mark wherever there is something for the scanner.
          return action === 'scan' ? [icon('scan'), cap] : [cap];
        };
        const words = (text: string, after: boolean) => {
          const span = document.createElement('span');
          span.textContent = (after ? ' · ' : '') + text;
          return span;
        };
        /** The name is a piece of its own, because it stays where the words round it are left out. */
        const named = (text: string, after: boolean) => {
          if (!name) return [words(text, after)];
          const title = document.createElement('b');
          title.textContent = name;
          const at = text.indexOf(name);
          if (at < 0) return [words(`${text} · `, after), title];
          const [before, behind] = [text.slice(0, at), text.slice(at + name.length)];
          return [
            ...(before || after ? [words(before, after)] : []),
            title,
            ...(behind ? [words(behind, false)] : []),
          ];
        };
        prompt.hidden = !verb;
        // Its words go with it.
        if (!verb) return;
        prompt.toggleAttribute('data-blocked', !!blocked);
        prompt.replaceChildren();
        caps = [];
        // What cannot be used yet has no key.
        const cap = blocked
          ? []
          : key(verb === 'scan' ? 'scan' : 'interact', verb === 'scan' || verb === 'take');
        prompt.append(
          ...cap,
          ...named(label ?? verb.charAt(0).toUpperCase() + verb.slice(1), cap.length > 0),
        );
        const second = scan ? key('scan', true) : [];
        if (!scan || !second.length) return;
        const line = document.createElement('small');
        line.append(...second, words(scan, true));
        prompt.append(line);
      };
      // The key on the screen goes down with the real one.
      press = () => {
        if (prompt.hidden) return;
        for (const [action, cap] of caps) {
          const down = input.isDown(action);
          if (cap.hasAttribute('data-down') !== down) cap.toggleAttribute('data-down', down);
        }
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
    update() {
      press();
    },
    dispose() {
      off();
      prompt.remove();
    },
  };
}
