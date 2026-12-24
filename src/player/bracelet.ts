import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  ShaderMaterial,
  TorusGeometry,
  Vector3,
  type Material,
} from 'three';
import { DIM, FAINT, GLASS, INK, LIT, Screen, write } from './tool-screens';

/** One ring on the face: what it measures, from 0 to 1, and whether there is too little left. */
export interface Dial {
  readonly name: string;
  readonly level: number;
  readonly low: boolean;
}

export interface BraceletView {
  readonly dials: readonly [Dial, Dial];
  /** Three small readings under the rings, from left to right. */
  readonly foot: readonly [string, string, string];
  /** A few words over the rings. */
  readonly alert: string | null;
  /** Something is running low. The bracelet itself then says so, and not only its face. */
  readonly low: boolean;
}

/** Where a picture stands in the view, in shares of it from -1 to 1. */
export interface Projection {
  readonly left: number;
  readonly right: number;
  readonly bottom: number;
}

/** Notices a level on its way down past a mark, once for each, until it has really recovered. */
export class Fall {
  private from = 1;
  constructor(private readonly marks: readonly number[]) {}

  passed(level: number): boolean {
    if (level >= 1 || level > this.from + 0.2) this.from = level;
    if (!this.marks.some((mark) => this.from > mark && level <= mark)) return false;
    this.from = level;
    return true;
  }
  /** Take a level as it is, without noticing it. */
  settle(level: number): void {
    this.from = level;
  }
}

/** Metres from the middle of the unit to its glass. */
const PROUD = 0.0077;
/** Half of the line on the glass that the rays start from. */
const HALF = 0.023;
const RAYS = 36;
/** Each ring has a colour of its own, and either turns to the last when there is little left. */
const GOLD = '#ffc27a';
const ALARM = '#ff7d55';
const [ON, LOW] = [new Color(LIT), new Color(ALARM)];

function face() {
  const screen = new Screen('wrist-display', new PlaneGeometry(0.064, 0.046), 512, 368);
  return {
    mesh: screen.mesh,
    /** All of the glass gives light while it draws in the air. */
    glare() {
      screen.show('glare', (pen, wide, high) => {
        const [x, y] = [wide / 2, high / 2];
        const light = pen.createRadialGradient(x, y, 8, x, y, x);
        light.addColorStop(0, '#f4fffd');
        light.addColorStop(0.25, '#9dfff0');
        light.addColorStop(1, '#0d6f6c');
        pen.fillStyle = light;
        pen.fillRect(0, 0, wide, high);
      });
    },
    show({ dials, foot, alert, low: failing }: BraceletView) {
      const key = [
        ...dials.flatMap(({ name, level, low }) => [name, Math.ceil(level * 100), low]),
        ...foot,
        alert,
        failing,
      ].join('|');
      screen.show(key, (pen, wide, high) => {
        const [y, r] = alert ? [176, 78] : [150, 93];
        if (alert) {
          pen.fillStyle = failing ? ALARM : LIT;
          pen.fillRect(0, 0, wide, 62);
          write(pen, alert, wide / 2, 46, 44, GLASS, 'center');
        }
        for (const [i, { name, level, low }] of dials.entries()) {
          const x = wide * (i ? 0.74 : 0.26);
          const colour = low ? ALARM : i ? GOLD : LIT;
          const share = Math.max(0, Math.min(1, level));
          pen.lineWidth = 22;
          pen.strokeStyle = FAINT;
          pen.beginPath();
          pen.arc(x, y, r, 0, Math.PI * 2);
          pen.stroke();
          pen.strokeStyle = colour;
          pen.beginPath();
          pen.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * share);
          if (share > 0) pen.stroke();
          write(pen, String(Math.ceil(share * 100)), x, y + 25, 70, low ? ALARM : INK, 'center');
          write(pen, name, x, y + r + 48, 31, colour, 'center');
        }
        pen.fillStyle = FAINT;
        pen.fillRect(20, high - 54, wide - 40, 3);
        write(pen, foot[0], 24, high - 16, 28, DIM);
        write(pen, foot[1], wide / 2, high - 16, 28, DIM, 'center');
        write(pen, foot[2], wide - 24, high - 16, 28, DIM, 'right');
      });
    },
    dispose() {
      screen.dispose();
    },
  };
}

