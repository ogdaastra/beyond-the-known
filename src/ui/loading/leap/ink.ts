/** What everything on the loading screen is drawn with: flat colours and a dark line round them. */

export const INK = '#061c24';
export const TEAL = { light: '#5f97a6', flat: '#3a7286', dark: '#27566a' } as const;
export const CREAM = { flat: '#fdf2dc', dark: '#efd6b3' } as const;
export const CORAL = { light: '#ffd3b4', flat: '#f28d74', dark: '#d96a55' } as const;
export const ORANGE = { flat: '#eda24a', dark: '#a8551f' } as const;

/** Metres. The line round a thing, and how far it is thicker on the side away from the light. */
export const LINE = 0.11;
export const THICK = [0.035, 0.05] as const;

export type Point = readonly [x: number, y: number];
export type Paint = CanvasRenderingContext2D;

/** A closed shape that goes softly through all of the points. */
export function soft(points: readonly Point[]): Path2D {
  const path = new Path2D();
  const at = (i: number) => points[(i + points.length) % points.length] ?? [0, 0];
  path.moveTo(...at(0));
  for (let i = 0; i < points.length; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    path.bezierCurveTo(
      b[0] + (c[0] - a[0]) / 6,
      b[1] + (c[1] - a[1]) / 6,
      c[0] - (d[0] - b[0]) / 6,
      c[1] - (d[1] - b[1]) / 6,
      ...c,
    );
  }
  path.closePath();
  return path;
}

export function round(x: number, y: number, rx: number, ry = rx, turn = 0): Path2D {
  const path = new Path2D();
  path.ellipse(x, y, rx, ry, turn, 0, 2 * Math.PI);
  return path;
}

/** The line first, a little thicker below and to the right, then the shape in it with its shadow. */
export function solid(
  g: Paint,
  shape: Path2D,
  flat: string,
  dark: string,
  shade: Point = [-0.07, -0.08],
  inside?: () => void,
): void {
  g.strokeStyle = g.fillStyle = INK;
  g.lineJoin = 'round';
  g.lineWidth = 2 * LINE;
  g.save();
  g.translate(...THICK);
  g.stroke(shape);
  g.restore();
  g.stroke(shape);
  g.save();
  g.clip(shape);
  g.fillStyle = dark;
  g.fill(shape);
  g.translate(...shade);
  g.fillStyle = flat;
  g.fill(shape);
  g.translate(-shade[0], -shade[1]);
  inside?.();
  g.restore();
}

export function line(g: Paint, points: readonly Point[], width: number, colour = INK): void {
  g.beginPath();
  points.forEach((point, i) => {
    if (i) g.lineTo(...point);
    else g.moveTo(...point);
  });
  g.strokeStyle = colour;
  g.lineWidth = width;
  g.lineCap = g.lineJoin = 'round';
  g.stroke();
}

const parts = (colour: string) =>
  [1, 3, 5].map((at) => Number.parseInt(colour.slice(at, at + 2), 16)) as [number, number, number];

/** A colour between two others, all written as #rrggbb. */
export function mix(from: string, to: string, share: number): string {
  const [a, b] = [parts(from), parts(to)];
  return (
    '#' +
    a
      .map((value, i) => Math.round(value + ((b[i] ?? 0) - value) * share))
      .map((value) => value.toString(16).padStart(2, '0'))
      .join('')
  );
}

/** Always the same number between 0 and 1 for the same number. */
export const chance = (seed: number): number => {
  const value = Math.sin(seed * 127.1 + 11.7) * 43758.5453;
  return value - Math.floor(value);
};
