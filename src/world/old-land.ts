import type { Vec3 } from '../contracts';
import { mendedRock } from './mended-rock';
import { toMouth } from './sounding/plan';

/**
 * Where the ground is just as it was before the last three regions were made: the first region with
 * the works north of it, and the island of the city. Everything new begins past the edge of these.
 */
const same: readonly (readonly [x0: number, z0: number, x1: number, z1: number])[] = [
  [-350, -250, 126, 336],
  [156, 18, 372, 222],
];
/** Where the far land has sunk since the fourth, and where the sea bed round it has changed with it. */
const sank: readonly (readonly [x0: number, z0: number, x1: number, z1: number])[] = [
  [270, -460, 700, -170],
  [370, 370, 720, 730],
  [-540, 462, -215, 768],
  [-215, 490, 215, 768],
  [-690, 390, -500, 530],
];
/** Where the bed of the sea has changed since the fifth: every drop is a slope now, with crevasses in it. */
const sloped: typeof sank = [
  // The deep of the north, and what goes up from it on both sides.
  [-672, -576, 288, -256],
  [-416, -768, 256, -576],
  [224, -660, 400, -336],
  // The west, from the one end to the other.
  [-768, -480, -672, -256],
  [-768, -256, -416, 384],
  [-480, 192, -384, 420],
  // Between the city and the broken coast.
  [96, 352, 480, 768],
  // Crevasses and holes in the shelf by themselves.
  [-730, -665, -580, -530],
  [-690, 570, -580, 710],
  [-540, 400, -480, 450],
  [-370, -240, -334, -204],
  [435, -180, 535, -110],
  [508, -22, 532, 2],
  [580, -92, 604, -66],
  [672, -94, 696, -70],
];
/** Where a river under the land has been opened since the sixth, and where more rock hangs in the sea. */
const opened: typeof sank = [
  [-90, -132, -58, -100],
  [2, 474, 26, 490],
  [-476, 508, -420, 558],
  [396, 494, 448, 540],
  [182, 558, 226, 598],
  [346, -358, 418, -260],
];
/**
 * Where the sea near the shore goes down sooner since the seventh, with other ground in every place.
 * What stands over the water in here is on the ground that it always was.
 */
const lowered: typeof sank = [
  [-484, -384, 322, -30],
  [-484, -32, -310, 0],
  [-165, -32, 30, 32],
  // Between the shore and the city, and behind it.
  [126, -130, 196, 224],
  [384, -160, 576, 260],
];
/** Where the sea bed was torn between two tiles until the eighth, and one side has come up to the other. */
const mended: typeof sank = [
  [384, 256, 544, 292],
  [-456, 0, -384, 12],
  [-512, 256, -480, 276],
  [-340, -530, -300, -512],
  [224, 496, 256, 512],
];
/** Where beds of rock have come up through the plain south of the city since the ninth. */
const leaning: typeof sank = [[196, 262, 640, 452]];
/** Where the old way in from the sea has a slope of gravel in front of it since the tenth. */
const heaped: typeof sank = [[-146, -124, -92, -56]];
/** And where the edge of the cliff over it is another one, all the way up. */
const brink: typeof sank = [[-131, -100, -98, -66]];
/** Where the ground has gone down a little under the stairs and courts of the city since the eleventh. */
const dressed: typeof sank = [[110, 12, 372, 236]];
/** Where rock came up through a court, and hid the frame of a door, until the twelfth. */
const cleared: typeof sank = [
  [-180, -96, -128, -32],
  [-176, 400, -144, 464],
];
/** Where stone ledges go down into the pit in the bay instead of a slope since the thirteenth. */
const stepped: typeof sank = [[-51, -93, -30, -71]];
/** Where the ground round the hoops has been opened, and the rock over them cut, since the fourteenth. */
const parted: typeof sank = [[-36, 408, 156, 530]];
/**
 * Where the first land has worn since the fifteenth: its cliffs have other beds, there is fallen rock
 * at their feet, and what used to be roads are slopes of it. Only the landing is just as it was.
 */
const worn: typeof sank = [[-448, -118, 156, 430]];
/** Metres under the sea from where nothing of that reaches. */
const WET = -8;
const landing = [-14, 58, 42, 90] as const;
/** Where the last roads of the other regions have come down to slopes and ledges since the sixteenth. */
const strewn: typeof sank = [
  [-6, -262, 74, -218],
  [255, -24, 378, 156],
  [-360, 2, -320, 34],
  [-326, 318, -276, 384],
  [66, 350, 128, 384],
  [-376, 378, 128, 512],
  [-212, 512, -80, 546],
];
/** And the same in the halls far under the land. */
const strewnBelow: typeof sank = [
  [-360, 0, -242, 108],
  [-216, 196, 56, 310],
];
/** Where the bed of the cleft has filled with rubble since the seventeenth, and lies in ledges in the east. */
const silted: typeof sank = [
  [-534, 446, -270, 520],
  [-290, 452, 250, 584],
  [-290, 520, -230, 606],
  [-10, 520, 50, 612],
];
/** And where the cliffs of the city have worn into beds of their own. */
const bedded: typeof sank = [[156, -70, 404, 262]];
/**
 * Where the bed between the shelf and the deep has got ledges, valleys, holes and caves since the
 * eighteenth. Nothing of that comes near the surface.
 */
