import {
  SYSTEM_ORDER,
  audioCueId,
  entityId,
  type GameServices,
  type GameSystem,
  type Grasp,
  type Unsubscribe,
  type Vec2,
  type Vec3,
} from '../contracts';
import { facing } from '../core/grasps';
import type { InteractionSystem } from './interaction-system';

const EYE = 1.62;
/** Seconds between two sounds of a moving car. */
const HUM = 2.4;

interface Route {
  readonly id: string;
  readonly name: string;
  readonly foot: Vec3;
  readonly head: Vec3;
  readonly half: Vec2;
  /** Where the lever on the car is, from the middle of its floor. */
  readonly lever: Vec3;
  readonly calls: { readonly foot: Vec3; readonly head: Vec3 };
  /** Which way the rings on those posts face, at the foot and at the head. */
  readonly faces?: readonly [number, number];
  readonly speed: number;
  /** Where it waits before anybody has sent it anywhere. */
  readonly starts: 'foot' | 'head';
  readonly free: () => boolean;
  /** Said by its levers while something holds it. */
  readonly held: string;
  draw(at: Vec3): void;
  floor(at: Vec3, solid: boolean): void;
}

interface Carried {
  readonly feet: Vec3 | null;
  setDown(feet: Vec3, yaw: number, pitch?: number): void;
}
type Services = Pick<GameServices, 'bus' | 'clock' | 'render' | 'physics'>;

/** Slow at both ends. */
const smooth = (t: number) => t * t * (3 - 2 * t);

class Car {
  /** 0 at the foot and 1 at the head. */
  at: number;
  before: number;
  goal: number;
  moving = false;
  /** Where the passenger stands on it, or null. */
  rider: Vec3 | null = null;
  readonly here: [number, number, number] = [0, 0, 0];
  /** The lever goes with the car. The scanner and the hand read these numbers where they are. */
  readonly handle: [number, number, number] = [0, 0, 0];
  readonly drawn: [number, number, number] = [0, 0, 0];
  private readonly length: number;
  hum = 0;

  constructor(readonly route: Route) {
    this.at = this.before = this.goal = Number(route.starts === 'head');
    const { foot, head } = route;
    this.length = Math.hypot(head[0] - foot[0], head[1] - foot[1], head[2] - foot[2]);
    this.locate(this.at, this.here);
    this.follow();
  }
  locate(t: number, into: [number, number, number]) {
    const { foot, head } = this.route;
    const k = smooth(t);
    for (const i of [0, 1, 2] as const) into[i] = foot[i] + (head[i] - foot[i]) * k;
  }
  private follow() {
    for (const i of [0, 1, 2] as const) this.handle[i] = this.here[i] + this.route.lever[i];
  }
  advance(dt: number) {
    this.before = this.at;
    const step = (dt * this.route.speed) / this.length;
    this.at = this.goal > this.at ? Math.min(1, this.at + step) : Math.max(0, this.at - step);
    this.locate(this.at, this.here);
    this.follow();
  }
  /** Straight to one end, with nothing to see. */
  put(end: number) {
    this.at = this.before = this.goal = end;
    this.moving = false;
    this.rider = null;
    this.locate(end, this.here);
    this.follow();
  }
  /** Whether these feet are on its floor, or in the way of it. */
  holds([x, y, z]: Vec3, below = 0.5, above = 1.2): boolean {
    const [cx, cy, cz] = this.here;
    const { half } = this.route;
    return (
      Math.abs(x - cx) < half[0] + 0.05 &&
      Math.abs(z - cz) < half[1] + 0.05 &&
      y > cy - below &&
      y < cy + above
    );
  }
}

/**
 * A fist round the top of a ring on a post, from the side that they stand on. `up` is where that is
 * over the post, and `turn` the way that the ring faces.
 */
const ring = (post: () => Vec3, up: number, turn: number, eye: Vec3): Grasp => ({
  ...{ way: 'grip', thick: 0.016, holds: 0.5 },
  at: (out) => {
    const [x, y, z] = post();
    const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
    const side = (eye[0] - x) * sin + (eye[2] - z) * cos < 0 ? -1 : 1;
    facing([x, y + up, z], [side * sin, 0, side * cos], [cos, 0, -sin], out);
    return true;
  },
});

