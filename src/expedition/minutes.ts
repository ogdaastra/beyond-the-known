/** A wait, the way somebody would say it. */
export const minutes = (seconds: number): string => {
  if (seconds < 90) return `${String(Math.max(1, Math.ceil(seconds / 10) * 10))} seconds`;
  return `${String(Math.round(seconds / 60))} minutes`;
};
