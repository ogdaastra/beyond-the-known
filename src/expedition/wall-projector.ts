import {
  AdditiveBlending,
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  MathUtils,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Quaternion,
  ShaderMaterial,
  Vector3,
} from 'three';
import { SYSTEM_ORDER, type GameServices, type GameSystem, type Vec3 } from '../contracts';
import { Forge } from './forge';
import type { Frame } from './moving-room';
import type { Sheet } from './standing-sheet';

/** A machine with a projector in its hood: where it stands, and which way its front looks. */
export interface Site {
  /** What it stands in, which may be a vehicle under way. */
  readonly frame: Frame;
  /** The foot of the middle of its front, in there. */
  readonly at: Vec3;
  /** Radians about the upright from +X to where the front looks, in there. */
  readonly angle: number;
  /** Half of its width, in metres. */
  readonly half: number;
  /**
   * The hatches in its front that the projector comes out of, from `at`: how far out their face is,
   * how high their middle is, and how far each is to the side.
   */
  readonly hatch: { readonly face: number; readonly up: number; readonly aside: number };
  /** The side to use, when what is beside it cannot be felt for: 1 is towards its own +Z. */
  readonly side?: 1 | -1;
}

/** Whoever draws on the sheet. */
export interface Canvas {
  place(sheet: Sheet, density: number): void;
}

/** The sheet, in metres: upright, and parallel to the wall that the machine has its back to. */
const SHEET = { width: 1.06, height: 0.78, up: 1.41, out: 0.1, aspect: 1.5 };
/** How much of the height of the view it fills. */
const FILL = 0.76;
/** Metres kept free between the machine, the sheet and the next wall. */
const GAP = 0.06;
/** Metres that it looks for that wall. */
const FEEL = 2.6;
/** Metres that the head waits behind the shut hatch, and that it reaches out past it. */
const HEAD = { in: 0.1, out: 0.21 };
/** Radians that the hatch's flap swings up, hinged along its top. */
const SWING = 2.1;
/** Radians that the eye stands round from the middle of the sheet, on the side of the machine. */
const ASIDE = 0.24;
/** Metres past the middle of the sheet that it looks, back towards the machine. */
const PAST = 0.13;
/** Seconds for the head to come out, and for the eye to go there. */
const [POP, STEP] = [0.7, 0.5];
const STEPS = 10;

const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const solid = ['static'] as const;
const smooth = (t: number) => t * t * (3 - 2 * t);
/** How far through the part of a movement that runs from `from` to `to`. */
const part = (t: number, from: number, to: number) =>
  Math.min(1, Math.max(0, (t - from) / (to - from)));
/** Goes a little too far and comes back, as a thing on a spring does. */
const spring = (t: number) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;

