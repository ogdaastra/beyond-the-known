/** index.html looks for this one, too. */
const ASKED = 'beyond-the-known-speed-test';

/** Ask for a speed test in place of the title, the next time that this tab loads the game. */
export function askForSpeedTest(preferences: object): void {
  sessionStorage.setItem(ASKED, JSON.stringify(preferences));
}

export function forgetSpeedTest(): void {
  sessionStorage.removeItem(ASKED);
}

/** The settings to test with, if somebody asked for one. Only once: after that the game is back. */
export function speedTestAsked(): unknown {
  try {
    const asked = sessionStorage.getItem(ASKED);
    forgetSpeedTest();
    return asked === null ? null : (JSON.parse(asked) as unknown);
  } catch {
    return null;
  }
}
