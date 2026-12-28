import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Matrix3,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  ShaderMaterial,
  TorusGeometry,
  Vector2,
  Vector3,
  Vector4,
  type Camera,
  type Material,
} from 'three';
import type { LitScreen } from '../contracts';
import { STRAP } from './arm-model';
import { Spring } from './springs';
import { GLASS, Screen, write } from './tool-screens';

/** One ring on the face: what it measures, from 0 to 1, and whether there is too little left. */
export interface Dial {
  readonly name: string;
  readonly level: number;
  readonly low: boolean;
}

/** Where something of theirs is. */
export interface Way {
  readonly name: string;
  readonly metres: number;
  /** Clockwise from straight ahead, in sixteenths of a turn, or that it is right over or under them. */
  readonly turn: number | 'above' | 'below';
}

export interface BraceletView {
  readonly dials: readonly [Dial, Dial];
  /** Three small readings under the rings, from left to right. */
  readonly foot: readonly [string, string, string];
  /** A few words over the rings. */
  readonly alert: string | null;
  /** Shown in the place of the few words, while there are none. */
  readonly way?: Way | null;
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
  /** How far up it the light is that draws it, from 0 to 1, or null when that is not to be seen. */
  readonly sweep: number | null;
  /** Something has just shaken it. */
  readonly shaken: boolean;
}

