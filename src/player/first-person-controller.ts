import {
  SYSTEM_ORDER,
  type CharacterBody,
  type GameServices,
  type GameSystem,
  type MovementMode,
  type SaveSectionProvider,
} from '../contracts';
import { PITCH_LIMIT, playerMigrations, playerSaveV1, type PlayerSaveV1 } from './player-save';

interface PlayerServices {
  clock: Pick<GameServices['clock'], 'frame' | 'paused'>;
  input: Pick<GameServices['input'], 'lookDelta' | 'isDown' | 'wasPressed'>;
  world: Pick<GameServices['world'], 'spawnPoint' | 'setFocus' | 'heightAt' | 'sampleWater'>;
  physics: Pick<GameServices['physics'], 'createCharacter'>;
  render: Pick<GameServices['render'], 'camera'>;
  bus: Pick<GameServices['bus'], 'emit'>;
}

export interface ControllerOptions {
  /** Radians per pixel. */
  readonly sensitivity?: number;
  readonly invertY?: boolean;
  readonly toggleSprint?: boolean;
  readonly toggleCrouch?: boolean;
}

const STANDING_HEIGHT = 1.8;
const CROUCH_HEIGHT = 1.2;
const STANDING_EYE = 1.62;
const CROUCH_EYE = 1.05;
const GRAVITY = 18;
const JUMP_SPEED = 6;

export class FirstPersonController implements GameSystem {
  readonly id = 'player';
  readonly order = SYSTEM_ORDER.player;
  private services: PlayerServices | null = null;
  private body: CharacterBody | null = null;
  private mode: MovementMode = 'walking';
  private sampledFrame = -1;
  private yaw = 0;
  private pitch = 0;
  private verticalSpeed = 0;
  private jumpBuffer = 0;
  private relocating = false;
  private wantsCrouch = false;
  private crouch = false;
  private sprint = false;
  private eye = STANDING_EYE;
  private previousEye = STANDING_EYE;
  private readonly previous: [number, number, number] = [0, 0, 0];
  private readonly delta: [number, number, number] = [0, 0, 0];

  constructor(private readonly options: ControllerOptions = {}) {}

  init(services: PlayerServices): void {
    if (this.body) throw new Error('Player already active');
    const position = services.world.spawnPoint();
    if (services.world.heightAt(position[0], position[2]) === null)
      throw new Error('Spawn terrain is not loaded');
    this.services = services;
    this.body = services.physics.createCharacter({
      position,
      radius: 0.32,
      height: STANDING_HEIGHT,
      stepHeight: 0.35,
      maxSlope: Math.PI / 4,
    });
    this.mode = 'walking';
    this.yaw = this.pitch = this.verticalSpeed = this.jumpBuffer = 0;
    this.wantsCrouch = this.crouch = this.sprint = false;
    this.eye = this.previousEye = STANDING_EYE;
    this.sampledFrame = -1;
    const [x, y, z] = this.body.position;
    this.previous[0] = x;
    this.previous[1] = y;
    this.previous[2] = z;
    this.placeCamera(services, this.body, 1);
    services.bus.emit('player:spawned', { position: [x, y, z] });
  }