const ledged: typeof sank = [
  // The north, from the one end to the other, and the river in the north-east.
  [-460, -390, -300, -256],
  [-360, -330, -70, -192],
  [104, -330, 290, -192],
  [224, -450, 410, -314],
  [250, -640, 484, -446],
  // The west, along the old shore.
  [-556, -230, -446, 0],
  [-536, 0, -428, 92],
  [-584, 88, -444, 196],
  [-560, 170, -424, 292],
  // The blocks that slid, in the south-east.
  [198, 386, 290, 452],
  [338, 434, 442, 638],
  // And out on the plains.
  [536, -632, 622, -560],
  [-576, -566, -476, -478],
  [-730, 440, -622, 596],
  [-640, 478, -516, 556],
  [666, -126, 742, -42],
  [670, 322, 758, 410],
];
/** Where the beds of the red country have come to differ since the nineteenth, in all that stands dry. */
const uneven: typeof sank = [[-460, 386, 180, 640]];
/** And what lay against the foot of their cliffs under the sea, with how deep that goes. */
const slumped: typeof sank = [[-160, 464, -56, 484]];
const SLUMPED = -30;
/** Where the bed of the western sea has opened since the twentieth. */
const cleft: typeof sank = [[-640, 128, -512, 256]];
/** Under this it is the halls. */
const HALLS = -150;
/** Metres over the sea from where that does not matter. */
const DRY = 3;
/** Metres round a point that have to be the same too, so that a large home is all on old ground. */
const ROUND = 18;
/** Metres up and down that do. */
const STOREYS = 9;

/** Metres round the two holes in the floor of the trench where it is not as it was. */
const HOLES = 80;

/** Whether the ground round a point is just as it was in a save from this land. */
export function sameLand(land: number, [x, y, z]: Vec3): boolean {
  const touches = (boxes: typeof sank) =>
    boxes.some(
      ([x0, z0, x1, z1]) => x > x0 - ROUND && x < x1 + ROUND && z > z0 - ROUND && z < z1 + ROUND,
    );
  const atLanding = x > landing[0] && x < landing[2] && z > landing[1] && z < landing[3];
  const restored = mendedRock.some(
    ([a, b, c]) => Math.abs(x - a) < ROUND && Math.abs(z - c) < ROUND && Math.abs(y - b) < STOREYS,
  );
  if (restored && !atLanding) return false;
  if (land === 21) return true;
  if (y < DRY && touches(cleft)) return false;
  if (land === 20) return true;
  if ((y > WET && touches(uneven)) || (y > SLUMPED && touches(slumped))) return false;
  if (land === 19) return true;
  if (y < WET && y > HALLS && touches(ledged)) return false;
  if (land === 18) return true;
  if ((y < DRY && touches(silted)) || (y > WET && touches(bedded))) return false;
  if (land === 17) return true;
  if (touches(y < HALLS ? strewnBelow : strewn)) return false;
  if (land === 16) return true;
  if (y > WET && touches(worn) && !atLanding) return false;
  if (land === 15) return true;
  if (touches(parted)) return false;
  if (land === 14) return true;
  if (y < DRY && touches(stepped)) return false;
  if (land === 13) return true;
  if (touches(cleared)) return false;
  if (land === 12) return true;
  if (touches(dressed)) return false;
  if (land === 11) return true;
  if (touches(brink) || (y < DRY && touches(heaped))) return false;
  if (land === 10) return true;
  if (y < DRY && touches(leaning)) return false;
  if (land === 9) return true;
  if (touches(mended)) return false;
  if (land === 8) return true;
  if (y < DRY && touches(lowered)) return false;
  if (land === 7) return true;
  if (touches(opened)) return false;
  if (land === 6) return true;
  if (touches(sloped)) return false;
  if (land === 5) return true;
  if (touches(sank)) return false;
  // The third had all of the rest but the holes. The second was the third without what lies round it.
  if (land === 4) return true;
  if (land === 3) return toMouth(x, z) > HOLES;
  if (land !== 2) return false;
  return same.some(
    ([x0, z0, x1, z1]) => x > x0 + ROUND && x < x1 - ROUND && z > z0 + ROUND && z < z1 - ROUND,
  );
}
