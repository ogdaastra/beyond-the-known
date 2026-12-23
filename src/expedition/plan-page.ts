import { aimOf, aims, nextStep, source, type Lead, type Sight } from './aims';
import { whereabouts } from './field-bags';
import { icon } from './icons';
import { el } from './kit-menu';
import { shortfall } from './needs';
import { clockwork, distance, stageNames, tale, type Stage, type Trip } from './outing';
import './outing.css';

const figures = (trip: Trip): string =>
  [
    clockwork(trip.seconds),
    distance(trip.metres),
    `${distance(trip.farthest)} from home`,
    trip.deepest >= 1 ? `down to ${distance(trip.deepest)}` : '',
  ]
    .filter(Boolean)
    .join(' · ');

function button(text: string, key: string, run: () => void): HTMLButtonElement {
  const control = el('button', '', text);
  control.type = 'button';
  control.dataset['key'] = key;
  control.onclick = run;
  return control;
}

/** The Expedition page: what is left to do, three ways to do it, and the log of earlier ones. */
export function planPage(sight: Sight, yaw: number, redraw: () => void): Node[] {
  const { outing, kit } = sight;
  const { trip, log } = outing;
  const aim = aimOf(trip.aim);
  const { step, done } = nextStep(aim, sight);

  const stages = outing.stages();
  const chain = el('ol', 'plan-stages');
  for (const stage of Object.keys(stageNames) as Stage[]) {
    const row = el('li', '', stageNames[stage]);
    row.toggleAttribute('data-done', stages[stage]);
    if (stage === 'trouble') row.title = 'Nobody has to look for it.';
    row.setAttribute('aria-label', `${stageNames[stage]}, ${stages[stage] ? 'done' : 'to do'}`);
    chain.append(row);
  }

  const ways = el('div', 'plan-ways');
  for (const way of aims) {
    const chosen = way.id === trip.aim;
    const at = nextStep(way, sight).done;
    const card = button('', `aim-${way.id}`, () => {
      outing.follow(way.id);
      redraw();
    });
    card.setAttribute('aria-pressed', String(chosen));
    const bar = el('i');
    bar.style.width = `${String(Math.round((at / way.steps.length) * 100))}%`;
    card.append(
      el('strong', '', way.title),
      el('span', '', way.about),
      el('em', '', bar),
      el(
        'small',
        '',
        `${String(at)} of ${String(way.steps.length)}${chosen ? ' · following' : ''}`,
      ),
    );
    ways.append(card);
  }

  const past = log.map((old) =>
    el(
      'article',
      '',
      el('h4', '', `Expedition ${String(old.number)} · ${aimOf(old.aim).title}`),
      el('p', '', figures(old)),
      el('p', 'kit-source', tale(old)),
    ),
  );
  const main = el(
    'div',
    'kit-main plan-main',
    el(
      'div',
      'kit-bar',
      el(
        'h3',
        '',
        `Expedition ${String(trip.number)}`,
        el('span', '', outing.started ? figures(trip) : 'Not left home yet'),
      ),
    ),
    chain,
    el('h3', 'plan-head', 'Ways to go about it'),
    ways,
    el(
      'p',
      'kit-hint',
      'Nothing here is an order. What you do counts whichever way you follow, and you can change at any time.',
    ),
    ...(past.length ? [el('h3', 'plan-head', 'Log'), el('div', 'plan-log', ...past)] : []),
  );

  const list = el('ol', 'plan-steps');
  for (const entry of aim.steps) {
    const row = el('li', '', entry.title);
    row.toggleAttribute('data-done', entry.done(sight));
    if (entry === step) row.setAttribute('aria-current', 'step');
    list.append(row);
  }
  const detail = el('aside', 'kit-detail', el('h3', '', aim.title), el('p', '', step.say(sight)));
  const lead: Lead | null = step.lead?.(sight) ?? null;
  if (lead)
    detail.append(
      el(
        'p',
        'plan-lead',
        `${lead.name}: ${whereabouts(sight.at, yaw, [lead.at[0], 0, lead.at[1]])}.`,
      ),
    );
  const needs = step.needs?.(sight) ?? [];
  if (needs.length) {
    const short = shortfall(kit, needs);
    for (const [title, items] of [
      ['Still to find', short.gather],
      ['Then make', short.make],
    ] as const) {
      if (!items.length) continue;
      const rows = items.map(({ item, count }) => {
        const what = kit.items.get(item);
        const place =
          title === 'Still to find' ? source(sight, { gather: [{ item, count }], make: [] }) : null;
        return el(
          'li',
          '',
          icon(what?.icon ?? '', what?.tint ?? '#8899aa'),
          el('span', '', kit.name(item)),
          el('b', '', String(count)),
          el(
            'small',
            '',
            place
              ? `${String(Math.round(Math.hypot(place.at[0] - sight.at[0], place.at[1] - sight.at[2])))} m`
              : '',
          ),
        );
      });
      detail.append(el('h4', '', title), el('ul', 'kit-needs plan-needs', ...rows));
    }
  }
  detail.append(el('h4', '', `Steps · ${String(done)} of ${String(aim.steps.length)}`), list);
  return [main, detail];
}
