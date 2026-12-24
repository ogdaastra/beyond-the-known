import {
  AdditiveBlending,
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
  Vector4,
  type Camera,
  type Material,
} from 'three';
import { STRAP } from './arm-model';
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

/** Where the sheet of a picture is this frame, for whoever draws on it. */
export interface Sheet {
  /** In metres. Its own directions are right, down and off the glass, from its upper left corner. */
  readonly width: number;
  readonly height: number;
  /** From those to the clip space of the view, by columns. */
  readonly clip: readonly number[];
}

/** A picture that the bracelet holds in the air over itself. */
export interface Picture {
  /**
   * Its left, right, top and bottom edges in the view, in shares of it from -1 to 1, when it lies
   * across that and not over the wrist. A small window has no room for one over the wrist.
   */
  across(): readonly [number, number, number, number] | null;
  place(sheet: Sheet): void;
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
/** Half of the part of the glass that gives the light. */
const [HALF_WIDE, HALF_HIGH] = [0.03, 0.021];
/**
 * The sheet, parallel to the glass. It hangs `out` over it, and far enough up the arm's other way
 * to leave the glass in view under its lower edge. A narrow window takes some of its width.
 */
const SHEET = { width: 0.372, height: 0.203, up: 0.13, out: 0.05, aspect: 1.62 };
/** Where the unit is on the strap, from the middle of the palm. */
export const UNIT = [-0.0375, 0, (STRAP.from + STRAP.to) / 2000] as const;
const STEPS = 12;
/** Metres from the middle of the wrist to a lit band round it. */
const HOOP = 0.036;
/** How much larger it is than its parts are drawn. */
const SIZE = 1.1;
/** Metres from the eye to the edges of a picture that lies across the view. */
const NEAR = 0.5;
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

/** Four sides of light, from the edges of the glass to the edges of the sheet over it. */
function rays() {
  const at: number[] = [];
  const index: number[] = [];
  for (let side = 0; side < 4; side++)
    for (let i = 0; i <= STEPS; i++) {
      const n = at.length / 3;
      at.push(i / STEPS, 0, side, i / STEPS, 1, side);
      if (i < STEPS) index.push(n, n + 1, n + 2, n + 2, n + 1, n + 3);
    }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(at, 3));
  geometry.setIndex(index);
  const uniforms = {
    /** Lower left, lower right, upper right and upper left, in clip space. */
    corners: { value: [new Vector4(), new Vector4(), new Vector4(), new Vector4()] },
    power: { value: 0 },
    seconds: { value: 0 },
  };
  const material = new ShaderMaterial({
    uniforms,
    transparent: true,
    side: DoubleSide,
    depthWrite: false,
    toneMapped: false,
    blending: AdditiveBlending,
    vertexShader: `
      uniform vec4 corners[4];
      varying vec3 at;
      vec2 edge(float corner) {
        return vec2(corner > 0.5 && corner < 2.5 ? 1.0 : -1.0, corner > 1.5 ? 1.0 : -1.0);
      }
      void main() {
        int side = int(position.z + 0.5);
        int next = side == 3 ? 0 : side + 1;
        at = vec3(position.xy, side == 0 ? 1.0 : 0.0);
        vec2 start = mix(edge(float(side)), edge(float(next)), position.x);
        vec4 glass = projectionMatrix * modelViewMatrix *
          vec4(start * vec2(${String(HALF_WIDE)}, ${String(HALF_HIGH)}), 0.0, 1.0);
        gl_Position = mix(glass, mix(corners[side], corners[next], position.x), position.y);
      }`,
    fragmentShader: `
      uniform float power, seconds;
      varying vec3 at;
      void main() {
        float rays = 0.8 + 0.2 * sin(at.x * 40.0 + sin(at.x * 13.0 + seconds * 0.7) * 2.0);
        float fold = smoothstep(0.03, 0.0, min(at.x, 1.0 - at.x));
        // Nearly white where it leaves the glass, and thin by the time it gets there. The side in
        // front of the glass is thinner again, because the hand is seen through it.
        vec3 tint = mix(vec3(0.8, 1.0, 0.97), vec3(0.2, 0.9, 0.82), smoothstep(0.0, 0.3, at.y));
        float light = mix(0.4, 0.045, pow(at.y, 0.45)) * rays * mix(0.8, 0.28, at.z);
        gl_FragColor = vec4(tint, (light + fold * 0.26 * (1.0 - at.y * 0.55)) * power);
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
  private readonly hoop = new TorusGeometry(HOOP, 0.0012, 5, 40);
  private readonly housing: Mesh;
  private view: BraceletView | null = null;
  private seconds = 0;
  private light = 0;
  private glaring = false;
  private picture: Picture | null = null;
  private readonly unit = new Group();
  private readonly clip = new Matrix4();
  private readonly sheet = new Matrix4();

  constructor(housing: BufferGeometry, material: Material) {
    this.root.name = 'wrist-unit';
    // On the back of the cuff, square to the arm, so that a turned wrist can be read.
    const { unit } = this;
    unit.position.set(...UNIT);
    unit.quaternion.setFromRotationMatrix(
      new Matrix4().makeBasis(new Vector3(0, 0, -1), new Vector3(0, -1, 0), new Vector3(-1, 0, 0)),
    );
    unit.scale.setScalar(SIZE);
    this.housing = new Mesh(housing, material);
    this.face.mesh.position.z = this.beam.mesh.position.z = PROUD;
    unit.add(this.housing, this.face.mesh, this.beam.mesh);
    this.root.add(unit);
    // As it is drawn, and so with the lens and the arm of this very frame.
    this.beam.mesh.onBeforeRender = (_renderer, _scene, camera) => {
      this.stand(camera);
    };
    // A lit band along either edge of the strap.
    const [wide, tall] = STRAP.round;
    for (const z of [STRAP.from + 2, STRAP.to - 2]) {
      const band = new Mesh(this.hoop, this.bands);
      band.scale.set(wide / 1000 / HOOP, tall / 1000 / HOOP, 1);
      band.position.z = z / 1000;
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

  /** `picture` is what it holds in the air, or null when there is nothing. */
  update(dt: number, picture: Picture | null, still: boolean): void {
    const { bands, view } = this;
    const { mesh, uniforms } = this.beam;
    this.picture = picture;
    this.seconds += dt;
    const t = this.seconds;
    this.light +=
      (Number(!!picture) - this.light) * (still ? 1 : 1 - Math.exp(-dt * (picture ? 13 : 24)));
    const glaring = this.light > 0.3;
    if (glaring !== this.glaring) {
      this.glaring = glaring;
      if (glaring) this.face.glare();
      else if (view) this.face.show(view);
    }
    bands.color.copy(ON);
    // A slow beat, about once a second. It has to be noticed, and never to flash.
    if (view?.low) bands.color.lerp(LOW, still ? 1 : 0.55 + 0.45 * Math.sin(t * 7));
    mesh.visible = !!picture;
    uniforms.seconds.value = still ? 0 : t;
    // A lamp with a loose contact: steady, with a dip in it now and then.
    const loose = Math.sin(t * 31) * Math.sin(t * 5.3) * Math.sin(t * 1.7);
    uniforms.power.value = this.light * (still ? 1 : 1 - 0.35 * Math.max(0, loose));
  }

  /** Work out where the sheet is in the view, and tell whoever draws on it. */
  private stand(camera: Camera): void {
    const { picture, clip, sheet, unit } = this;
    if (!picture) return;
    const { corners } = this.beam.uniforms;
    const across = picture.across();
    if (across) {
      const [left, right, top, bottom] = across;
      for (const [i, corner] of corners.value.entries())
        corner.set(i % 3 ? right : left, i < 2 ? bottom : top, 0, 1).multiplyScalar(NEAR);
      return;
    }
    const { elements: lens } = camera.projectionMatrix;
    const aspect = lens[5] / lens[0];
    const { height, up, out } = SHEET;
    const width = SHEET.width * Math.min(1, aspect / SHEET.aspect);
    clip
      .multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      .multiply(unit.matrixWorld)
      .multiply(
        sheet.set(1, 0, 0, -width / 2, 0, -1, 0, up + height / 2, 0, 0, 1, out, 0, 0, 0, 1),
      );
    for (const [i, corner] of corners.value.entries())
      corner.set(i % 3 ? width : 0, i < 2 ? height : 0, 0, 1).applyMatrix4(clip);
    picture.place({ width, height, clip: clip.elements });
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
