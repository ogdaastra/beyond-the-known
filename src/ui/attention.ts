import {
  SYSTEM_ORDER,
  type GameEventMap,
  type GameServices,
  type GameSystem,
  type Unsubscribe,
} from '../contracts';
import { keyName, mayMove } from '../core';
import './attention.css';

type News = GameEventMap['wildlife:attention'];

/** Seconds that a line stays once there is nothing more to say. */
const LINGERS = 2.2;

/** Worst first, so that the more urgent of two places is the one that is shown. */
const weight = ({ stage }: News): number =>
  stage === 'charging' ? 3 : stage === 'warning' ? 2 : stage === 'wary' ? 1 : 0;

/** `held` while they hold their breath, and `key` while nobody has shown them yet that they can. */
interface Breath {
  readonly held?: boolean;
  readonly fades?: boolean;
  readonly key?: string;
}

/** What to say, and which shape goes with it. The shape and the words change with the colour. */
export function reading(
  news: News,
  { held = false, fades = false, key = '' }: Breath = {},
): { look: string; head: string; line: string } | null {
  const { stage, name, eased, hidden, cold = false, notice } = news;
  if (stage === 'charging')
    return { look: 'rush', head: name, line: 'It is coming at you. Get off its ground.' };
  if (cold && stage !== 'none')
    return { look: 'cover', head: name, line: 'It has lost you. Stay on this side of the cold.' };
  if (stage === 'warning')
    return eased && held
      ? { look: 'cover', head: name, line: 'It has lost you. Keep still, and hold it.' }
      : eased
        ? { look: 'eased', head: name, line: 'It is letting you go. Keep going.' }
        : { look: 'warn', head: name, line: 'It is warning you. Back away.' };
  if (stage === 'wary' && held)
    return {
      look: fades ? 'cover' : 'wary',
      head: name,
      line: fades ? 'It has lost you. Keep still, and hold it.' : 'It listens for you. Keep still.',
    };
  if (stage === 'wary')
    return hidden && notice < 0.6
      ? { look: 'cover', head: name, line: 'It has lost sight of you. Stay low.' }
      : {
          look: 'wary',
          head: name,
          line: key ? `It has noticed you. Hold your breath with ${key}.` : 'It has noticed you.',
        };
  return hidden ? { look: 'cover', head: 'In cover', line: 'You are hard to see here.' } : null;
}

const shapes: Readonly<Record<string, string>> = {
  // An open eye, a raised crest, a crest coming on, a lowered crest, and blades of weed.
  wary: 'M2 12Q12 3 22 12Q12 21 2 12ZM12 8.500a3.500 3.500 0 1 0 0 7a3.500 3.500 0 1 0 0-7Z',
  warn: 'M12 2 22 21H2ZM11 8.500h2l-.4 6h-1.200ZM11 16.300h2v2h-2Z',
  rush: 'M2 4 12 12 2 20ZM11 4 21 12 11 20Z',
  eased: 'M3 10h11V5l8 7-8 7v-5H3Z',
  cover:
    'M4 22Q3 11 7 4Q8 13 7 22ZM10.500 22Q10 9 13 2Q14.500 11 13.500 22ZM17 22Q17.500 12 21 6Q21.500 15 20 22Z',
};

/** One line at the top of the view about whichever animal minds the explorer the most. */
export function attentionHud(root: HTMLElement): GameSystem {
  const card = document.createElement('aside');
  card.className = 'attention';
  card.hidden = true;
  card.setAttribute('role', 'status');
  const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  icon.setAttribute('viewBox', '0 0 24 24');
  icon.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('fill-rule', 'evenodd');
  icon.append(path);
  const words = document.createElement('p');
  const head = document.createElement('strong');
  const line = document.createElement('span');
  words.append(head, line);
  const meter = document.createElement('i');
  meter.setAttribute('aria-hidden', 'true');
  card.append(icon, words, meter);
  const latest = new Map<News['where'], News>();
  const off: Unsubscribe[] = [];
  let left = 0;
  /** They hold their breath now, and have done it before. */
  let held = false;
  let knows = false;
  /** The last of the news was that it is less sure of them than before. */
  let fades = false;
  let input: GameServices['input'] | null = null;

  const show = () => {
    let most: News | null = null;
    for (const news of latest.values())
      if (!most || weight(news) > weight(most) || (!weight(most) && news.hidden)) most = news;
    const key = input && !knows ? keyName(input, 'hold_breath') : '';
    const said = most && reading(most, { held, fades, key });
    if (!said || !most) {
      left = Math.min(left, LINGERS);
      return;
    }
    left = Infinity;
    const already = !card.hidden;
    card.hidden = false;
    // Rewritten only when it differs, so that a screen reader says each thing once.
    if (
      card.dataset['look'] !== said.look ||
      head.textContent !== said.head ||
      line.textContent !== said.line
    ) {
      card.dataset['look'] = said.look;
      head.textContent = said.head;
      line.textContent = said.line;
      path.setAttribute('d', shapes[said.look] ?? '');
      if (already && mayMove(card))
        words.animate(
          { opacity: [0, 1], transform: ['translateY(0.3em)', 'none'] },
          { duration: 200, easing: 'ease-out' },
        );
    }
    meter.style.setProperty('--sure', (weight(most) ? most.notice : 0).toFixed(2));
  };

  return {
    id: 'attention-hud',
    order: SYSTEM_ORDER.ui,
    init({ bus, input: hands }) {
      input = hands;
      root.append(card);
      off.push(
        bus.on('wildlife:attention', (news) => {
          fades = news.notice < (latest.get(news.where)?.notice ?? 0);
          latest.set(news.where, news);
          show();
        }),
        bus.on('player:breath-held', (breath) => {
          held = breath.held;
          knows ||= held;
          show();
        }),
        bus.on('save:loaded', () => {
          held = false;
          latest.clear();
          left = 0;
          card.hidden = true;
        }),
      );
    },
    update(dt) {
      if (card.hidden || left === Infinity) return;
      left -= dt;
      if (left <= 0) card.hidden = true;
    },
    dispose() {
      for (const stop of off.splice(0).reverse()) stop();
      latest.clear();
      card.remove();
    },
  };
}
