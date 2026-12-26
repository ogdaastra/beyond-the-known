import { along, carved, Mason, type CityServices } from '../city/mason';
import { buildCourt, buildVault } from './court';
import { buildDock } from './dock';
import { buildHall } from './hall';
import { buildLoggia } from './loggia';
import { dock, dryChannel, loggia, slab, stepsEast, stepsNorth } from './plan';
import { channel, flags, steps } from './stone';

function buildChannels(m: Mason) {
  const [x, y, z] = slab.at;
  m.mark('basin_dry_channels');
  // North to the edge over the sea, and round to the stair and down beside it to the dock.
  channel(m, [
    [x, y - 0.08, z - slab.r - 0.2],
    [x, y - 0.12, loggia.min[2] + 0.2],
  ]);
  channel(m, dryChannel);
  m.mark(null);
}

/** The steps to the dock, and the floors at their head and at their foot. */
function buildStairEast(m: Mason) {
  steps(m, stepsEast.at, stepsEast.half);
  const beside = (u: number, v: number) => along(dryChannel, u, v)[0] - 0.56;
  const look = { ...flags, size: 1 };
  m.floor([-148, -72.4], [-142, -67.4], 5, beside, look);
  m.floor([-147, -59.4], [-142, -53.4], dock.min[1] + 0.12, beside, look);
}

/** Everything that stands or lies still in the headland. */
export function buildCollar(services: CityServices): () => void {
  const m = new Mason();
  buildCourt(m);
  // Down from the paving of the court.
  steps(m, stepsNorth.at, stepsNorth.half);
  buildHall(m);
  buildChannels(m);
  buildLoggia(m);
  buildStairEast(m);
  buildDock(m);
  buildVault(m);
  return m.build('collar', services, carved());
}
