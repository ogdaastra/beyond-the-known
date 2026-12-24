import { Vector3, type Object3D } from 'three';
import {
  SYSTEM_ORDER,
  type GameServices,
  type GameSystem,
  type MovementMode,
  type Vec3,
} from '../contracts';
import { makeFieldKit } from './field-kit';
import { HandRig, type BodyMotion, type KitSenses, type RigServices } from './hand-rig';

type KitServices = RigServices & {
  render: Pick<GameServices['render'], 'add' | 'remove' | 'camera'>;
};

/** Hand work in progress. `stroke` runs 0 to 1 for each swing or pull. */
export interface HandWork {
  readonly stroke: number | null;
  /** Shown in the right hand in place of the scanner. Null works with a bare glove. */
  readonly tool: Object3D | null;
  /** The tool stays in the hand between jobs, and is held up while it is in use. */
  readonly keep?: 'carried' | 'used' | null;
  /** Held in both hands in the water. Its grips sit 0.15 either side of its origin. */
  readonly drive?: { readonly model: Object3D; readonly load: number } | null;
}

/**
 * Follow the final interpolated eye. No simulation, colliders or camera motion. With `senses` the
 * hands also swim, climb and do small jobs, and the tools have working displays.
 */
export class FirstPersonKit implements GameSystem {
  readonly id = 'first-person-kit';
  readonly order = SYSTEM_ORDER.gameplay + 3;
  private services: KitServices | null = null;
  private kit: ReturnType<typeof makeFieldKit> | null = null;
  private readonly last = new Vector3();
  private readonly carried = new Vector3();
  private phase = 0;
  private pace = 0;
  private raised = 0;
  private reach = 0;
  private tuck = 0;
  private brace = 0;
  private glide = 0;
  private labour = 0;
  private stroke = 0;
  private held: Object3D | null = null;
  private towed = 0;
  private pull = 0;
  private drive: Object3D | null = null;
  private aboard = false;
  /** The picture is not from their own eyes. */
  private away = false;
  private rig: HandRig | null = null;
  private legs = 0;

  constructor(
    private readonly movement: () => MovementMode,
    private readonly reducedMotion: () => boolean,
    private readonly createKit: () => ReturnType<typeof makeFieldKit> = makeFieldKit,
    private readonly bracing: () => boolean = () => false,
    private readonly gliding: () => boolean = () => false,
    private readonly scanInFocus: () => boolean = () => false,
    private readonly work: () => HandWork = () => ({ stroke: null, tool: null }),
    private readonly senses: KitSenses | null = null,
    /** Where their eyes are in a room that is carrying them, as if it stood still, or null. */
    private readonly within: () => Vec3 | null = () => null,
  ) {}

  /** How the body is moving, for the eyes to follow. */
  get motion(): BodyMotion | null {
    return this.rig?.motion ?? null;
  }
  /** The bracelet is up to be read. */
  get glancing(): boolean {
    return !!this.rig?.glancing;
  }
  init(services: KitServices) {
    if (this.kit) throw new Error('Kit already active');
    this.services = services;
    this.kit = this.createKit();
    this.last.copy(services.render.camera.position);
    this.glide = this.towed = this.pull = 0;
    this.phase = this.pace = this.raised = this.reach = this.tuck = this.brace = 0;
    const { root, hands } = this.kit;
    hands.name = 'first-person-hands';
    root.remove(hands);
    services.render.add(root, 'world');
    if (this.senses) this.rig = new HandRig(this.kit, services, this.senses, this.reducedMotion);
    services.render.add(hands, 'viewmodel');
    this.update(0);
  }

