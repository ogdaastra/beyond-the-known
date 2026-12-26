import { carved, Mason, type CityServices } from '../city/mason';
import { buildLadle } from './ladle';
import { buildLantern } from './lantern';
import type { shelfLight } from './light';
import { buildPile } from './pile';
import { buildRunners } from './runners';
import { buildStones } from './stones';
import { buildWeir } from './weir';

/**
 * The works under water north of the bay: runners that go down from the shelf, a heap of pipes, a
 * dish on the bench, and the wall with the shutter over the drop. `light` is the metal in them.
 */
export function buildShelf(
  services: CityServices,
  light: Pick<ReturnType<typeof shelfLight>, 'metal'>,
): () => void {
  const [m, metal] = [new Mason(), new Mason()];
  const both = (id: string, lay: () => void) => {
    m.mark(id, () => {
      metal.mark(id, lay);
    });
  };
  both('ruins_submerged_ribs', () => {
    buildRunners(m, metal);
  });
  both('ruins_acoustic_flutes', () => {
    buildPile(m);
  });
  both('ruins_deep_signal_clarity', () => {
    buildLadle(m, metal);
  });
  both('ruins_flooded_sluice_gate', () => {
    buildWeir(m, metal);
  });
  buildLantern(m, metal);
  buildStones(m);
  const away = [
    m.build('shelf-stones', services, carved(0x0a2130)),
    metal.build('shelf-metal', services, light.metal),
  ];
  return () => {
    for (const drop of away) drop();
  };
}