/** Rays from the glass up to the foot of a picture that stands in the view. */
function rays() {
  const across: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= RAYS; i++) {
    const u = (i / RAYS) * 2 - 1;
    across.push(u, 0, 0, u, 1, 0);
    if (i < RAYS) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(across, 3));
  geometry.setIndex(index);
  const uniforms = {
    foot: { value: new Vector3(-0.5, 0.5, 0) },
    power: { value: 0 },
    seconds: { value: 0 },
  };
  const material = new ShaderMaterial({
    uniforms,
    transparent: true,
    side: DoubleSide,
    depthWrite: false,
    toneMapped: false,
    // One end is on the glass. The other is a place in the picture, whatever lens it is seen with.
    vertexShader: `
      uniform vec3 foot;
      varying vec2 at;
      void main() {
        at = position.xy;
        vec4 glass = projectionMatrix * modelViewMatrix * vec4(position.x * ${String(HALF)}, 0.0, 0.0, 1.0);
        vec4 air = projectionMatrix * vec4(0.0, 0.0, -0.5, 1.0);
        air.xy = vec2(mix(foot.x, foot.y, position.x * 0.5 + 0.5), foot.z) * air.w;
        gl_Position = mix(glass, air, position.y);
      }`,
    fragmentShader: `
      uniform float power, seconds;
      varying vec2 at;
      void main() {
        float rays = 0.55 + 0.45 * sin(at.x * 47.0 + sin(at.x * 19.0 + seconds * 0.7) * 2.0);
        float edge = 1.0 - smoothstep(0.75, 1.0, abs(at.x));
        // Nearly white where it leaves the glass, and thin by the time it gets there.
        vec3 tint = mix(vec3(0.8, 1.0, 0.97), vec3(0.16, 0.86, 0.78), smoothstep(0.0, 0.35, at.y));
        gl_FragColor = vec4(tint, edge * rays * mix(0.9, 0.12, pow(at.y, 0.6)) * power);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(geometry, material);
  mesh.name = 'wrist-rays';
  mesh.frustumCulled = false;
  mesh.visible = false;
  return { mesh, uniforms };
}

/**
 * The unit on the left wrist, and all that there is of a display while the game is played. It is
 * read off its glass, or it stands a picture in the air over it.
 */
export class Bracelet {
  /** Fixed to the glove. */
  readonly root = new Group();
  private readonly face = face();
  private readonly beam = rays();
  private readonly bands = new MeshBasicMaterial({ color: ON, toneMapped: false });
  private readonly hoop = new TorusGeometry(0.0525, 0.0021, 6, 40);
  private readonly housing: Mesh;
  private view: BraceletView | null = null;
  private seconds = 0;
  private light = 0;
  private glaring = false;

  constructor(housing: BufferGeometry, material: Material) {
    this.root.name = 'wrist-unit';
    // On the back of the cuff, square to the arm, so that a turned wrist can be read.
    const unit = new Group();
    unit.position.set(-0.066, 0, 0.098);
    unit.quaternion.setFromRotationMatrix(
      new Matrix4().makeBasis(new Vector3(0, 0, -1), new Vector3(0, -1, 0), new Vector3(-1, 0, 0)),
    );
    unit.scale.setScalar(1.3);
    this.housing = new Mesh(housing, material);
    this.face.mesh.position.z = this.beam.mesh.position.z = PROUD;
    unit.add(this.housing, this.face.mesh, this.beam.mesh);
    this.root.add(unit);
    // Two lit bands in the grooves of the cuff, which is a little taller than it is wide.
    for (const z of [0.0875, 0.1385]) {
      const band = new Mesh(this.hoop, this.bands);
      band.scale.y = 1.05;
      band.position.z = z;
      this.root.add(band);
    }
  }

  /** How strongly it lights up what is round it, from 0 to 1. */
  get glow(): number {
    return this.light;
  }

  show(view: BraceletView): void {
    this.view = view;
    if (!this.glaring) this.face.show(view);
  }

  /** `foot` is where the picture over it stands, or null when there is none. */
  update(dt: number, foot: Projection | null, still: boolean): void {
    const { bands, view } = this;
    const { mesh, uniforms } = this.beam;
    this.seconds += dt;
    const t = this.seconds;
    this.light +=
      (Number(!!foot) - this.light) * (still ? 1 : 1 - Math.exp(-dt * (foot ? 13 : 24)));
    const glaring = this.light > 0.3;
    if (glaring !== this.glaring) {
      this.glaring = glaring;
      if (glaring) this.face.glare();
      else if (view) this.face.show(view);
    }
    bands.color.copy(ON);
    // A slow beat, about once a second. It has to be noticed, and never to flash.
    if (view?.low) bands.color.lerp(LOW, still ? 1 : 0.55 + 0.45 * Math.sin(t * 7));
    mesh.visible = !!foot && this.light > 0.02;
    if (!foot || !mesh.visible) return;
    uniforms.foot.value.set(foot.left, foot.right, foot.bottom);
    uniforms.seconds.value = still ? 0 : t;
    // A lamp with a loose contact: steady, with a dip in it now and then.
    const loose = Math.sin(t * 31) * Math.sin(t * 5.3) * Math.sin(t * 1.7);
    uniforms.power.value = this.light * (still ? 1 : 1 - 0.35 * Math.max(0, loose));
  }

  dispose(): void {
    this.root.removeFromParent();
    this.housing.geometry.dispose();
    this.hoop.dispose();
    this.bands.dispose();
    this.face.dispose();
    this.beam.mesh.geometry.dispose();
    this.beam.mesh.material.dispose();
  }
}
