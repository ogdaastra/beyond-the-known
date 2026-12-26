import type { EquipmentSlot, ItemDefinition, ItemEffects, VehicleEffects } from '../contracts';
import { el } from './el';
import type { Expedition } from './expedition';
import { icon } from './icons';

export const slotNames: Record<EquipmentSlot, string> = {
  hand: 'Hand',
  head: 'Head',
  body: 'Suit',
  back: 'Back',
  belt: 'Belt',
  feet: 'Feet',
  drive: 'Drive',
};
/** One line per measurable change, in the words the player will feel it in. */
export function describeEffects(effects: ItemEffects): string[] {
  const percent = (value: number) => `${String(Math.round((value - 1) * 100))}%`;
  const lines: string[] = [];
  if (effects.toolTier) lines.push('Breaks hard stone and crystal');
  if (effects.toolTier && effects.toolTier > 1) lines.push('Cuts sealed bays and seams of ore');
  if (effects.sampling) lines.push('Takes samples from living things without hurting them');
  if (effects.containment) lines.push('Lifts what is too hot or too cold to touch');
  if (effects.buildMetres) lines.push(`Builds up to ${String(effects.buildMetres)} metres away`);
  if (effects.gatherSpeed) lines.push(`Gathers ${percent(effects.gatherSpeed)} faster`);
  if (effects.packSlots) lines.push(`${String(effects.packSlots)} more pack spaces`);
  if (effects.airCapacity) lines.push(`Air lasts ${percent(effects.airCapacity)} longer`);
  if (effects.swimSpeed) lines.push(`Swims ${percent(effects.swimSpeed)} faster`);
  if (effects.runSpeed) lines.push(`Runs ${percent(effects.runSpeed)} faster`);
  if (effects.lampMetres) lines.push(`Lights ${String(effects.lampMetres)} metres ahead`);
  if (effects.driveSpeed)
    lines.push(`Pulls you along at ${String(effects.driveSpeed)} metres a second`);
  if (effects.driveSeconds) lines.push(`Runs ${String(effects.driveSeconds)} seconds on a charge`);
  if (effects.cutSeconds) lines.push(`Cuts for ${String(effects.cutSeconds)} seconds on a charge`);
  if (effects.driveHandling && effects.driveHandling > 1)
    lines.push(`Turns and brakes ${percent(effects.driveHandling)} harder`);
  if (effects.insulation && effects.insulation > 1)
    lines.push(`Keeps you warm ${percent(effects.insulation)} longer`);
  if (effects.ratedMetres) lines.push(`Safe ${String(effects.ratedMetres)} metres deeper`);
  if (effects.shielding)
    lines.push(`Turns aside ${String(Math.round(effects.shielding * 100))}% of heat and pressure`);
  if (effects.quiet && effects.quiet < 1)
    lines.push(`Animals notice you ${String(Math.round((1 - effects.quiet) * 100))}% less`);
  if (effects.glideSpeed)
    lines.push(
      `Glides at ${String(effects.glideSpeed)} metres a second. Hold jump in the air to open it`,
    );
  return lines;
}

/** What a module gives a vehicle, and what it costs it. */
export function describeModule(effects: VehicleEffects): string[] {
  const by = (value: number) => `${String(Math.abs(Math.round((value - 1) * 100)))}%`;
  const lines: string[] = [];
  const { speed, drain, noise, wear } = effects;
  const { depthMetres, grip, film } = effects;
  // Anything that adds a metre or two is for wheels, and what they can wade.
  if (depthMetres)
    lines.push(`${depthMetres < 5 ? 'Wades' : 'Safe'} ${String(depthMetres)} metres deeper`);
  if (grip) lines.push(`Holds the ground ${by(grip)} ${grip > 1 ? 'better' : 'worse'}`);
  if (film) lines.push(`Daylight gives ${by(film)} more charge`);
  if (effects.spaces) lines.push(`${String(effects.spaces)} more spaces in the hold`);
  if (effects.cell) lines.push(`Holds ${String(effects.cell)} more charge`);
  if (effects.lightMetres) lines.push(`Lights reach ${String(effects.lightMetres)} metres further`);
  if (effects.cutting) lines.push(`Cuts rock ${by(effects.cutting)} faster`);
  if (effects.thrust) lines.push(`Jets push ${by(effects.thrust)} harder, and last as much longer`);
  if (effects.sonarMetres)
    lines.push(`Draws the sea bed within ${String(effects.sonarMetres)} metres, over and over`);
  if (effects.scans) lines.push('Scans from the seat, as far off as by hand');
  if (speed) lines.push(`${by(speed)} ${speed > 1 ? 'faster' : 'slower'}`);
  if (drain) lines.push(`Motors use ${by(drain)} ${drain > 1 ? 'more' : 'less'} charge`);
  if (noise) lines.push(`${by(noise)} ${noise > 1 ? 'louder' : 'quieter'}`);
  if (wear) lines.push(`Takes ${by(wear)} ${wear > 1 ? 'more' : 'less'} damage`);
  return lines;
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
  if (!item.equipment) return nodes;
  const { slot, effects } = item.equipment;
  nodes.push(list(`When fitted · ${slotNames[slot]}`, describeEffects(effects)));
  const worn = kit.wornIn(slot);
  if (worn?.equipment && worn.id !== item.id)
    nodes.push(list(`Replaces ${worn.name}`, describeEffects(worn.equipment.effects)));
  return nodes;
}
