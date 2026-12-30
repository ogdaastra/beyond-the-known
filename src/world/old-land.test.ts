import { expect, it } from 'vitest';
import { sameLand } from './old-land';

it('knows which land has sunk since a save was made', () => {
  // The landing and the open sea behind the city are as they were.
  for (const at of [
    [16, 8, 80],
    [500, 20, 200],
  ] as const)
    expect(sameLand(4, [...at]), at.join()).toBe(true);
  // The islands and the arms are not, nor what stood close by them.
  for (const at of [
    [470, 14, 440],
    [500, 12, -290],
    [-120, 20, 600],
    [-440, 8, 640],
    [-604, 5, 468],
    [262, -20, -300],
  ] as const)
    for (const land of [3, 4]) expect(sameLand(land, [...at]), at.join()).toBe(false);
  expect(sameLand(1, [16, 8, 80])).toBe(false);
});

it('knows where the drops have become slopes since the fifth', () => {
  for (const at of [
    [16, 8, 80],
    [500, 20, 200],
    [600, -20, -300],
    [-120, -20, 640],
  ] as const)
    expect(sameLand(5, [...at]), at.join()).toBe(true);
  for (const at of [
    [-100, -81, -290],
    [-600, -81, 30],
    [300, -81, 600],
    [-352, -30, -222],
  ] as const)
    for (const land of [2, 3, 4, 5]) expect(sameLand(land, [...at]), at.join()).toBe(false);
});

it('knows what has been opened since the sixth', () => {
  for (const at of [
    [16, 8, 80],
    [-600, -81, 30],
    [500, 20, 200],
    [600, -20, -300],
  ] as const)
    expect(sameLand(6, [...at]), at.join()).toBe(true);
  for (const at of [
    [-70, -14, -120],
    [14, -20, 478],
    [-450, -20, 530],
  ] as const)
    for (const land of [2, 4, 5, 6]) expect(sameLand(land, [...at]), at.join()).toBe(false);
});

it('knows where the sea near the shore has been lowered since the seventh', () => {
  for (const at of [
    [16, 8, 80],
    // On dry land, and past everything that has changed.
    [500, 20, 200],
    [-600, -81, 30],
    [80, -12, 650],
    [600, -20, -300],
  ] as const)
    expect(sameLand(7, [...at]), at.join()).toBe(true);
  for (const at of [
    [10, -12, -70],
    [-100, -14, -110],
    [-350, -16, -140],
    [160, -11, 40],
    [450, -15, 120],
    [180, -18, -190],
  ] as const)
    for (const land of [2, 4, 5, 6, 7]) expect(sameLand(land, [...at]), at.join()).toBe(false);
});

it('knows where tears in the bed have been closed since the eighth', () => {
  for (const at of [
    [16, 8, 80],
    [-220, -20, -160],
    [500, 20, 200],
  ] as const)
    expect(sameLand(8, [...at]), at.join()).toBe(true);
  for (const at of [
    [450, -18, 262],
    [-410, -6, 4],
  ] as const)
    for (const land of [2, 5, 7, 8]) expect(sameLand(land, [...at]), at.join()).toBe(false);
});

it('knows where beds of rock have come up since the ninth', () => {
  for (const at of [
    [16, 8, 80],
    [500, 20, 200],
    [450, -18, 230],
  ] as const)
    expect(sameLand(9, [...at]), at.join()).toBe(true);
  for (const land of [3, 6, 8, 9]) expect(sameLand(land, [430, -15, 340])).toBe(false);
});

it('knows where the old way in from the sea has a slope in front of it since the tenth', () => {
  for (const at of [
    [16, 8, 80],
    [500, 20, 200],
    [430, -15, 340],
  ] as const)
    expect(sameLand(10, [...at]), at.join()).toBe(true);
  for (const land of [3, 7, 9, 10]) expect(sameLand(land, [-126, -12, -88])).toBe(false);
});

it('knows where the stairs and courts of the city have been laid anew since the eleventh', () => {
  for (const land of [2, 6, 10, 11]) {
    expect(sameLand(land, [290, 20, 110])).toBe(false);
    expect(sameLand(land, [342, 92, 64])).toBe(false);
    expect(sameLand(land, [16, 8, 80])).toBe(true);
  }
});

it('knows where rock came up through a court and a door until the twelfth', () => {
  for (const land of [7, 11, 12]) {
    expect(sameLand(land, [-150, 12, -40])).toBe(false);
    expect(sameLand(land, [-172, 5, 414])).toBe(false);
    expect(sameLand(land, [16, 8, 80])).toBe(true);
  }
});

it('knows where ledges go down into the pit in the bay since the thirteenth', () => {
  for (const land of [7, 11, 13]) expect(sameLand(land, [-39, -16, -83])).toBe(false);
  for (const at of [
    [16, 8, 80],
    [-39, -16, -20],
  ] as const)
    expect(sameLand(13, [...at]), at.join()).toBe(true);
});