/** Four sides of light from the lens to the edges of the sheet. The places are filled in later. */
function rays() {
  const geometry = new BufferGeometry();
  const at: number[] = [];
  const index: number[] = [];
  for (let side = 0; side < 4; side++)
    for (let i = 0; i <= STEPS; i++) {
      const n = at.length / 2;
      at.push(i / STEPS, 0, i / STEPS, 1);
      if (i < STEPS) index.push(n, n + 1, n + 2, n + 2, n + 1, n + 3);
    }
  geometry.setAttribute('share', new Float32BufferAttribute(at, 2));
  geometry.setAttribute(
    'position',
    new Float32BufferAttribute(new Float32Array(at.length * 1.5), 3),
  );
  geometry.setIndex(index);
  const uniforms = { power: { value: 0 }, seconds: { value: 0 } };
  const material = new ShaderMaterial({
    uniforms,
    transparent: true,
    side: DoubleSide,
    depthWrite: false,
    toneMapped: false,
    blending: AdditiveBlending,
    vertexShader: `
      attribute vec2 share;
      varying vec2 at;
      void main() {
        at = share;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform float power, seconds;
      varying vec2 at;
      void main() {
        float rays = 0.8 + 0.2 * sin(at.x * 40.0 + sin(at.x * 13.0 + seconds * 0.7) * 2.0);
        float fold = smoothstep(0.03, 0.0, min(at.x, 1.0 - at.x));
        vec3 tint = mix(vec3(0.8, 1.0, 0.97), vec3(0.2, 0.9, 0.82), smoothstep(0.0, 0.3, at.y));
        float light = mix(0.42, 0.05, pow(at.y, 0.45)) * rays;
        gl_FragColor = vec4(tint, (light + fold * 0.24 * (1.0 - at.y * 0.55)) * power);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(geometry, material);
  mesh.name = 'wall-rays';
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}

/**
 * The small projector that folds out of a hatch in the hood of a fabricator and stands a sheet of
 * light beside it: the flap swings up, the head slides out on its arm, and then it turns to the
 * sheet. It goes back the same way round. The sheet stays where it is. The player's eyes go to it for as long as it is read, and
 * their feet stay where they were: like the view from outside a craft, only the picture is taken
 * from there.
 */
export class WallProjector implements GameSystem {
  readonly id = 'wall-projector';
  // After the eyes have moved with steps and breath, which nobody wants in what they read.
  readonly order = SYSTEM_ORDER.render - 0.5;
  private services: GameServices | null = null;
  private site: Site | null = null;
  private canvas: Canvas | null = null;
  private side: 1 | -1 = 1;
  /** Metres from the middle of the machine to the middle of the sheet. */
  private middle = 0;
  private wide = SHEET.width;
  /** How far the head is out, and how far the eye has gone, from 0 to 1. */
  private out = 0;
  private gone = 0;
  private seconds = 0;
  private moved = false;

  private readonly root = new Group();
  private readonly head = new Group();
  private readonly stalk = new Group();
  private readonly mouth = new Group();
  private readonly flap = new Group();
  /** Where the head looks once it is clear of the hatch. */
  private readonly facing = new Quaternion();
  private readonly beam = rays();
  private readonly paint = new MeshBasicMaterial({ vertexColors: true });
  private readonly glow = new MeshBasicMaterial({ color: 0xbffff4, toneMapped: false });
  private readonly eye = new Vector3();
  private readonly gaze = new Quaternion();
  private readonly spot = new Vector3();
  private readonly aim = new Vector3();
  private readonly turn = new Quaternion();
  private readonly look = new Matrix4();
  private readonly clip = new Matrix4();
  private readonly sheet = new Matrix4();

  constructor(private readonly still: () => boolean) {}

  /** Puts the camera back. It has to run as well, after the frame is drawn. */
  readonly home: GameSystem = {
    id: 'wall-projector-home',
    order: SYSTEM_ORDER.render + 1,
    update: () => {
      this.restore();
    },
  };

  init(services: GameServices): void {
    this.services = services;
    const { root, head, stalk, mouth, flap, beam, paint } = this;
    root.name = 'wall-projector';
    root.visible = false;
    // The arm slides out along +X. The head hangs on the end of it, and its lens looks along +X too.
    stalk.add(
      new Mesh(
        new Forge(0)
          .box(0x39474f, [0.24, 0.03, 0.045], { at: [-0.12, 0, 0], grain: 0 })
          .box(0x8b979c, [0.2, 0.008, 0.02], { at: [-0.1, 0.018, 0], grain: 0 })
          .build(0.001),
        paint,
      ),
    );
    head.add(
      new Mesh(
        new Forge(0)
          .panel(0xc6c2ac, [0.1, 0.062, 0.084], { grain: 0 }, 0.014)
          .box(0xe8703a, [0.012, 0.064, 0.086], { at: [-0.022, 0, 0], grain: 0 })
          .tube(0x1c2731, 0.029, 0.025, 0.03, 16, {
            at: [0.06, 0, 0],
            turn: [0, 0, -Math.PI / 2],
            grain: 0,
          })
          .build(0.001),
        paint,
      ),
      new Mesh(
        new Forge(0)
          .tube(0xffffff, 0.021, 0.021, 0.006, 16, {
            at: [0.075, 0, 0],
            turn: [0, 0, -Math.PI / 2],
            grain: 0,
          })
          .build(0.001),
        this.glow,
      ),
    );
    stalk.add(head);
    // The dark inside of the hatch, which hides whatever has not come through it yet, and its flap.
    mouth.add(
      new Mesh(
        new Forge(0)
          .box(0x0a1014, [0.002, 0.09, 0.115], { at: [0.0075, 0, 0], grain: 0 })
          .build(0.001),
        paint,
      ),
      flap,
    );
    flap.position.set(0.012, 0.045, 0);
    flap.add(
      new Mesh(
        new Forge(0)
          .box(0xc6c2ac, [0.006, 0.09, 0.115], { at: [0, -0.045, 0], grain: 0 })
          .box(0x7d8a92, [0.003, 0.012, 0.04], { at: [0.004, -0.073, 0], grain: 0 })
          .build(0.001),
        paint,
      ),
    );
    root.add(mouth, stalk, beam.mesh);
    beam.mesh.onBeforeRender = (_renderer, _scene, camera) => {
      // Not for the reflection in the sea, or anything else that looks from somewhere else.
      if (camera === services.render.camera) this.stand();
    };
    services.render.add(root, 'world');
  }

  /** Come out, and hold up a sheet for `canvas`. */
  show(site: Site, canvas: Canvas): void {
    const { services } = this;
    if (!services) return;
    const again = this.site === site && this.out > 0;
    this.site = site;
    this.canvas = canvas;
    if (!again) this.out = 0;
    const { camera } = services.render;
    this.wide = SHEET.width * Math.min(1, camera.aspect / SHEET.aspect);
    this.carry(site);
    this.choose(services, site);
    this.fan();
  }

  /** Back into the hatch. */
  hide(): void {
    this.canvas = null;
  }

  /** The machine that holds up the sheet now. */
  get lit(): boolean {
    return this.canvas !== null;
  }
  /** Which side of the machine the sheet is on for somebody who looks at it. */
  get hand(): 'left' | 'right' {
    return this.side > 0 ? 'left' : 'right';
  }

  /** The group's own +X is out from the front, and its +Z along it. */
  private carry({ frame, at, angle }: Site): void {
    const { root, spot, turn } = this;
    root.position.copy(spot.set(...at).applyQuaternion(frame.turn)).add(frame.position);
    root.quaternion.copy(frame.turn).multiply(turn.setFromAxisAngle(Y, angle));
    root.updateMatrixWorld(true);
  }

  /** The side with the most room, and as far along it as there is any. */
  private choose({ physics }: GameServices, { half, side }: Site): void {
    const { root, spot, aim, wide } = this;
    const room = (way: number) => {
      const from = spot.set(SHEET.out, SHEET.up, 0).applyMatrix4(root.matrixWorld);
      const along = aim.set(0, 0, way).applyQuaternion(root.quaternion);
      const hit = physics.raycast(from.toArray(), along.toArray(), FEEL, solid);
      return hit ? hit.distance : FEEL;
    };
    const free = side ? FEEL : Math.max(room(1), room(-1));
    // With as much room on both, the right hand side as they stand before it.
    this.side = side ?? (room(-1) > free - 0.15 ? -1 : 1);
    this.middle = Math.min(half + GAP + wide / 2, free - GAP - wide / 2);
  }

  private fan(): void {
    const { site, stalk, mouth, beam, middle, side, wide } = this;
    if (!site) return;
    // The hatch on the side of the sheet.
    const { face, up, aside } = site.hatch;
    const perch = aside * side;
    const out = face + HEAD.out;
    mouth.position.set(face, up, perch);
    stalk.position.set(out, up, perch);
    const target = this.aim.set(SHEET.out - out, SHEET.up - up, middle * side - perch);
    this.facing.setFromUnitVectors(X, target.normalize());
    const lens = target.multiplyScalar(0.078).add(stalk.position).clone();
    const corners = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(
      ([z = 0, y = 0]) =>
        new Vector3(SHEET.out, SHEET.up + (y * SHEET.height) / 2, middle * side + (z * wide) / 2),
    );
    const { position } = beam.mesh.geometry.attributes;
    if (!position) return;
    let n = 0;
    for (const [i, from] of corners.entries())
      for (let step = 0; step <= STEPS; step++) {
        const { x, y, z } = this.spot.lerpVectors(from, corners[(i + 1) % 4] ?? from, step / STEPS);
        position.setXYZ(n++, lens.x, lens.y, lens.z);
        position.setXYZ(n++, x, y, z);
      }
    position.needsUpdate = true;
  }

  private restore(): void {
    if (!this.moved || !this.services) return;
    this.moved = false;
    const { camera } = this.services.render;
    camera.position.copy(this.eye);
    camera.quaternion.copy(this.gaze);
    camera.updateMatrixWorld();
  }

  update(dt: number): void {
    const { services, site, root, beam, canvas } = this;
    this.restore();
    if (!services || !site) return;
    const still = this.still();
    const way = canvas ? 1 : -1;
    this.out = MathUtils.clamp(this.out + (still ? way : (way * dt) / POP), 0, 1);
    this.gone = MathUtils.clamp(this.gone + (still ? way : (way * dt) / STEP), 0, 1);
    root.visible = this.out > 0;
    if (!root.visible && this.gone === 0) {
      this.site = null;
      return;
    }
    this.carry(site);
    this.unfold(site);
    this.seconds += dt;
    const t = this.seconds;
    // A lamp with a loose contact: steady, with a dip in it now and then.
    const loose = Math.sin(t * 31) * Math.sin(t * 5.3) * Math.sin(t * 1.7);
    const lamp = canvas && this.out === 1 ? 1 : 0;
    beam.uniforms.power.value = lamp * (still ? 1 : 1 - 0.35 * Math.max(0, loose));
    beam.uniforms.seconds.value = still ? 0 : t;
    this.glow.color.setScalar(lamp ? 1.2 : 0.25);
    this.lean(services);
  }

  /** The flap first, then the arm, and the head turns once it is clear of the hatch. */
  private unfold({ hatch }: Site): void {
    const { out, canvas, head, stalk, flap, facing } = this;
    flap.rotation.z = SWING * smooth(part(out, 0, 0.3));
    const reach = part(out, 0.25, 0.8);
    stalk.position.x =
      hatch.face - HEAD.in + (HEAD.in + HEAD.out) * (canvas ? spring(reach) : smooth(reach));
    head.quaternion.identity().slerp(facing, smooth(part(out, 0.65, 1)));
  }

  /** The eye goes to where the sheet is read best. */
  private lean({ render }: GameServices): void {
    const { camera } = render;
    const { root, spot, aim, turn, look, eye, gaze, side, middle } = this;
    eye.copy(camera.position);
    gaze.copy(camera.quaternion);
    this.moved = true;
    const far = SHEET.height / FILL / 2 / Math.tan(MathUtils.degToRad(camera.fov / 2));
    spot
      .set(
        SHEET.out + far * Math.cos(ASIDE),
        SHEET.up + 0.05,
        side * (middle - far * Math.sin(ASIDE)),
      )
      .applyMatrix4(root.matrixWorld);
    aim.set(SHEET.out, SHEET.up + 0.02, side * (middle - PAST)).applyMatrix4(root.matrixWorld);
    turn.setFromRotationMatrix(look.lookAt(spot, aim, camera.up));
    const t = smooth(this.gone);
    camera.position.lerpVectors(eye, spot, t);
    camera.quaternion.slerpQuaternions(gaze, turn, t);
    camera.updateMatrixWorld();
  }

  /** As it is drawn, and so with the lens of this very frame. */
  private stand(): void {
    const { canvas, services, clip, sheet, root, side, middle, wide } = this;
    if (!canvas || !services || this.out < 1) return;
    const { camera } = services.render;
    // Right, down and towards the reader, from its upper left corner.
    clip
      .multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      .multiply(root.matrixWorld)
      .multiply(
        sheet
          .makeBasis(this.spot.set(0, 0, -1), this.aim.set(0, -1, 0), X)
          .setPosition(SHEET.out, SHEET.up + SHEET.height / 2, middle * side + wide / 2),
      );
    canvas.place({ width: wide, height: SHEET.height, clip: clip.elements }, FILL / SHEET.height);
  }

  dispose(): void {
    this.restore();
    this.services?.render.remove(this.root);
    this.root.traverse((part) => {
      if (part instanceof Mesh) (part.geometry as BufferGeometry).dispose();
    });
    this.beam.mesh.material.dispose();
    this.paint.dispose();
    this.glow.dispose();
    this.services = null;
  }
}
