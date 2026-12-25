/**
 * Where the moving and lit parts of the scanner sit on its model, in metres round the grip. The
 * model is made from the same numbers in tools/asset-pipeline/scanner.ts.
 */
export const SCANNER = {
  /** Height of the line that the body, the head and the light all lie on. */
  axis: 0.078,
  /** The glass at the front that the light comes out of. */
  lens: -0.232,
  /** The pane over the hand. It leans back so that it faces the eyes. */
  pane: { y: 0.123, z: -0.016, lean: -0.42, wide: 0.106, high: 0.058 },
  /** A row of lamps let into the top of the body, from the front to the back. */
  lamps: { from: -0.142, to: -0.068, count: 6 },
  /**
   * The window that runs over the head from side to side, with lights behind it. Half of its width
   * and height, how square it is, and how many lights there are.
   */
  window: { z: -0.2005, rx: 0.0445, ry: 0.0285, square: 3.4, count: 19 },
} as const;

/** The top of its body at that point along it, and how that falls away towards the front. */
export const SPINE = 0.045;
export const spine = (z: number): number => SCANNER.axis + 0.0225 + (z + 0.062) * SPINE;

/** A point on a rounded section, from its middle. The angle starts at the right and goes up. */
export function rounded(
  angle: number,
  rx: number,
  ry: number,
  square: number,
): readonly [x: number, y: number] {
  const bent = (n: number) => (Math.abs(n) < 1e-9 ? 0 : Math.sign(n) * Math.abs(n) ** (2 / square));
  return [rx * bent(Math.cos(angle)), ry * bent(Math.sin(angle))];
}

/** Where each of the lights in the window is, the same way apart, and how it is turned there. */
export function windowLights(): readonly (readonly [x: number, y: number, turn: number])[] {
  const { rx, ry, square, count } = SCANNER.window;
  const steps = 400;
  const path = Array.from({ length: steps + 1 }, (_, i) =>
    rounded((i / steps) * Math.PI, rx, ry, square),
  );
  const found: [number, number, number][] = [];
  const gap = (i: number) => {
    const [[ax, ay], [bx, by]] = [path[i] ?? [0, 0], path[i + 1] ?? [0, 0]];
    return { ax, ay, long: Math.hypot(bx - ax, by - ay), turn: Math.atan2(by - ay, bx - ax) };
  };
  let whole = 0;
  for (let i = 0; i < steps; i++) whole += gap(i).long;
  let gone = 0;
  for (let i = 0; i < steps; i++) {
    const { ax, ay, long, turn } = gap(i);
    gone += long;
    if (gone >= ((found.length + 0.5) / count) * whole) found.push([ax, ay, turn]);
  }
  return found;
}
