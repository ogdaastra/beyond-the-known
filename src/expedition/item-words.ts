import type { EquipmentSlot, ItemDefinition, ItemEffects, VehicleEffects } from '../contracts';
import { BEAT, BREATH, SHUT } from './bellows';
import { REACH, RUNS } from './decoys';
import { el } from './el';
import type { Expedition } from './expedition';
import { icon } from './icons';
import { BELLS, GAP } from './reel';
import { SUIT_METRES } from './survival';

export const slotNames: Record<EquipmentSlot, string> = {
  hand: 'Hand',
  head: 'Head',
  body: 'Suit',
  back: 'Back',
  belt: 'Belt',
  feet: 'Feet',
  drive: 'Drive',
};
const share = (part: number) => `${String(Math.round(part * 100))}%`;
/** How much faster, or for how much longer. From twice on, a percentage is hard to picture. */
const by = (value: number, more: string, as: string) =>
  value < 2
    ? `${share(value - 1)} ${more}`
    : `${value === 2 ? 'twice' : `${String(value)}×`} as ${as}`;
const faster = (value: number) => by(value, 'faster', 'fast');
const longer = (value: number) => by(value, 'longer', 'long');
const time = (seconds: number) =>
  seconds >= 120 && seconds % 60 === 0
    ? `${String(seconds / 60)} minutes`
    : `${String(seconds)} seconds`;

/**
 * One line per measurable change, in the words the player will feel it in. Each has to fit into one
 * line on the hologram of a bodger, which has room for about 30 letters.
 */
export function describeEffects(effects: ItemEffects): string[] {
  const lines: string[] = [];
  const { toolTier = 0 } = effects;
  if (toolTier) lines.push('Breaks hard stone and crystal');
  if (toolTier > 1) lines.push(`Cuts ${toolTier > 2 ? 'hard ore' : 'ore'} and sealed bays`);
  if (effects.sampling) lines.push('Samples living things');
  if (effects.containment) lines.push('Picks up very hot or cold things');
  if (effects.buildMetres) lines.push(`Builds up to ${String(effects.buildMetres)} metres away`);
  if (effects.gatherSpeed) lines.push(`You gather ${faster(effects.gatherSpeed)}`);
  if (effects.packSlots) lines.push(`${String(effects.packSlots)} more pack spaces`);
  if (effects.airCapacity) lines.push(`Your air lasts ${longer(effects.airCapacity)}`);
  if (effects.swimSpeed) lines.push(`You swim ${faster(effects.swimSpeed)}`);
  if (effects.runSpeed) lines.push(`You run ${faster(effects.runSpeed)}`);
  if (effects.lampMetres) lines.push(`Lights up ${String(effects.lampMetres)} metres ahead`);
  if (effects.driveSpeed) lines.push(`Goes ${String(effects.driveSpeed)} metres a second`);
  if (effects.driveSeconds) lines.push(`Lasts ${time(effects.driveSeconds)} on a charge`);
  if (effects.cutSeconds) lines.push(`Lasts ${time(effects.cutSeconds)} on a charge`);
  if (effects.driveHandling && effects.driveHandling > 1)
    lines.push(`Turns and brakes ${faster(effects.driveHandling)}`);
  // The depth itself, because nobody knows by heart what the bare suit can take.
  if (effects.ratedMetres)
    lines.push(`Safe down to ${String(SUIT_METRES + effects.ratedMetres)} metres`);
  if (effects.shielding) lines.push(`Heat and depth hurt ${share(effects.shielding)} less`);
  if (effects.insulation && effects.insulation > 1)
    lines.push(`Keeps you warm ${longer(effects.insulation)}`);
  if (effects.quiet && effects.quiet < 1)
    lines.push(`Animals notice you ${share(1 - effects.quiet)} less`);
  if (effects.glideSpeed)
    lines.push(
      'Hold jump in the air to open it',
      `Glides at ${String(effects.glideSpeed)} metres a second`,
    );
  return lines;
}

