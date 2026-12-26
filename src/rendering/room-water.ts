import {
  BufferGeometry,
  Float32BufferAttribute,
  MathUtils,
  Matrix3,
  Matrix4,
  Mesh,
  NoBlending,
  OrthographicCamera,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  type PerspectiveCamera,
  type Texture,
  type WebGLRenderer,
} from 'three';
import type { RoomWater } from '../contracts';
import { roomWater } from './room-water-shader';

/** Seconds until walls, floor and glass have let go of what was left on them. */
const DRIES = 3.2;
const SHRINKS = 2.6;
const RUN_OFF = 1.2;
/** Metres in a second at which it is as wild as it gets. */
const WILD = 0.8;

const { abs, exp, max, min, sign } = Math;

/** What has been drawn of a frame: sharp, with its distances, and in softer and softer copies. */
export interface Drawn {
  readonly sharp: Texture;
  readonly distances: Texture | null;
  readonly soft: Texture;
}

/**
 * Water in a small room round the player, on its way in or out. It is laid over the finished picture,
 * and only for as long as there is any: a copy of the whole picture is too dear for every day.
 */
export function createRoomWater() {
  const uniforms = {
    sharp: { value: null as Texture | null },
    soft: { value: null as Texture | null },
    distances: { value: null as Texture | null },
    turn: { value: new Matrix3() },
    inRoom: { value: new Matrix3() },
    eyeInRoom: { value: new Vector3() },
    halves: { value: new Vector3(1, 1, 1) },
    wide: { value: new Vector2(1, 1) },
    lens: { value: new Vector2(0.01, 3) },
    drain: { value: new Vector2() },
    over: { value: 0 },
    rush: { value: 0 },
    murk: { value: 0 },
    wetness: { value: 0 },
    sheet: { value: 0 },
    puddles: { value: 0 },
    seconds: { value: 0 },
    moves: { value: 1 },
  };
  const material = new ShaderMaterial({
    ...roomWater,
    uniforms,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    blending: NoBlending,
  });
  const triangle = new BufferGeometry().setAttribute(
    'position',
    new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3),
  );
  const mesh = new Mesh(triangle, material);
  mesh.frustumCulled = false;
  const scene = new Scene();
  scene.add(mesh);
  const flat = new OrthographicCamera();
  const inverse = new Matrix4();
  const corner = new Vector3();
  let room: RoomWater | null = null;
  /** Where the water stood when it was last looked at, over the floor. */
  let stood: number | null = null;
  let under = false;
  /** Seconds since the last of it left the floor. */
  let empty = Infinity;

  const forget = () => {
    stood = null;
    under = false;
    empty = Infinity;
    uniforms.rush.value = uniforms.wetness.value = uniforms.sheet.value = 0;
  };
  return {
    scene,
    camera: flat,
    /** Where it stands now, once a frame. Null when the player is in no such room. */
    set(next: RoomWater | null) {
      if (!next || (room && room.id !== next.id)) forget();
      room = next;
    },
    /** Time goes by for it. `still` keeps its surface flat and leaves out everything that runs. */
    advance(dt: number, eye: Vector3, still: boolean) {
      if (!room || dt <= 0) return;
      const { level, floor } = room;
      const height = max(0, level - floor);
      const pace = stood === null ? 0 : (stood - height) / dt;
      stood = height;
      const { rush, wetness, sheet, seconds, murk, puddles, moves } = uniforms;
      const target = sign(pace) * min(1, abs(pace) / WILD);
      // It takes a moment to get going, and slops about for a while after.
      rush.value +=
        (target - rush.value) * (1 - exp(-dt * (abs(target) > abs(rush.value) ? 7 : 2.2)));
      if (abs(rush.value) < 0.002) rush.value = 0;
      moves.value = Number(!still);
      seconds.value = (seconds.value + dt) % 600;
      murk.value = room.murk;
      if (height > 0.004) {
        empty = 0;
        // Walls are only wet where it has been.
        wetness.value = pace > 0.02 ? 1 : max(0, wetness.value - dt / DRIES);
      } else {
        empty += dt;
        wetness.value = max(0, wetness.value - dt / DRIES);
      }
      puddles.value = min(1.2, empty / SHRINKS);
      const below = height > 0 && eye.y < level;
      if (under && !below && room.bare) sheet.value = 1;
      else sheet.value = max(0, sheet.value - dt / RUN_OFF);
      if (still || below) sheet.value = 0;
      under = below;
    },
    /** Whether there is anything of it to be seen. */
    get shows(): boolean {
      if (!room) return false;
      if (stood) return room.murk > 0.004;
      return empty < SHRINKS || uniforms.wetness.value > 0.004 || uniforms.sheet.value > 0.004;
    },
    /** Get it ready to be drawn over what has been drawn already. `held` drew the last of that. */
    prepare(drawn: Drawn, eye: PerspectiveCamera, held: PerspectiveCamera) {
      if (!room) return;
      const { matrixWorld, projectionMatrix } = eye;
      const at = corner.setFromMatrixPosition(matrixWorld);
      uniforms.sharp.value = drawn.sharp;
      uniforms.soft.value = drawn.soft;
      uniforms.distances.value = drawn.distances;
      uniforms.turn.value.setFromMatrix4(matrixWorld);
      uniforms.wide.value.set(1 / projectionMatrix.elements[0], 1 / projectionMatrix.elements[5]);
      uniforms.lens.value.set(held.near, held.far);
      uniforms.inRoom.value.setFromMatrix4(room.walls);
      inverse.copy(room.walls).invert();
      const { elements: e } = inverse;
      uniforms.halves.value.set(
        Math.hypot(e[0], e[1], e[2]),
        Math.hypot(e[4], e[5], e[6]),
        Math.hypot(e[8], e[9], e[10]),
      );
      // A film a few millimetres deep is left on the floor, for the puddles.
      const film = uniforms.puddles.value < 1 ? 0.012 : 0;
      // Up against the ceiling it has no surface, and no wave of it may hang down from there.
      const top = room.floor + 2 * uniforms.halves.value.y;
      const full = 0.1 * MathUtils.smoothstep(room.level, top - 0.1, top);
      uniforms.over.value = at.y - max(room.level + full, room.floor + film);
      uniforms.drain.value.set(room.drain[0], room.drain[1]);
      uniforms.eyeInRoom.value.copy(at).applyMatrix4(room.walls);
    },
    compile(renderer: WebGLRenderer) {
      renderer.compile(scene, flat);
    },
    dispose() {
      triangle.dispose();
      material.dispose();
    },
  };
}
