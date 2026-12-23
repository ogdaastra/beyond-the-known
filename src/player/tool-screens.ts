import {
  CanvasTexture,
  CircleGeometry,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  type BufferGeometry,
} from 'three';

const LIT = '#7dffe4';
const DIM = '#2f8f86';
const FAINT = '#123f44';
const WARM = '#ffb35c';
const GLASS = '#04181f';
const FONT = 'ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace';

type Draw = (pen: CanvasRenderingContext2D, wide: number, high: number) => void;

/** One small display: a canvas on a face. It is redrawn only when what it says has changed. */
class Screen {
  readonly mesh: Mesh<BufferGeometry, MeshBasicMaterial>;
  private readonly pen: CanvasRenderingContext2D | null;
  private readonly texture: CanvasTexture;
  private said = '';

  constructor(
    name: string,
    face: BufferGeometry,
    private readonly wide: number,
    private readonly high: number,
  ) {
    const canvas = document.createElement('canvas');
    canvas.width = wide;
    canvas.height = high;
    this.pen = canvas.getContext('2d');
    this.texture = new CanvasTexture(canvas);
    this.texture.colorSpace = SRGBColorSpace;
    this.texture.minFilter = LinearFilter;
    this.texture.generateMipmaps = false;
    this.mesh = new Mesh(face, new MeshBasicMaterial({ map: this.texture, toneMapped: false }));
    this.mesh.name = name;
  }

  show(key: string, draw: Draw): void {
    if (key === this.said || !this.pen) return;
    this.said = key;
    const { pen, wide, high } = this;
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.globalAlpha = 1;
    pen.fillStyle = GLASS;
    pen.fillRect(0, 0, wide, high);
    pen.lineCap = 'round';
    pen.textBaseline = 'alphabetic';
    draw(pen, wide, high);
    this.texture.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.texture.dispose();
  }
}

function write(
  pen: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  size: number,
  colour = LIT,
  align: CanvasTextAlign = 'left',
): void {
  pen.font = `700 ${size}px ${FONT}`;
  pen.textAlign = align;
  pen.fillStyle = colour;
  pen.fillText(text, x, y);
}

/** Straight sides, so that a level can be read off at arm's length. */
function level(
  pen: CanvasRenderingContext2D,
  x: number,
  y: number,
  wide: number,
  high: number,
  amount: number,
  colour = LIT,
): void {
  pen.fillStyle = FAINT;
  pen.fillRect(x, y, wide, high);
  pen.fillStyle = colour;
  pen.fillRect(x, y, Math.round(wide * Math.max(0, Math.min(1, amount))), high);
}

const degrees = (value: number) => `${String(Math.round(value)).replace('-', '−')}°`;

/** The same marks every time for the same thing, and different ones for anything else. */
export function signature(id: string, count: number): number[] {
  let seed = 2166136261;
  for (let i = 0; i < id.length; i++) seed = Math.imul(seed ^ id.charCodeAt(i), 16777619);
  const marks: number[] = [];
  for (let i = 0; i < count; i++) {
    seed = Math.imul(seed ^ (seed >>> 15), 2246822519) + 3266489917;
    marks.push(((seed >>> 0) % 1000) / 1000);
  }
  return marks;
}

export interface ScannerView {
  /** Metres to whatever is straight ahead, or null out of range. */
  readonly range: number | null;
  readonly temperature: number | null;
  /** The local time as four digits, or null without a sky to read it from. */
  readonly hour: string | null;
  /** Something that can be recorded is in view. */
  readonly ready: boolean;
  readonly progress: number;
  /** What is being recorded, or has just been. */
  readonly target: string | null;
  readonly result: 'recorded' | 'known' | null;
  /** Counts up while anything on the display is moving. */
  readonly beat: number;
}

