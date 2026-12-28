import { SAVE_FORMAT, type SaveSlotId } from '../contracts';

/** A reason that can be shown to the player as it stands. */
class Refused extends Error {}

/** Read a file as a save for the slot in use, whichever slot it was exported from. */
export function readSaveFile(text: string, slot: SaveSlotId): object {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Refused('The file is damaged or is not a save.');
  }
  if (!data || typeof data !== 'object' || !('format' in data) || data.format !== SAVE_FORMAT)
    throw new Refused('The file is not a save from this game.');
  return { ...data, slot };
}

/** Why a file could not be imported, in words for the player. */
export function whyRefused(error: unknown): string {
  if (error instanceof Refused) return error.message;
  const { name, message } = error instanceof Error ? error : { name: '', message: '' };
  if (name === 'QuotaExceededError') return 'This browser has no room left for it.';
  if (message.includes('newer than this game'))
    return 'The save is from a newer version of the game than this one.';
  if (message.includes('another tab'))
    return 'The game is open in another tab. Close that one, then reload this page.';
  return 'This version of the game cannot read part of the save.';
}
