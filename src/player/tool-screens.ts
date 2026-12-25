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
import { SCANNER } from './scanner-parts';

export const LIT = '#7dffe4';
export const DIM = '#2f8f86';
export const FAINT = '#123f44';
export const WARM = '#ffb35c';
export const GLASS = '#04181f';
export const INK = '#e9fffa';
const FONT = 'ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace';

type Draw = (pen: CanvasRenderingContext2D, wide: number, high: number) => void;

/** One small display: a canvas on a face. It is redrawn only when what it says has changed. */
export class Screen {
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

export function write(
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

export const degrees = (value: number) => `${String(Math.round(value)).replace('-', '−')}°`;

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

/** The pane of the scanner: hairlines, one large figure, and the light that has been read so far. */
export function scannerScreen() {
  const { y, z, lean, wide: across, high: up } = SCANNER.pane;
  const screen = new Screen('scanner-display', new PlaneGeometry(across, up), 480, 270);
  screen.mesh.position.set(0, y - 0.0022 * Math.sin(lean), z + 0.0022 * Math.cos(lean));
  screen.mesh.rotation.x = lean;
  return {
    mesh: screen.mesh,
    show(view: ScannerView) {
      const { range, temperature, hour, ready, progress, target, result, beat } = view;
      const metres = range === null ? '--' : range.toFixed(1);
      const mode = result ?? (progress > 0 ? 'scan' : ready ? 'ready' : 'idle');
      const key = [mode, metres, temperature, hour, beat, progress.toFixed(2), target].join('|');
      screen.show(key, (pen, wide, high) => {
        const say = (
          text: string,
          x: number,
          y: number,
          size: number,
          colour: string,
          end = false,
        ) => {
          pen.font = `500 ${String(size)}px Saira, sans-serif`;
          pen.textAlign = end ? 'right' : 'left';
          pen.fillStyle = colour;
          pen.fillText(text, x, y);
        };
        const edge = 26;
        const done = result ? 1 : progress;
        const tone = result === 'known' ? DIM : LIT;
        const words = {
          recorded: 'Recorded',
          known: 'On file',
          scan: 'Reading',
          ready: 'Ready',
          idle: 'Range',
        }[mode];
        say(words, edge, 56, 42, result === 'recorded' ? WARM : mode === 'idle' ? DIM : LIT);
        if (temperature !== null) say(`${degrees(temperature)}C`, wide - edge, 56, 36, DIM, true);

        if (done > 0) {
          // What it reads comes up as rows of dots, in a pattern that belongs to it alone.
          const [columns, rows, pitch] = [36, 7, 12];
          const waves = signature(target ?? 'nothing', 6);
          const [a = 0, b = 0, c = 0, d = 0, e = 0, f = 0] = waves;
          pen.fillStyle = tone;
          pen.beginPath();
          for (let i = 0; i < columns; i++) {
            const read = i / columns <= done;
            for (let j = 0; j < rows; j++) {
              const [u, v] = [i / columns, j / rows - 0.5];
              const high = Math.sin(u * (5 + 9 * a) + b * 6.3 + v * 4 * (c - 0.5));
              const fine = Math.sin(u * (14 + 12 * d) - v * (3 + 5 * e) + f * 6.3);
              const size = read ? Math.max(0.9, 3 + 2 * high + 1.3 * fine) : 0.9;
              const [x, y] = [edge + 4 + i * pitch, 92 + j * pitch];
              pen.moveTo(x + size, y);
              pen.arc(x, y, size, 0, Math.PI * 2);
            }
          }
          pen.fill();
          const figure = result ? '' : `${String(Math.round(progress * 100))}%`;
          say(figure, edge, high - 22, 38, LIT);
        } else {
          say(metres, edge - 4, 172, 118, ready ? INK : LIT);
          const after = edge + pen.measureText(metres).width + 6;
          say('m', after, 172, 46, DIM);
          // A sight that closes up once there is something in it.
          const [x, y] = [wide - 70, 134];
          pen.lineWidth = 4;
          pen.strokeStyle = ready ? LIT : DIM;
          const r = ready ? 27 : 38;
          for (let i = 0; i < 4; i++) {
            const middle = (i / 4) * Math.PI * 2 + Math.PI / 4;
            pen.beginPath();
            pen.arc(x, y, r, middle - 0.5, middle + 0.5);
            pen.stroke();
          }
          if (ready) {
            pen.fillStyle = LIT;
            pen.beginPath();
            pen.arc(x, y, 6, 0, Math.PI * 2);
            pen.fill();
          }
        }
        // A scale along the foot, and on it how far away or how far through.
        const [from, to] = [done > 0 && !result ? 142 : edge, hour ? wide - 146 : wide - edge];
        const share = done > 0 ? done : range === null ? 0 : Math.min(1, range / 10);
        pen.fillStyle = FAINT;
        pen.fillRect(from, high - 36, to - from, 4);
        pen.fillStyle = done > 0 ? tone : DIM;
        pen.fillRect(from, high - 36, (to - from) * share, 4);
        if (progress > 0 && !result) {
          pen.fillStyle = INK;
          pen.fillRect(
            from + (to - from) * share - 2,
            high - 42 - (beat % 2) * 2,
            4,
            16 + (beat % 2) * 4,
          );
        }
        if (hour) say(hour, wide - edge, high - 22, 36, DIM, true);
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
  readonly beat: number;
}

/** The round face of the receiver. The trace is taller and tighter the stronger the signal is. */
export function receiverScope() {
  const screen = new Screen('receiver-display', new CircleGeometry(0.0388, 36), 192, 192);
  screen.mesh.position.set(0, 0.128, -0.0048);
  return {
    mesh: screen.mesh,
    show({ strength, beat }: ScopeView) {
      screen.show([strength?.toFixed(2), beat].join('|'), (pen, wide) => {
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