export function scannerScreen() {
  const screen = new Screen('scanner-display', new PlaneGeometry(0.1255, 0.0695), 320, 178);
  screen.mesh.position.set(0, 0.121, -0.0105);
  return {
    mesh: screen.mesh,
    show(view: ScannerView) {
      const { range, temperature, hour, ready, progress, target, result, beat } = view;
      const metres = range === null ? '--.-' : range.toFixed(1);
      const mode = result ?? (progress > 0 ? 'scan' : ready ? 'ready' : 'idle');
      const key = [mode, metres, temperature, hour, beat, progress.toFixed(2), target].join('|');
      screen.show(key, (pen, wide, high) => {
        const marks = signature(target ?? 'nothing', 24);
        // The dial on the left, and what it has to say on the right.
        const [cx, cy, r] = [82, 84, 52];
        pen.lineWidth = 7;
        pen.strokeStyle = FAINT;
        pen.beginPath();
        pen.arc(cx, cy, r, 0, Math.PI * 2);
        pen.stroke();
        const done = result ? 1 : progress;
        pen.strokeStyle = result === 'known' ? DIM : LIT;
        if (done > 0) {
          pen.beginPath();
          pen.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * done);
          pen.stroke();
        }
        if (result) {
          pen.lineWidth = 9;
          pen.beginPath();
          pen.moveTo(cx - 20, cy + 2);
          pen.lineTo(cx - 5, cy + 17);
          pen.lineTo(cx + 23, cy - 17);
          pen.stroke();
        } else if (progress > 0) {
          write(pen, String(Math.round(progress * 100)), cx, cy + 14, 38, LIT, 'center');
        } else {
          // A sight that closes up once there is something in it.
          const gap = ready ? 12 : 22;
          pen.lineWidth = 5;
          pen.strokeStyle = ready ? LIT : DIM;
          for (const [sx, sy] of [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1],
          ] as const) {
            pen.beginPath();
            pen.moveTo(cx + sx * gap, cy + sy * (gap - 10));
            pen.lineTo(cx + sx * gap, cy + sy * gap);
            pen.lineTo(cx + sx * (gap - 10), cy + sy * gap);
            pen.stroke();
          }
          if (ready) {
            pen.fillStyle = LIT;
            pen.beginPath();
            pen.arc(cx, cy, 4, 0, Math.PI * 2);
            pen.fill();
          }
        }
        const x = 158;
        const words =
          result === 'recorded'
            ? 'RECORDED'
            : result === 'known'
              ? 'ON FILE'
              : progress > 0
                ? 'READING'
                : ready
                  ? 'READY'
                  : 'RANGE';
        write(pen, words, x, 38, 27, result === 'recorded' ? WARM : ready || done > 0 ? LIT : DIM);
        if (done > 0) {
          // The pattern fills in from the left as it is read.
          const step = (wide - x - 14) / marks.length;
          for (const [i, mark] of marks.entries()) {
            const read = i / marks.length <= done;
            pen.fillStyle = read ? (result === 'known' ? DIM : LIT) : FAINT;
            const tall = read ? 10 + 72 * mark : 8;
            pen.fillRect(x + i * step, 94 - tall / 2, Math.max(2, step - 2), tall);
          }
        } else {
          write(pen, metres, x - 2, 98, 52);
          write(pen, 'M', wide - 12, 98, 22, DIM, 'right');
        }
        pen.fillStyle = FAINT;
        pen.fillRect(0, high - 34, wide, 2);
        if (temperature !== null) write(pen, degrees(temperature) + 'C', 16, high - 9, 21, DIM);
        if (hour) write(pen, hour, wide - 14, high - 9, 21, DIM, 'right');
        // A row of pips that walks along while it is working.
        for (let i = 0; i < 5; i++) {
          pen.fillStyle = progress > 0 && i === beat % 5 ? LIT : FAINT;
          pen.fillRect(wide / 2 - 34 + i * 15, high - 19, 9, 6);
        }
      });
    },
    dispose() {
      screen.dispose();
    },
  };
}

export interface ScopeView {
  /** From 0 to 1, or null with nothing to hear. */
  readonly strength: number | null;
  /** Where it comes from in the camera's space, or null before the set can tell. */
  readonly bearing: { readonly x: number; readonly y: number } | null;
  readonly beat: number;
}

