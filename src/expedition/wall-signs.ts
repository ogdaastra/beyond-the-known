import {
  CanvasTexture,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  SRGBColorSpace,
} from 'three';
import { shelfSigns, type ShelfSign } from './shelf-signs';

export interface Sign {
  readonly name: string;
  readonly sign: ShelfSign;
  /** Something behind it can be made now. */
  readonly ready: boolean;
}

/** Metres: one pad, what is between two of them and round them all, and the line for a name. */
const [PAD, GAP, EDGE, LINE] = [0.135, 0.016, 0.026, 0.056];
/** Pixels for a metre. They are seen from a step or two away. */
const DENSE = 1000;
const FONT = '600 34px Saira, "Segoe UI", system-ui, sans-serif';
/** Shares of the way that the light comes on, and a sign comes up, in a second. */
const [LIGHT, RISE] = [7, 12];

/**
 * The groups of a machine, as signs of light that hang beside it for as long as somebody stands
 * there. They are a part of the world: hands and walls pass in front of them. Whichever is looked
 * at comes up and says its name.
 */
export class WallSigns {
  readonly mesh: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private readonly canvas = document.createElement('canvas');
  private readonly texture = new CanvasTexture(this.canvas);
  private signs: readonly Sign[] = [];
  private readonly columns = 2;
  private pointed: number | null = null;
  /** How far each of them has come up. */
  private readonly up: number[] = [];
  private stale = true;
  private readonly shapes = new Map<ShelfSign, Path2D>();