  update(dt: number) {
    const s = this.services,
      k = this.kit;
    if (!s || !k) return;
    const {
      clock,
      input,
      render: { camera },
    } = s;
    const { body, left, right, scanner, receiver, leftLeg, rightLeg } = k;
    const mode = this.movement();
    const swimming = mode === 'swimming' || mode === 'diving';
    const climbing = mode === 'climbing';
    // A vehicle has the pilot's hands on its own controls, once they have climbed in.
    const aboard = mode === 'piloting' && !this.rig?.boarding;
    const away = !!this.senses?.outside?.();
    if (aboard !== this.aboard || away !== this.away) {
      this.aboard = aboard;
      this.away = away;
      if (aboard) body.visible = false;
      k.hands.visible = !aboard && !away;
    }
    const still = this.reducedMotion();
    const spread = Math.min(1, camera.aspect / 1.4);
    if (aboard) {
      this.rig?.ride();
      this.rig?.aboard(dt, spread, still);
      return;
    }
    const within = this.within();
    const at = within ? this.carried.fromArray(within) : camera.position;
    const distance = at.distanceTo(this.last);
    this.last.copy(at);
    const moving = distance > 0.0001 && distance < 1 && mode !== 'airborne' && mode !== 'piloting';
    let working: number | null = null;
    let using = false;
    let ready = false;
    if (!clock.paused) {
      const ease = still ? 1 : 1 - Math.exp(-12 * dt);
      // A close stance keeps the tool below the line of sight. A blocked
      // stand keeps the crouched pose until the controller actually rises.
      const targetTuck = climbing ? 1 : mode === 'crouching' ? 0.65 : 0;
      this.glide += (Number(swimming && this.gliding() && moving) - this.glide) * ease;
      this.brace += (Number(swimming && this.bracing()) - this.brace) * ease;
      this.tuck += (targetTuck - this.tuck) * ease;
      this.pace += ((!still && moving ? 1 : 0) - this.pace) * ease;
      if (!still && moving)
        this.phase =
          (this.phase + distance * (swimming ? 2.1 : climbing ? 5.4 : 2.9)) % (Math.PI * 2);
      receiver.visible = input.isDown('use_equipment');
      const { stroke, tool, drive = null, keep = null } = this.work();
      this.labour += (Number(stroke !== null) - this.labour) * (still ? 1 : 1 - Math.exp(-16 * dt));
      if (tool !== this.held) {
        this.held?.removeFromParent();
        this.held = tool;
        if (tool) right.add(tool);
      }
      const used = keep === 'used';
      // It gives way to the scanner for as long as that has something to do.
      const kept = used || (keep === 'carried' && !input.isDown('scan') && !this.scanInFocus());
      const swinging = !!tool && (kept || this.labour > 0.05) && !receiver.visible;
      if (tool) tool.visible = swinging;
      scanner.visible = !receiver.visible && !swinging;
      if (stroke !== null) this.stroke = stroke;
      working = stroke;
      using = receiver.visible || used || input.isDown('scan');
      if (drive && drive.model !== this.drive) {
        this.drive?.removeFromParent();
        this.drive = drive.model;
        k.hands.add(drive.model);
      }
      // Let go with both hands to scan, listen or work, then take hold again.
      const holding = !!drive && swimming && !using && stroke === null;
      this.towed += (Number(holding) - this.towed) * (still ? 1 : 1 - Math.exp(-9 * dt));
      this.pull += ((drive?.load ?? 0) - this.pull) * (still ? 1 : 1 - Math.exp(-7 * dt));
      if (this.towed < 0.01 && !drive) {
        this.drive?.removeFromParent();
        this.drive = null;
      }
      if (this.towed > 0.4) scanner.visible = false;
      // Tip the scanner up on clear focus. Keep a hand free on a climb
      // and leave recording entirely to the normal hold action.
      ready = !climbing && this.scanInFocus();
      const height = using ? 1 : ready ? 0.42 : 0;
      const response = using && !still ? 1 - Math.exp(-24 * dt) : ease;
      this.raised += (height - this.raised) * response;
      this.reach = still
        ? 0
        : input.wasPressed('interact')
          ? 1
          : Math.max(0, this.reach - 3.6 * dt);
    }

    // Travel advances the cycle. Stopping, pushing against a wall or
    // hovering damps it. Keep a firm grip when the player raises a tool.
    const push = Math.sin(this.phase) * this.pace;
    const recovery = Math.cos(this.phase) * this.pace;
    const stride = swimming || climbing ? 0 : push;
    const wave = swimming ? push * (1 - this.glide) : 0;
    const sweep = swimming ? recovery * (1 - this.glide) : 0;
    const pull = climbing ? push : 0;
    const lift = climbing ? recovery : 0;
    const grip = 1 - this.raised;
    const tuck = this.tuck * grip;
    const breath = still || this.rig ? 0 : Math.sin(clock.elapsed * 1.7) * 0.004;
    const active = this.raised;
    left.position.set(
      (-0.32 +
        0.13 * this.glide +
        0.09 * this.reach +
        0.055 * this.tuck +
        0.065 * sweep +
        0.03 * lift) *
        spread,
      -0.28 +
        0.21 * this.brace +
        0.08 * this.glide +
        breath +
        grip * 0.035 * stride +
        0.09 * this.reach +
        (swimming ? 0.065 : climbing ? 0.085 : 0) +
        0.055 * wave +
        0.105 * pull,
      -0.49 -
        0.15 * this.glide -
        0.066 * stride -
        0.1 * this.reach +
        0.045 * this.tuck -
        0.09 * sweep -
        0.048 * lift,
    );
    left.rotation.set(
      0.46 + 0.72 * this.brace + 0.24 * wave + 0.25 * lift,
      -0.34 - 0.24 * sweep,
      -1.38 + 0.94 * this.glide + wave * 0.32 + 0.17 * pull,
    );
    // Carry the wrist lower and farther forward when idle. Keep the
    // original working position and the fitted scanner at full scale.
    right.position.set(
      (0.535 - 0.321 * active - 0.036 * tuck - grip * (0.025 * sweep + 0.025 * lift)) * spread,
      -0.49 +
        grip * (breath - 0.024 * stride) +
        0.287 * active -
        0.014 * tuck -
        grip * (0.033 * wave + 0.06 * pull),
      -0.835 +
        grip * 0.035 * stride +
        0.295 * active +
        0.05 * tuck +
        grip * (0.045 * sweep + 0.025 * lift),
    );
    right.rotation.set(
      0.47 - 0.19 * active - 0.095 * tuck - grip * (0.12 * wave + 0.09 * lift),
      0.35 - 0.12 * active,
      -0.08 + grip * (0.045 * stride - 0.08 * sweep - 0.05 * pull),
    );

    if (this.labour > 0.01) {
      // Wind up slowly, strike fast. Bare hands pull instead of swinging.
      const t = this.stroke;
      const swing = still ? 0.5 : t < 0.55 ? t / 0.55 : 1 - (t - 0.55) / 0.45;
      const arc = swing * swing * (3 - 2 * swing);
      const amount = this.labour;
      if (this.held) {
        right.position.x += (0.12 - right.position.x) * 0.72 * amount;
        right.position.y += amount * (0.2 + 0.2 * arc);
        right.position.z += amount * (0.12 - 0.16 * (1 - arc));
        right.rotation.x += amount * (1.15 * arc - 0.35);
        right.rotation.z += amount * 0.16;
        left.position.y -= 0.05 * amount;
      } else {
        left.position.x += (-0.06 - left.position.x) * 0.8 * amount;
        left.position.y += amount * (0.02 + 0.075 * arc);
        left.position.z -= amount * (0.17 - 0.09 * arc);
        left.rotation.x += amount * (0.12 - 0.42 * arc);
        left.rotation.z += amount * 0.55;
        right.position.y -= 0.06 * amount;
      }
    }

    if (this.drive) {
      const hold = this.towed * this.towed * (3 - 2 * this.towed);
      this.drive.visible = this.towed > 0.02;
      if (this.drive.visible) {
        const sway = still ? 0 : Math.sin(clock.elapsed * 1.3) * 0.006 * (1 - this.pull);
        // The motors draw the arms out straight. At rest it hangs closer and lower.
        const y = -0.3 + 0.045 * this.pull + sway - 0.6 * (1 - hold);
        const z = -0.56 - 0.07 * this.pull;
        const shake = still ? 0 : Math.sin(clock.elapsed * 71) * 0.0012 * this.pull;
        this.drive.position.set(0, y + shake, z);
        this.drive.rotation.set(0.16 - 0.12 * this.pull, 0, sway * 2.4);
        for (const [hand, side] of [
          [left, -1],
          [right, 1],
        ] as const) {
          hand.position.x += (side * 0.165 * spread - hand.position.x) * hold;
          hand.position.y += (y - 0.03 - hand.position.y) * hold;
          hand.position.z += (z + 0.12 - hand.position.z) * hold;
          hand.rotation.x += (0.5 - hand.rotation.x) * hold;
          hand.rotation.y += (side * -0.16 - hand.rotation.y) * hold;
          hand.rotation.z += (side * -0.12 - hand.rotation.z) * hold;
        }
      }
    }

    this.rig?.update({
      dt: clock.paused ? 0 : dt,
      real: dt,
      mode,
      still,
      distance,
      at,
      moving,
      using,
      ready,
      labour: this.labour,
      stroke: working,
      towed: this.towed,
      spread,
      gliding: this.glide > 0.4,
      gait: this.phase,
      pace: swimming || climbing ? 0 : this.pace,
    });

    body.visible = camera.rotation.x < -0.42 && mode !== 'piloting' && k.hands.visible;
    if (!body.visible) return;
    body.position.copy(camera.position);
    body.scale.y = mode === 'crouching' ? 0.64 : 1;
    const trail = this.rig && !still ? Number(swimming) : 0;
    this.legs += (trail - this.legs) * (still ? 1 : 1 - Math.exp(-4 * dt));
    if (this.legs < 0.001) this.legs = 0;
    // In the water the legs trail behind. They push with the arms, and flutter on a glide.
    body.rotation.set(-0.72 * this.legs, camera.rotation.y, 0, 'YXZ');
    const frog = (this.rig?.motion.push ?? 0) * this.legs;
    const flutter = this.legs * (1 - frog) * 0.16 * Math.sin(clock.elapsed * 5.4);
    leftLeg.rotation.set(-0.35 * stride + 0.55 * frog + flutter, 0, -0.42 * frog);
    rightLeg.rotation.set(0.35 * stride + 0.55 * frog - flutter, 0, 0.42 * frog);
  }

  dispose() {
    this.held?.removeFromParent();
    this.drive?.removeFromParent();
    this.held = this.drive = null;
    this.rig?.dispose();
    this.rig = null;
    if (this.kit) {
      this.services?.render.remove(this.kit.hands);
      this.services?.render.remove(this.kit.root);
      // Restore the factory's ownership tree before releasing shared resources.
      this.kit.root.add(this.kit.hands);
      this.kit.dispose();
    }
    this.services = null;
    this.kit = null;
  }
}