/** The round face of the receiver. The trace is taller and tighter the stronger the signal is. */
export function receiverScope() {
  const screen = new Screen('receiver-display', new CircleGeometry(0.0388, 36), 192, 192);
  screen.mesh.position.set(0, 0.128, -0.0048);
  return {
    mesh: screen.mesh,
    show({ strength, bearing, beat }: ScopeView) {
      const at = bearing ? `${bearing.x.toFixed(2)},${bearing.y.toFixed(2)}` : '';
      screen.show([strength?.toFixed(2), at, beat].join('|'), (pen, wide) => {
        const c = wide / 2;
        pen.strokeStyle = FAINT;
        pen.lineWidth = 2;
        for (const r of [34, 62, 88]) {
          pen.beginPath();
          pen.arc(c, c, r, 0, Math.PI * 2);
          pen.stroke();
        }
        for (let i = 0; i < 24; i++) {
          const turn = (i / 24) * Math.PI * 2;
          const from = i % 6 ? 82 : 74;
          pen.beginPath();
          pen.moveTo(c + Math.cos(turn) * from, c + Math.sin(turn) * from);
          pen.lineTo(c + Math.cos(turn) * 89, c + Math.sin(turn) * 89);
          pen.stroke();
        }
        const loud = strength ?? 0;
        pen.strokeStyle = strength === null ? DIM : LIT;
        pen.lineWidth = 4;
        pen.beginPath();
        for (let x = 14; x <= wide - 14; x += 3) {
          const u = (x - c) / 80;
          const body = Math.max(0, 1 - u * u);
          const wave = Math.sin(u * (7 + 11 * loud) + beat * 0.9) * Math.sin(u * 3.1 + beat * 0.31);
          const y = c + body * wave * (4 + 46 * loud);
          if (x === 14) pen.moveTo(x, y);
          else pen.lineTo(x, y);
        }
        pen.stroke();
        if (bearing) {
          // A wedge on the rim points the way to turn. Dead ahead it closes into a ring.
          const off = Math.hypot(bearing.x, bearing.y);
          pen.strokeStyle = pen.fillStyle = WARM;
          pen.lineWidth = 5;
          if (off < 0.06) {
            pen.beginPath();
            pen.arc(c, c, 24, 0, Math.PI * 2);
            pen.stroke();
          } else {
            const [ux, uy] = [bearing.x / off, -bearing.y / off];
            const tip = 86;
            pen.beginPath();
            pen.moveTo(c + ux * tip, c + uy * tip);
            pen.lineTo(c + ux * (tip - 26) - uy * 14, c + uy * (tip - 26) + ux * 14);
            pen.lineTo(c + ux * (tip - 26) + uy * 14, c + uy * (tip - 26) - ux * 14);
            pen.fill();
          }
        }
        write(
          pen,
          strength === null ? '--' : String(Math.round(loud * 99)).padStart(2, '0'),
          c,
          wide - 28,
          22,
          DIM,
          'center',
        );
      });
    },
    dispose() {
      screen.dispose();
    },
  };
}

export interface WristView {
  readonly wet: boolean;
  readonly depth: number;
  /** The suit's limit in metres, or null when it has none to show. */
  readonly rated: number | null;
  readonly air: number;
  readonly temperature: number | null;
  readonly warmth: number;
  readonly condition: number;
  readonly hour: string | null;
  /** A short warning, in place of the hour. */
  readonly alert: string | null;
}

/** The unit on the left wrist. It has the numbers that matter in the water, or out of it. */
export function wristScreen() {
  const screen = new Screen('wrist-display', new PlaneGeometry(0.064, 0.046), 256, 184);
  return {
    mesh: screen.mesh,
    show(view: WristView) {
      const { wet, depth, rated, air, temperature, warmth, condition, hour, alert } = view;
      const deep = rated !== null && depth > rated;
      const key = [
        wet,
        depth.toFixed(1),
        rated,
        air.toFixed(2),
        temperature,
        warmth.toFixed(2),
        condition.toFixed(2),
        hour,
        alert,
      ].join('|');
      screen.show(key, (pen, wide, high) => {
        const warm = temperature === null ? '--' : degrees(temperature) + 'C';
        if (wet) {
          write(pen, 'DEPTH', 14, 30, 22, DIM);
          write(pen, warm, wide - 12, 30, 22, DIM, 'right');
          write(pen, depth.toFixed(1), 12, 96, 62, deep ? WARM : LIT);
          write(pen, 'M', wide - 14, 96, 28, DIM, 'right');
          write(pen, deep ? 'TOO DEEP' : 'AIR', 14, 134, 24, deep || air < 0.3 ? WARM : LIT);
          write(pen, `${String(Math.ceil(air * 100))}%`, wide - 12, 134, 24, LIT, 'right');
          level(pen, 14, 148, wide - 28, 20, air, air < 0.3 ? WARM : LIT);
          return;
        }
        if (alert) {
          pen.fillStyle = WARM;
          pen.fillRect(0, 0, wide, 40);
          write(pen, alert, wide / 2, 30, 26, GLASS, 'center');
        } else {
          write(pen, 'LOCAL', 14, 30, 22, DIM);
          write(pen, hour ?? '--:--', wide - 12, 30, 26, LIT, 'right');
        }
        write(pen, warm, 12, 98, 56);
        for (const [i, name, amount] of [
          [0, 'BODY', condition],
          [1, 'HEAT', warmth],
        ] as const) {
          const y = high - 58 + i * 28;
          write(pen, name, 14, y + 16, 20, DIM);
          level(pen, 84, y, wide - 98, 18, amount, amount < 0.4 ? WARM : LIT);
        }
      });
    },
    dispose() {
      screen.dispose();
    },
  };
}
