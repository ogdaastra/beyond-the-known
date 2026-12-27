import type { Microphone, MicState } from '../contracts';
import './mic-field.css';

const KEPT = 'Nothing you say is recorded or leaves this computer.';
const words: Readonly<Record<MicState, string>> = {
  off: `Whistle for real and animals answer. Make a noise while you hide and you can be heard. ${KEPT}`,
  asking: 'Your browser is asking for the microphone. Choose Allow.',
  on: `Talk, then whistle, and watch the bar. If your room or your breath sets it off, turn the sensitivity down. ${KEPT}`,
  refused:
    'Your browser has blocked the microphone. Allow it in the site settings beside the address, then switch this on again.',
  missing: 'No microphone was found. Plug one in, then switch this on again.',
  lost: 'The microphone was unplugged or taken away. Switch this on again to use another one.',
};
const heard = { voice: 'Voice', whistle: 'Whistle', knock: 'Knock' } as const;

const span = (text = '') => {
  const element = document.createElement('span');
  element.textContent = text;
  return element;
};

/** Whether the sea hears them, how loud they are to it, and a small sign in view for as long as it does. */
export function micField(mic: Microphone, id = 'mic-words') {
  const row = document.createElement('label');
  const control = document.createElement('input');
  control.type = 'checkbox';
  control.name = 'mic';
  control.setAttribute('aria-label', 'The sea hears your microphone');
  control.setAttribute('aria-describedby', id);
  row.append(span('The sea hears your microphone'), control);

  const about = document.createElement('p');
  about.className = 'graphics-detail';
  about.id = id;
  about.setAttribute('role', 'status');

  const meter = document.createElement('div');
  meter.className = 'mic-meter';
  const bar = document.createElement('i');
  const what = span();
  what.className = 'reading';
  meter.append(span('What it hears'), bar, what);

  const tuning = document.createElement('label');
  const range = document.createElement('input');
  Object.assign(range, { type: 'range', name: 'mic-sensitivity', min: '0', max: '100', step: '5' });
  range.setAttribute('aria-label', 'Microphone sensitivity');
  const reading = span();
  reading.className = 'reading';
  tuning.append(span('Microphone sensitivity'), range, reading);

  const mark = document.createElement('div');
  mark.className = 'mic-mark';
  mark.setAttribute('role', 'img');
  mark.setAttribute('aria-label', 'Your microphone is on');
  mark.hidden = true;

  let shown: MicState | null = null;
  const refresh = () => {
    const { state, sensitivity } = mic;
    if (state !== shown) {
      shown = state;
      control.checked = state === 'on' || state === 'asking';
      about.textContent = words[state];
      meter.hidden = tuning.hidden = mark.hidden = state !== 'on';
    }
    range.value = String(sensitivity);
    range.style.setProperty('--fill', `${String(sensitivity)}%`);
    reading.textContent = `${String(sensitivity)}%`;
    range.setAttribute('aria-valuetext', reading.textContent);
  };
  control.onchange = () => {
    if (control.checked) void mic.turnOn();
    else mic.turnOff();
    refresh();
  };
  range.oninput = () => {
    mic.tune(range.valueAsNumber);
    refresh();
  };
  refresh();

  let level = -1;
  let said: keyof typeof heard | null = null;
  /** Seconds that the word stays, since a knock is over before anybody can read it. */
  let stays = 0;
  return {
    parts: [row, about, meter, tuning],
    mark,
    refresh,
    /** In every frame, with the seconds since the last one. */
    update(dt: number) {
      if (mic.state !== shown) refresh();
      if (shown !== 'on') return;
      const now = Math.round(mic.level * 50) / 50;
      if (now !== level) {
        level = now;
        for (const one of [bar, mark]) one.style.setProperty('--level', String(now));
      }
      stays -= dt;
      const next = mic.heard ?? (stays > 0 ? said : null);
      if (mic.heard) stays = 0.6;
      if (next === said && what.textContent) return;
      said = next;
      what.textContent = next ? heard[next] : 'Nothing';
      for (const one of [bar, mark]) one.toggleAttribute('data-heard', !!next);
    },
  };
}