/** Two cars: one down the well to the water, and one up the face of the crest. */
export class CityLifts implements GameSystem {
  readonly id = 'city-lifts';
  // After the player, who moves the car that they stand on.
  readonly order = SYSTEM_ORDER.player + 1;
  private readonly cars: readonly Car[];
  private readonly cleanup: Unsubscribe[] = [];
  private services: Services | null = null;
  private aboard: Car | null = null;
  private stepped = false;
  private readonly eye: [number, number, number] = [0, 0, 0];
  private gaze = { yaw: 0, pitch: 0 };

  constructor(
    routes: readonly Route[],
    private readonly interactions: Pick<InteractionSystem, 'register' | 'relabel'>,
    private readonly player: Carried,
    private readonly still: () => boolean,
  ) {
    this.cars = routes.map((route) => new Car(route));
  }

  /** The controls move the player with the car for as long as this answers. */
  ride() {
    const car = this.aboard;
    if (!car) return null;
    return {
      step: (dt: number, yaw: number, pitch: number) => {
        this.stepped = true;
        this.gaze.yaw = yaw;
        this.gaze.pitch = pitch;
        car.advance(dt);
        const rider = car.rider ?? [0, 0, 0];
        const [x, y, z] = car.here;
        this.eye[0] = x + rider[0];
        this.eye[1] = y + rider[1] + EYE;
        this.eye[2] = z + rider[2];
        return { eye: this.eye, yaw, pitch, roll: 0, stale: false };
      },
    };
  }

  init(services: Services) {
    if (this.services) throw new Error('Lifts already running');
    this.services = services;
    const { bus } = services;
    for (const car of this.cars) {
      const { route } = car;
      const label = (end: number | null) => () => {
        if (!route.free()) return { text: route.held, blocked: true };
        if (car.moving) return { text: `${route.name} is moving`, blocked: true };
        if (end === null) return { text: car.at > 0.5 ? 'Go down' : 'Go up' };
        return car.at === end
          ? { text: `${route.name} is here`, blocked: true }
          : { text: `Call ${route.name.toLowerCase()}` };
      };
      const lever = entityId(`${route.id}_lever`);
      const foot = entityId(`${route.id}_call_foot`);
      const head = entityId(`${route.id}_call_head`);
      this.cleanup.push(
        this.interactions.register(
          lever,
          'use',
          { position: car.handle, radius: 2.8, aim: 0 },
          label(null),
          (_spot, eye) => ring(() => car.handle, 0.17, Math.PI / 2, eye),
        ),
        ...(
          [
            [foot, route.calls.foot, 0],
            [head, route.calls.head, 1],
          ] as const
        ).map(([id, position, end]) => {
          const post = services.physics.addCollider({
            group: 'static',
            position: [position[0], position[1] + 0.7, position[2]],
            shape: { kind: 'box', halfExtents: [0.3, 0.75, 0.3] },
            userData: id,
          });
          const turn = route.faces?.[end];
          const off = this.interactions.register(id, 'use', undefined, label(end), (_spot, eye) =>
            turn === undefined ? undefined : ring(() => position, 1.46, turn, eye),
          );
          return () => {
            off();
            services.physics.removeCollider(post);
          };
        }),
        bus.on('interaction:performed', ({ target, verb }) => {
          if (verb !== 'use' || car.moving) return;
          if (!route.free()) {
            const at =
              target === lever
                ? car.handle
                : target === foot
                  ? route.calls.foot
                  : target === head && route.calls.head;
            if (at) bus.emit('audio:cue', { cue: audioCueId('held_stone'), position: [...at] });
            return;
          }
          if (target === lever) this.send(car, car.at > 0.5 ? 0 : 1);
          else if (target === foot && car.at !== 0) this.send(car, 0);
          else if (target === head && car.at !== 1) this.send(car, 1);
        }),
      );
    }
    this.cleanup.push(
      bus.on('save:loaded', () => {
        this.settle();
      }),
    );
    this.settle();
  }

