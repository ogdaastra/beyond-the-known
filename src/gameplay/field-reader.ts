import { SYSTEM_ORDER, type GameSystem, type Unsubscribe } from '../contracts';
import './field-reader.css';

/** Non-modal fallback. Keep control of the camera and ascent while reading. */
export function fieldReader(root: HTMLElement): GameSystem {
  const card = document.createElement('article');
  card.className = 'field-reader';
  card.hidden = true;
  card.setAttribute('aria-live', 'polite');
  const mode = document.createElement('strong');
  const title = document.createElement('h2');
  const body = document.createElement('p');
  card.append(mode, title, body);
  const off: Unsubscribe[] = [];
  let timeout: number | undefined;
  const close = () => {
    window.clearTimeout(timeout);
    card.hidden = true;
  };
  return {
    id: 'field-reader',
    order: SYSTEM_ORDER.ui,
    init({ bus }) {
      root.append(card);
      off.push(
        bus.on('story:moment-experienced', (event) => {
          close();
          card.dataset['kind'] = event.kind;
          card.dataset['replay'] = String(event.replay);
          mode.textContent =
            { read: 'Transcription', listen: 'Audio log', witness: 'Field observation' }[
              event.kind
            ] + (event.replay ? '  /  Replay' : '  /  Logged');
          title.textContent = event.title;
          body.textContent = event.text;
          card.hidden = false;
          timeout = window.setTimeout(close, Math.max(8000, event.text.split(/\s+/).length * 360));
        }),
        bus.on('save:loaded', close),
        bus.on('journal:opened', close),
      );
    },
    dispose() {
      close();
      for (const stop of off.splice(0)) stop();
      card.remove();
    },
  };
}
