/** Letters and digits: when it was taken, and something that no other one has. */
export const pictureName = (now = Date.now(), chance = Math.random()): string =>
  `${now.toString(36)}-${Math.floor(chance * 36 ** 6)
    .toString(36)
    .padStart(6, '0')}`;
/** When a picture was taken, by its name. */
export const pictureTime = (name: string): number => parseInt(name.split('-')[0] ?? '', 36) || 0;