/** A picture that the bracelet holds in the air over itself. */
export interface Picture {
  /**
   * Its left, right and top edges in the view, and where the light comes in at its foot, in shares of
   * it from -1 to 1, when it lies across that and not over the wrist. A small window has no room for
   * one over the wrist.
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
/** Width and height of the glass itself. */
const [WIDE, HIGH] = [0.064, 0.046];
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
/** Where it is held by its light, over the glass. */
const FOOT = new Vector3(0, 0.012, 0.012);
/** Sheets of light inside the four sides. The last of them is the one that draws the picture. */
const INSIDE = 4;
/** Seconds for that to go down the picture, with the wait before it comes again. */
const [SWEEP, AGAIN] = [4.6, 6.4];
/** Metres a second of a landing that breaks the picture up for a moment. */
const HARD = 3.4;
/** Metres from the middle of the wrist to a lit band round it. */
const HOOP = 0.036;
/** How much larger it is than its parts are drawn. */
const SIZE = 1.1;
/** Metres from the eye to the edges of a picture that lies across the view. */
const NEAR = 0.5;
/** Its light and its words have the colours of the glass that it holds up (src/ui/glass.css). */
const [LIT, INK, DIM, FAINT] = ['#a8dcf6', '#f4fbff', '#6fa9cb', '#173f5e'];
/** Each ring has a colour of its own, and either turns to the last when there is little left. */
const GOLD = '#ffc27a';
const ALARM = '#ff7d55';
const [ON, LOW] = [new Color(LIT), new Color(ALARM)];

/** An arrow, what it points at and how far that is, across the top of the glass. */
function point(pen: CanvasRenderingContext2D, { name, metres, turn }: Way, wide: number): void {
  const far = `${String(metres)} m`;
  write(pen, far, wide - 24, 48, 44, INK, 'right');
  const room = wide - 24 - pen.measureText(far).width - 20 - 82;
  pen.save();
  pen.translate(46, 33);
  pen.rotate(turn === 'above' ? 0 : turn === 'below' ? Math.PI : (turn * Math.PI) / 8);
  pen.fillStyle = INK;
  pen.beginPath();
  if (typeof turn === 'number') {
    pen.moveTo(0, -27);
    pen.lineTo(20, 22);
    pen.lineTo(0, 11);
    pen.lineTo(-20, 22);
  } else {
    // Flat over a bar: this one is not a direction to turn to.
    pen.moveTo(0, -24);
    pen.lineTo(22, 6);
    pen.lineTo(-22, 6);
    pen.rect(-22, 13, 44, 7);
  }
  pen.fill();
  pen.restore();
  const label = name.toUpperCase();
  write(pen, label, 82, 47, 40, LIT);
  const size = Math.min(40, (40 * room) / pen.measureText(label).width);
  if (size === 40) return;
  // A long name is written smaller, and never over how far it is.
  pen.fillStyle = GLASS;
  pen.fillRect(80, 0, wide - 80, 62);
  write(pen, far, wide - 24, 48, 44, INK, 'right');
  write(pen, label, 82, 46, size, LIT);
}

function face() {
  const screen = new Screen('wrist-display', new PlaneGeometry(WIDE, HIGH), 512, 368);
  return {
    mesh: screen.mesh,
    /** All of the glass gives light while it draws in the air. */
    glare() {
      screen.show('glare', (pen, wide, high) => {
        const [x, y] = [wide / 2, high / 2];
        const light = pen.createRadialGradient(x, y, 8, x, y, x);
        light.addColorStop(0, '#f7fcff');
        light.addColorStop(0.25, '#bfe6fa');
        light.addColorStop(1, '#1f6a9c');
        pen.fillStyle = light;
        pen.fillRect(0, 0, wide, high);
      });
    },
    show({ dials, foot, alert, way = null, low: failing }: BraceletView) {
      const key = [
        ...dials.flatMap(({ name, level, low }) => [name, Math.ceil(level * 100), low]),
        ...foot,
        alert,
        failing,
        ...(way ? [way.name, way.metres, way.turn] : []),
      ].join('|');
      screen.show(key, (pen, wide, high) => {
        const [y, r] = alert || way ? [176, 78] : [150, 93];
        if (alert) {
          pen.fillStyle = failing ? ALARM : LIT;
          pen.fillRect(0, 0, wide, 62);
          write(pen, alert, wide / 2, 46, 44, GLASS, 'center');
        } else if (way) point(pen, way, wide);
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

/**
 * Light from the glass to the sheet over it: four sides, from edge to edge, and a few sheets of it
 * between those. One of them goes down the picture, line by line, as the thing that draws it.
 */
function rays() {
  const at: number[] = [];
  const index: number[] = [];
  for (let side = 0; side < 4 + INSIDE; side++)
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
    /** How far up the sheet the light is that draws it, and how bright. */
    sweep: { value: new Vector2(0, 0) },
  };
  const material = new ShaderMaterial({
    uniforms,
    transparent: true,
    side: DoubleSide,
    depthWrite: false,
    toneMapped: false,
    premultipliedAlpha: true,
    vertexShader: `
      uniform vec4 corners[4];
      uniform vec2 sweep;
      varying vec3 at;
      varying float inside;
      vec2 edge(float corner) {
        return vec2(corner > 0.5 && corner < 2.5 ? 1.0 : -1.0, corner > 1.5 ? 1.0 : -1.0);
      }
      void main() {
        int side = int(position.z + 0.5);
        at = vec3(position.xy, side == 0 ? 1.0 : 0.0);
        vec2 start;
        vec4 end;
        if (side < 4) {
          int next = side == 3 ? 0 : side + 1;
          inside = 0.0;
          start = mix(edge(float(side)), edge(float(next)), position.x);
          end = mix(corners[side], corners[next], position.x);
        } else {
          bool draws = side == ${String(3 + INSIDE)};
          float up = draws ? sweep.x : (float(side) - 3.0) / ${INSIDE.toFixed(1)};
          inside = draws ? 1.0 + sweep.y : 1.0;
          start = vec2(position.x, up) * 2.0 - 1.0;
          end = mix(mix(corners[0], corners[1], position.x), mix(corners[3], corners[2], position.x), up);
        }
        vec4 glass = projectionMatrix * modelViewMatrix *
          vec4(start * vec2(${String(HALF_WIDE)}, ${String(HALF_HIGH)}), 0.0, 1.0);
        gl_Position = mix(glass, end, position.y);
      }`,
    fragmentShader: `
      uniform float power, seconds;
      varying vec3 at;
      varying float inside;
      void main() {
        float rays = 0.8 + 0.2 * sin(at.x * 40.0 + sin(at.x * 13.0 + seconds * 0.7) * 2.0);
        float side = min(at.x, 1.0 - at.x);
        // Nearly white where it leaves the glass, and thin by the time it gets there. The side in
        // front of the glass is thinner again, because the hand is seen through it.
        vec3 tint = mix(vec3(0.86, 0.96, 1.0), vec3(0.36, 0.72, 0.95), smoothstep(0.0, 0.3, at.y));
        float fall = pow(at.y, 0.45);
        float light = mix(0.4, 0.07, fall) * rays * mix(0.8, 0.28, at.z) +
          smoothstep(0.03, 0.0, side) * 0.26 * (1.0 - at.y * 0.55);
        // It has no edge up there, and neither has the picture.
        light *= smoothstep(1.0, 0.6, at.y);
        if (inside > 0.5) {
          float draws = inside - 1.0;
          // The sheets inside are threads of light more than they are sheets.
          float threads = pow(0.5 + 0.5 * sin(at.x * 151.0 + sin(at.x * 37.0) * 3.0), 6.0);
          light = mix(0.24, 0.1, fall) * (0.35 + threads) * smoothstep(0.0, 0.08, side);
          light += draws * (0.035 + 0.3 * pow(at.y, 14.0)) * smoothstep(0.0, 0.05, side);
        }
        gl_FragColor = vec4(tint, 1.0);
        #include <colorspace_fragment>
        // It covers a little of what is behind it, or it would turn yellow over bright sand.
        light *= power;
        gl_FragColor = vec4(gl_FragColor.rgb * light, light * 0.6);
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
  /** It was put away, and is on its way back into the glass. */
  private leaving = false;
  /** How far it has come out of there. */
  private readonly open = new Spring();
  private shaken = false;
  private up = 0;
  private sweep: number | null = null;
  private readonly unit = new Group();
  private readonly clip = new Matrix4();
  private readonly sheet = new Matrix4();
  private readonly foot = new Vector3();
  /** What their eyes get of it: the sheet, or the glass while there is none. */
  readonly screen: LitScreen & { up: number; sheet: boolean } = {
    plane: new Matrix3(),
    up: 0,
    sheet: false,
  };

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
    this.face.mesh.onBeforeRender = (_renderer, _scene, camera) => {
      if (this.picture) return;
      this.clip
        .multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
        .multiply(this.face.mesh.matrixWorld)
        .multiply(
          this.sheet.set(WIDE, 0, 0, -WIDE / 2, 0, -HIGH, 0, HIGH / 2, 0, 0, 1, 0, 0, 0, 0, 1),
        );
      this.lies(1, 1);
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

  /**
   * `picture` is what it holds in the air, or null when there is nothing. `landed` is the speed at
   * which its wearer has come down in this frame, and `raise` how far it is up before their eyes.
   */
  update(dt: number, picture: Picture | null, still: boolean, landed = 0, raise = 0): void {
    const { bands, view, open } = this;
    const { mesh, uniforms } = this.beam;
    this.seconds += dt;
    const t = this.seconds;
    // It is thrown up out of the glass, a little too far, and falls back in when it is put away.
    if (picture && (!this.picture || this.leaving)) this.up = 0;
    this.leaving = !picture && !!this.picture && !still;
    if (still) open.set(Number(!!picture));
    else if (picture) open.step(dt, 1, 17, 0.62);
    else open.step(dt, 0, 34);
    if (picture) this.picture = picture;
    else if (!this.leaving || open.value < 0.06) {
      this.picture = null;
      this.leaving = false;
      open.set(0);
    }
    if (this.picture && landed > HARD && !still) this.shaken = true;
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
    mesh.visible = !!this.picture;
    this.screen.sheet = !!this.picture;
    this.screen.up = this.leaving ? 0 : raise;
    uniforms.seconds.value = still ? 0 : t;
    // A lamp with a loose contact: steady, with a dip in it now and then.
    const loose = Math.sin(t * 31) * Math.sin(t * 5.3) * Math.sin(t * 1.7);
    uniforms.power.value = this.light * (still ? 1 : 1 - 0.35 * Math.max(0, loose));
    // Down from its top, and out before it gets to either end.
    this.up += dt;
    const share = (this.up % (SWEEP + AGAIN)) / SWEEP;
    this.sweep = still || this.leaving || share >= 1 ? null : 1 - share;
    uniforms.sweep.value.set(
      this.sweep ?? 0,
      this.sweep === null ? 0 : Math.min(1, 8 * share, 8 * (1 - share)),
    );
  }

  /** Keep where something flat and this large is, that `clip` takes into the view. */
  private lies(wide: number, high: number): void {
    const { elements: e } = this.clip;
    this.screen.plane.set(
      ...([e[0] * wide, e[4] * high, e[12]] as const),
      ...([e[1] * wide, e[5] * high, e[13]] as const),
      ...([e[3] * wide, e[7] * high, e[15]] as const),
    );
  }

  /** Work out where the sheet is in the view, and tell whoever draws on it. */
  private stand(camera: Camera): void {
    const { picture, clip, sheet, unit, leaving, sweep } = this;
    if (!picture) return;
    const { corners } = this.beam.uniforms;
    const across = picture.across();
    if (across) {
      if (leaving) return;
      const [left, right, top, foot] = across;
      for (const [i, corner] of corners.value.entries())
        corner.set(i % 3 ? right : left, foot, 0, 1).multiplyScalar(NEAR);
      this.screen.plane.set(right - left, 0, left, 0, foot - top, top, 0, 0, 1);
      return;
    }
    const { elements: lens } = camera.projectionMatrix;
    const aspect = lens[5] / lens[0];
    const { height, up, out } = SHEET;
    const width = SHEET.width * Math.min(1, aspect / SHEET.aspect);
    const open = Math.max(0.02, this.open.value);
    clip
      .multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      .multiply(unit.matrixWorld)
      // It grows out of the glass, and is as fixed to the arm as the bracelet is.
      .multiply(
        sheet
          .makeScale(open, open, open)
          .setPosition(this.foot.copy(FOOT).multiplyScalar(1 - open)),
      )
      .multiply(
        sheet.set(1, 0, 0, -width / 2, 0, -1, 0, up + height / 2, 0, 0, 1, out, 0, 0, 0, 1),
      );
    for (const [i, corner] of corners.value.entries())
      corner.set(i % 3 ? width : 0, i < 2 ? height : 0, 0, 1).applyMatrix4(clip);
    this.lies(width, height);
    picture.place({
      width,
      height,
      clip: clip.elements,
      sweep,
      shaken: this.shaken,
    });
    this.shaken = false;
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