/** What a module gives a vehicle, and what it costs it. */
export function describeModule(effects: VehicleEffects): string[] {
  const change = (value: number, more: string, less: string) =>
    `${share(Math.abs(value - 1))} ${value > 1 ? more : less}`;
  const lines: string[] = [];
  const { speed, drain, noise, wear } = effects;
  const { depthMetres, grip, film } = effects;
  // Anything that adds a metre or two is for wheels, and what they can wade.
  if (depthMetres)
    lines.push(`Can ${depthMetres < 5 ? 'wade' : 'go'} ${String(depthMetres)} metres deeper`);
  if (grip) lines.push(`Grips the ground ${change(grip, 'better', 'worse')}`);
  if (film) lines.push(`Charges ${faster(film)} by day`);
  if (effects.spaces) lines.push(`${String(effects.spaces)} more spaces in the hold`);
  if (effects.cell) lines.push(`Stores ${String(effects.cell)} more charge`);
  if (effects.lightMetres) lines.push(`Lights reach ${String(effects.lightMetres)} metres further`);
  if (effects.cutting) lines.push(`Cuts rock ${faster(effects.cutting)}`);
  if (effects.thrust) lines.push(`Jets last ${longer(effects.thrust)}`);
  if (effects.sonarMetres) lines.push(`Shows ${String(effects.sonarMetres)} metres of sea bed`);
  if (effects.scans) lines.push('Lets you scan from the seat');
  if (speed) lines.push(`Moves ${change(speed, 'faster', 'slower')}`);
  if (drain) lines.push(`Motors use ${change(drain, 'more', 'less')} charge`);
  if (noise) lines.push(change(noise, 'louder', 'quieter'));
  if (wear) lines.push(`Takes ${change(wear, 'more', 'less')} damage`);
  return lines;
}

/** What a supply does once it is used. Food and water say nothing where nobody gets hungry. */
export function describeUse(use: NonNullable<ItemDefinition['use']>, needs: boolean): string[] {
  const lines: string[] = [];
  const { breath, mend, warmth, food, water, lure } = use;
  if (breath)
    lines.push(
      breath > 1
        ? `Refills your air ${String(breath)} times over`
        : `Refills ${breath === 1 ? 'all' : share(breath)} of your air`,
    );
  for (const [amount, what] of [
    [needs ? food : 0, 'food'],
    [needs ? water : 0, 'water'],
    [mend, 'health'],
    [warmth, 'warmth'],
  ] as const)
    if (amount) lines.push(`Restores ${amount === 1 ? 'all' : share(amount)} of your ${what}`);
  if (use.charge) lines.push('Recharges tools and vehicles');
  if (use.bellows)
    lines.push(
      `Up to ${share(BREATH)} air every ${String(BEAT)} seconds`,
      `Works down to ${String(SHUT)} metres`,
    );
  if (use.line) lines.push(`Reaches ${String((BELLS - 1) * GAP)} metres`);
  if (lure)
    lines.push(
      `Its ${lure === 'light' ? 'light' : 'sound'} attracts animals`,
      `Reaches ${String(REACH[lure])} metres`,
      `Lasts ${time(RUNS)}`,
    );
  return lines;
}

/** Everything that an item does, one line for each. */
export function itemDoes(kit: Expedition, { equipment, fits, use }: ItemDefinition): string[] {
  if (equipment) return describeEffects(equipment.effects);
  if (fits) return describeModule(fits.effects);
  return use ? describeUse(use, kit.survival.rules.needs) : [];
}

/** What an item is, where it is found and what it does for whoever fits it. */
export function itemWords(kit: Expedition, item: ItemDefinition): Node[] {
  const nodes: Node[] = [
    el('div', 'kit-title', icon(item.icon, item.tint), el('h3', '', item.name)),
    el('p', '', item.description),
  ];
  if (item.source) nodes.push(el('p', 'kit-source', item.source));
  const list = (title: string, lines: string[]) =>
    el(
      'div',
      'kit-effects',
      el('h4', '', title),
      el('ul', '', ...lines.map((line) => el('li', '', line))),
    );
  if (item.fits) {
    const { vehicle, effects } = item.fits;
    const craft = [...kit.vehicles.values()].find((entry) => entry.craft === vehicle);
    nodes.push(list(`Fits a bay · ${craft?.name ?? 'vehicle'}`, describeModule(effects)));
  }
  if (item.use) {
    const lines = itemDoes(kit, item);
    if (lines.length) nodes.push(list('What it does', lines));
  }
  if (!item.equipment) return nodes;
  const { slot, effects } = item.equipment;
  nodes.push(list(`When fitted · ${slotNames[slot]}`, describeEffects(effects)));
  const worn = kit.wornIn(slot);
  if (worn?.equipment && worn.id !== item.id)
    nodes.push(list(`Replaces ${worn.name}`, describeEffects(worn.equipment.effects)));
  return nodes;
}