  constructor() {
    this.texture.colorSpace = SRGBColorSpace;
    this.texture.minFilter = LinearFilter;
    this.texture.generateMipmaps = false;
    this.mesh = new Mesh(
      new PlaneGeometry(1, 1).rotateY(Math.PI / 2),
      new MeshBasicMaterial({
        map: this.texture,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    this.mesh.name = 'wall-signs';
    this.mesh.visible = false;
  }

  /** In metres. */
  get size(): { readonly width: number; readonly height: number } {
    const { columns, signs } = this;
    const along = (count: number) => 2 * EDGE + count * PAD + (count - 1) * GAP;
    return { width: along(columns), height: along(Math.ceil(signs.length / columns) || 1) + LINE };
  }

  show(signs: readonly Sign[]): void {
    const same = signs.length === this.signs.length;
    if (
      same &&
      signs.every(({ name, ready }, i) => {
        const was = this.signs[i];
        return was?.name === name && was.ready === ready;
      })
    )
      return;
    this.signs = signs;
    this.up.length = 0;
    this.up.push(...signs.map(() => 0));
    const { width, height } = this.size;
    this.canvas.width = Math.round(width * DENSE);
    this.canvas.height = Math.round(height * DENSE);
    // Its size is another now, and the one on the graphics card stays as it was made.
    this.texture.dispose();
    this.mesh.scale.set(1, height, width);
    this.stale = true;
    void document.fonts.load(FONT).then(() => {
      this.stale = true;
    });
  }

  /** Which one is there, by shares from the upper left corner. -1 between them, null beside it. */
  at(across: number, down: number): number | null {
    const { width, height } = this.size;
    const [x, y] = [across * width - EDGE, down * height - EDGE];
    if (x < -EDGE || y < -EDGE || x > width - EDGE || y > height - EDGE) return null;
    const [column, row] = [x, y].map((v) => Math.floor((v + GAP / 2) / (PAD + GAP)));
    if (column === undefined || row === undefined || column < 0 || column >= this.columns)
      return -1;
    const at = row * this.columns + column;
    return row >= 0 && at < this.signs.length ? at : -1;
  }

  point(at: number | null): void {
    this.pointed = at;
  }

  update(dt: number, on: boolean): void {
    const { mesh, up, pointed } = this;
    const { material } = mesh;
    const goal = on ? 1 : 0;
    material.opacity += (goal - material.opacity) * Math.min(1, dt * LIGHT * (on ? 1 : 2.5));
    if (Math.abs(goal - material.opacity) < 0.01) material.opacity = goal;
    mesh.visible = material.opacity > 0;
    if (!mesh.visible) return;
    for (const [i, was] of up.entries()) {
      const to = i === pointed ? 1 : 0;
      if (was === to) continue;
      const next = was + (to - was) * Math.min(1, dt * RISE);
      up[i] = Math.abs(to - next) < 0.02 ? to : next;
      this.stale = true;
    }
    if (this.stale) this.draw();
  }

  private shape(name: ShelfSign): Path2D {
    let shape = this.shapes.get(name);
    if (!shape) this.shapes.set(name, (shape = new Path2D(shelfSigns[name])));
    return shape;
  }

  private draw(): void {
    const pen = this.canvas.getContext('2d');
    if (!pen) return;
    this.stale = false;
    const { width: wide, height: high } = this.canvas;
    const cut = 26;
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.clearRect(0, 0, wide, high);
    pen.lineCap = pen.lineJoin = 'round';
    pen.beginPath();
    for (const [x, y] of [
      [cut, 2],
      [wide - 2, 2],
      [wide - 2, high - cut],
      [wide - cut, high - 2],
      [2, high - 2],
      [2, cut],
    ] as const)
      pen.lineTo(x, y);
    pen.closePath();
    const glass = pen.createLinearGradient(0, 0, 0, high);
    glass.addColorStop(0, 'rgba(4, 30, 40, 0.8)');
    glass.addColorStop(1, 'rgba(12, 62, 70, 0.84)');
    pen.fillStyle = glass;
    pen.fill();
    pen.strokeStyle = 'rgba(125, 251, 230, 0.55)';
    pen.lineWidth = 2.5;
    pen.stroke();
    for (const [i, one] of this.signs.entries()) this.pad(pen, one, i, this.up[i] ?? 0);
    const at = this.pointed ?? -1;
    const name = this.signs[at]?.name ?? '';
    pen.font = FONT;
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    pen.fillStyle = '#eafffb';
    pen.globalAlpha = this.up[at] ?? 0;
    pen.fillText(name, wide / 2, high - (LINE * DENSE) / 2 - 8, wide - 40);
    pen.globalAlpha = 1;
    this.texture.needsUpdate = true;
  }

  private pad(pen: CanvasRenderingContext2D, { sign, ready }: Sign, i: number, up: number): void {
    const size = PAD * DENSE;
    const place = (n: number) => (EDGE + n * (PAD + GAP) + PAD / 2) * DENSE;
    pen.save();
    pen.translate(place(i % this.columns), place(Math.floor(i / this.columns)));
    const half = (size / 2) * (1 + 0.05 * up);
    const pad = pen.createLinearGradient(0, -half, 0, half);
    pad.addColorStop(0, `rgba(125, 251, 230, ${String(0.05 + 0.2 * up)})`);
    pad.addColorStop(1, `rgba(125, 251, 230, ${String(0.2 + 0.32 * up)})`);
    pen.fillStyle = pad;
    pen.fillRect(-half, -half, half * 2, half * 2);
    if (up) {
      pen.strokeStyle = `rgba(200, 255, 246, ${String(0.85 * up)})`;
      pen.lineWidth = 3;
      pen.strokeRect(-half, -half, half * 2, half * 2);
    }
    if (ready) {
      pen.fillStyle = '#86f3c8';
      pen.beginPath();
      pen.arc(half - 15, -half + 15, 7, 0, Math.PI * 2);
      pen.fill();
    }
    const scale = (size * (0.66 + 0.08 * up)) / 24;
    pen.scale(scale, scale);
    pen.translate(-12, -12);
    pen.strokeStyle = up > 0.5 ? '#eafffb' : '#7dfbe6';
    pen.lineWidth = 1.35;
    pen.stroke(this.shape(sign));
    pen.restore();
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.texture.dispose();
  }
}