  /** Something let it go: it comes away on its own. */
  release(id: string, end: 'foot' | 'head') {
    const car = this.cars.find(({ route }) => route.id === id);
    if (car && !car.moving) this.send(car, Number(end === 'head'));
  }

  private where(): Vec3 {
    return this.player.feet ?? [0, -1000, 0];
  }

  private send(car: Car, end: number) {
    const { services } = this;
    if (!services) return;
    const feet = this.where();
    car.goal = end;
    car.moving = true;
    car.hum = 0;
    if (car.holds(feet)) {
      this.aboard = car;
      car.rider = [
        feet[0] - car.here[0],
        Math.max(0, Math.min(0.2, feet[1] - car.here[1])),
        feet[2] - car.here[2],
      ];
    }
    car.route.floor(car.here, false);
    services.bus.emit('audio:cue', { cue: audioCueId('city_lift_start'), position: [...car.here] });
    this.interactions.relabel();
    if (this.still() && this.aboard !== car) this.arrive(car);
  }

  private arrive(car: Car) {
    const { services } = this;
    if (!services) return;
    const rider = car.rider;
    const carried = this.aboard === car;
    car.put(car.goal);
    if (carried) this.aboard = null;
    car.route.draw(car.here);
    car.route.floor(car.here, true);
    const feet = this.where();
    const [x, y, z] = car.here;
    const { yaw, pitch } = this.gaze;
    if (carried && rider) this.player.setDown([x + rider[0], y + 0.04, z + rider[2]], yaw, pitch);
    // Nobody is left under it.
    else if (car.holds(feet, 2.1, 0.02))
      this.player.setDown([feet[0], y + 0.04, feet[2]], services.render.camera.rotation.y);
    services.bus.emit('audio:cue', { cue: audioCueId('city_lift_stop'), position: [x, y, z] });
    this.interactions.relabel();
  }

  /** After a load. Each is found where it is of most use, and never half way. */
  private settle() {
    this.aboard = null;
    const feet = this.where();
    for (const car of this.cars) {
      const { route } = car;
      const near = ([x, y, z]: Vec3) => Math.hypot(feet[0] - x, (feet[1] - y) * 1.5, feet[2] - z);
      const end = !route.free()
        ? Number(route.starts === 'head')
        : Number(near(route.head) < near(route.foot));
      car.put(end);
      route.draw(car.here);
      route.floor(car.here, true);
      // A save made on the way has nothing under its feet now.
      if (this.between(car, feet)) {
        const [x, y, z] = car.here;
        this.player.setDown([x, y + 0.04, z], this.services?.render.camera.rotation.y ?? 0);
      }
    }
  }
  private between({ route: { foot, head, half } }: Car, [x, y, z]: Vec3): boolean {
    const t = (y - foot[1]) / (head[1] - foot[1]);
    if (t < 0.03 || t > 0.97) return false;
    return (
      Math.abs(x - foot[0] - (head[0] - foot[0]) * t) < half[0] + 0.3 &&
      Math.abs(z - foot[2] - (head[2] - foot[2]) * t) < half[1] + 0.3
    );
  }

  fixedUpdate(dt: number) {
    const { services } = this;
    if (!services || services.clock.paused) return;
    for (const car of this.cars) {
      if (!car.moving) continue;
      // The player's own step has already moved the one that carries them.
      if (this.aboard !== car || !this.stepped) car.advance(dt);
      car.hum -= dt;
      if (car.hum <= 0) {
        car.hum = HUM;
        services.bus.emit('audio:cue', {
          cue: audioCueId('city_lift_run'),
          position: [...car.here],
        });
      }
      if (car.at === car.goal) this.arrive(car);
    }
    this.stepped = false;
  }

  update(_dt: number, alpha: number) {
    for (const car of this.cars) {
      if (!car.moving) continue;
      car.locate(car.before + (car.at - car.before) * alpha, car.drawn);
      car.route.draw(car.drawn);
    }
  }

  dispose() {
    for (const release of this.cleanup.reverse()) release();
    this.cleanup.length = 0;
    this.aboard = null;
    this.services = null;
  }
}