it('knows where the ground round the hoops has been opened since the fourteenth', () => {
  for (const land of [2, 7, 13, 14]) {
    expect(sameLand(land, [54, 46, 442])).toBe(false);
    expect(sameLand(land, [20, 47, 470])).toBe(false);
    expect(sameLand(land, [16, 8, 80])).toBe(true);
  }
  expect(sameLand(14, [-39, -16, -83])).toBe(true);
});

it('knows that the first land has worn since the fifteenth, but not at the landing or in the sea', () => {
  for (const land of [2, 9, 15]) {
    expect(sameLand(land, [60, 20, 210])).toBe(false);
    expect(sameLand(land, [-250, 21, -60])).toBe(false);
    expect(sameLand(land, [16, 8, 80])).toBe(true);
  }
  expect(sameLand(15, [-39, -16, -20])).toBe(true);
});

it('knows where the last roads have come down since the sixteenth, over the halls and in them', () => {
  for (const land of [2, 9, 15, 16]) {
    expect(sameLand(land, [40, 3, -242])).toBe(false);
    expect(sameLand(land, [300, 12, -4])).toBe(false);
    expect(sameLand(land, [-200, 26, 454])).toBe(false);
    expect(sameLand(land, [-262, -210, 10])).toBe(false);
    expect(sameLand(land, [16, 8, 80])).toBe(true);
  }
  expect(sameLand(16, [40, 20, 210])).toBe(true);
  expect(sameLand(16, [40, -240, -242])).toBe(true);
});

it('knows where the cleft has filled and the cliffs of the city have worn since the seventeenth', () => {
  for (const land of [2, 9, 16, 17]) {
    expect(sameLand(land, [-120, -24, 482])).toBe(false);
    expect(sameLand(land, [160, -60, 514])).toBe(false);
    expect(sameLand(land, [376, 40, 110])).toBe(false);
    expect(sameLand(land, [16, 8, 80])).toBe(true);
  }
  // Not in the sea before the city.
  expect(sameLand(17, [240, -20, -40])).toBe(true);
});

it('knows where the bed under the shelf has ledges and caves in it since the eighteenth', () => {
  for (const land of [2, 9, 17, 18]) {
    expect(sameLand(land, [-248, -60, -260])).toBe(false);
    expect(sameLand(land, [-500, -48, -80])).toBe(false);
    expect(sameLand(land, [430, -40, 560])).toBe(false);
    expect(sameLand(land, [16, 8, 80])).toBe(true);
  }
  for (const at of [
    // Over it, on the land and in the shallows before it, and in the halls under it.
    [-200, 4, -260],
    [-220, -20, -160],
    [-500, -190, -80],
    [500, 20, 200],
  ] as const)
    expect(sameLand(18, [...at]), at.join()).toBe(true);
});

it('knows where the beds of the red country have come to differ since the nineteenth', () => {
  for (const land of [2, 9, 18, 19]) {
    expect(sameLand(land, [-90, 60, 414])).toBe(false);
    expect(sameLand(land, [-300, 41, 420])).toBe(false);
    expect(sameLand(land, [-100, -18, 476])).toBe(false);
    expect(sameLand(land, [16, 8, 80])).toBe(true);
  }
  // Not far down in the sea before it, nor in the city and the sea round it.
  for (const at of [
    [-120, -34, 482],
    [-300, -24, 470],
    [300, 30, 200],
    [430, -40, 560],
  ] as const)
    expect(sameLand(19, [...at]), at.join()).toBe(true);
});

it('knows where the bed of the western sea has opened since the twentieth', () => {
  for (const land of [2, 9, 19, 20]) {
    expect(sameLand(land, [-576, -84, 192])).toBe(false);
    expect(sameLand(land, [-560, -70, 230])).toBe(false);
    expect(sameLand(land, [16, 8, 80])).toBe(true);
  }
  // Not on the dry land beside it, nor in the sea on the other side of that.
  for (const at of [
    [-480, 12, 192],
    [-576, -40, 300],
    [-430, -20, -60],
  ] as const)
    expect(sameLand(20, [...at]), at.join()).toBe(true);
});

it('knows where strings and lumps of rock have been mended since the twenty-first', () => {
  for (const land of [2, 9, 20, 21]) {
    expect(sameLand(land, [145, 11, 261])).toBe(false);
    expect(sameLand(land, [16, 8, 80])).toBe(true);
  }
  // Not on the floor under it, nor a little way off.
  for (const at of [
    [145, -4, 261],
    [220, 24, 60],
    [500, 20, 200],
  ] as const)
    expect(sameLand(21, [...at]), at.join()).toBe(true);
});