  // Fixed steps precede update, but a high-refresh frame may have no fixed step at all.
  private sample({ clock, input }: PlayerServices): void {
    if (this.sampledFrame === clock.frame) return;
    this.sampledFrame = clock.frame;
    if (clock.paused) {
      this.jumpBuffer = 0;
      return;
    }
    const [dx, dy] = input.lookDelta();
    const sensitivity = this.options.sensitivity ?? 0.002;
    this.yaw = (this.yaw - dx * sensitivity) % (2 * Math.PI);
    const pitch = this.pitch + dy * sensitivity * (this.options.invertY ? 1 : -1);
    this.pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, pitch));
    if (input.wasPressed('jump')) this.jumpBuffer = 0.1;
    this.wantsCrouch = this.options.toggleCrouch
      ? this.wantsCrouch !== input.wasPressed('crouch')
      : input.isDown('crouch');
    this.sprint = this.options.toggleSprint
      ? this.sprint !== input.wasPressed('sprint')
      : input.isDown('sprint');
  }

  /** Keep the old focus from competing with terrain preparation during a load. */
  setRelocating(active: boolean): void {
    this.relocating = active;
    this.jumpBuffer = 0;
  }

  fixedUpdate(dt: number): void {
    const body = this.body;
    const services = this.services;
    if (this.relocating || !body || !services || services.clock.paused) return;
    this.sample(services);
    // Keep intent separate so a blocked stand retries without another tap.
    if (this.crouch !== this.wantsCrouch) {
      const height = this.wantsCrouch ? CROUCH_HEIGHT : STANDING_HEIGHT;
      if (body.trySetHeight?.(height) ?? true) this.crouch = this.wantsCrouch;
    }
    const { input } = services;
    const forward = Number(input.isDown('move_forward')) - Number(input.isDown('move_back'));
    const right = Number(input.isDown('move_right')) - Number(input.isDown('move_left'));
    const running = this.sprint && !this.crouch && (forward !== 0 || right !== 0);
    const speed = this.crouch ? 1.65 : running ? 6 : 3.4;
    const distance = (speed * dt) / (forward && right ? Math.SQRT2 : 1);
    const sin = Math.sin(this.yaw),
      cos = Math.cos(this.yaw);
    this.delta[0] = (right * cos - forward * sin) * distance;
    this.delta[2] = (-forward * cos - right * sin) * distance;

    if (body.grounded && this.jumpBuffer > 0) {
      this.verticalSpeed = JUMP_SPEED;
      this.jumpBuffer = 0;
    }
    this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
    this.verticalSpeed = Math.max(-45, this.verticalSpeed - GRAVITY * dt);
    this.delta[1] = this.verticalSpeed * dt;
    // Some physics implementations update the same feet tuple in place.
    const [x, y, z] = body.position;
    this.previous[0] = x;
    this.previous[1] = y;
    this.previous[2] = z;
    this.previousEye = this.eye;
    const target = this.crouch ? CROUCH_EYE : STANDING_EYE;
    this.eye += Math.max(-4 * dt, Math.min(4 * dt, target - this.eye));

    const result = body.move(this.delta);
    if (result.grounded || (this.delta[1] > 0 && result.applied[1] < this.delta[1] - 0.001))
      this.verticalSpeed = 0;
    const mode = !result.grounded
      ? 'airborne'
      : this.crouch
        ? 'crouching'
        : running
          ? 'running'
          : 'walking';
    if (this.mode !== mode) {
      const previous = this.mode;
      this.mode = mode;
      services.bus.emit('player:movement-mode-changed', { mode, previous });
    }
  }

  update(_dt: number, alpha: number): void {
    if (this.relocating || !this.body || !this.services) return;
    this.sample(this.services);
    this.placeCamera(this.services, this.body, alpha);
  }

  private placeCamera(services: PlayerServices, body: CharacterBody, alpha: number): void {
    const { camera } = services.render;
    const [x, y, z] = body.position;
    const [px, py, pz] = this.previous;
    const eye = this.previousEye + (this.eye - this.previousEye) * alpha;
    camera.position.set(px + (x - px) * alpha, py + (y - py) * alpha + eye, pz + (z - pz) * alpha);
    camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    services.world.setFocus(body.position);
  }

  saveProvider(): SaveSectionProvider<PlayerSaveV1> {
    return {
      key: 'player',
      version: 1,
      migrations: playerMigrations,
      parse: (data) => playerSaveV1.parse(data),
      capture: () => {
        if (!this.body) throw new Error('Player is not active');
        return {
          position: [...this.body.position],
          yaw: this.yaw,
          pitch: this.pitch,
          mode: this.mode,
          crouched: this.crouch,
        };
      },
      restore: (data) => {
        this.restore(playerSaveV1.parse(data));
      },
    };
  }

  private restore(saved: PlayerSaveV1): void {
    const { body, services } = this;
    if (!body || !services) throw new Error('Player is not active');
    const [x, y, z] = saved.position;
    if (services.world.heightAt(x, z) === null) throw new Error('Restore terrain is not loaded');

    // Shrink before entering cover. Test expansion at the destination, never at the old feet.
    if (saved.crouched && body.trySetHeight?.(CROUCH_HEIGHT) === false)
      throw new Error('Cannot restore crouched height');
    const origin = [...body.position] as const;
    body.teleport(saved.position);
    if (!saved.crouched && this.crouch && body.trySetHeight?.(STANDING_HEIGHT) === false) {
      body.teleport(origin);
      throw new Error('Cannot stand at saved position');
    }

    this.previous[0] = x;
    this.previous[1] = y;
    this.previous[2] = z;
    this.yaw = saved.yaw;
    this.pitch = saved.pitch;
    this.mode = saved.mode;
    this.wantsCrouch = this.crouch = saved.crouched;
    this.sprint = saved.mode === 'running' && Boolean(this.options.toggleSprint);
    this.eye = this.previousEye = this.crouch ? CROUCH_EYE : STANDING_EYE;
    this.verticalSpeed = this.jumpBuffer = 0;
    this.sampledFrame = services.clock.frame;
    this.placeCamera(services, body, 1);
  }

  dispose(): void {
    this.relocating = false;
    this.body?.dispose();
    this.body = null;
    this.services = null;
  }
}
