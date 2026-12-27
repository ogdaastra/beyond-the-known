import {
  AdditiveBlending,
  IcosahedronGeometry,
  Mesh,
  MeshBasicMaterial,
  type Vector3,
} from 'three';
import { audioCueId, type AudioHandle, type GameServices } from '../contracts';
import { Chips } from './chips';

const flame = ['cut_flame', 'cut_arc'].map(audioCueId);
const boil = [...flame, audioCueId('cut_boil')];
/** Seconds that the flame takes to go out. */
const DIES = 0.22;
/** Hertz. The sea takes the edge off it. */
const DULL = 3400;
/** Whether it has been put into words. */
let told = false;

/** The point of blue-white light where a cutter meets its work, what flies off it, and its sound. */
export class CuttingArc {
  private readonly glow: Mesh<IcosahedronGeometry, MeshBasicMaterial>;
  private readonly core: Mesh<IcosahedronGeometry, MeshBasicMaterial>;
  private readonly sparks: Chips;

  private burning = false;
  private sounds: AudioHandle[] = [];
  private readonly render: GameServices['render'];
  private readonly off: () => void;

  constructor(private readonly services: GameServices) {
    const render = (this.render = services.render);
    // A menu stops the work without another frame of it.
    this.off = services.bus.on('engine:paused', ({ paused }) => {
      if (paused) this.quiet();
    });
    this.sparks = new Chips(render, 'spark');
    this.glow = new Mesh(
      new IcosahedronGeometry(0.075, 2),
      new MeshBasicMaterial({
        color: 0x5fb4ff,
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    );
    this.core = new Mesh(new IcosahedronGeometry(0.02, 1), new MeshBasicMaterial());
    this.core.material.color.setRGB(5, 6, 7);
    this.glow.name = 'cutting-arc';
    this.glow.visible = false;
    this.glow.add(this.core);
    render.add(this.glow, 'effects');
  }

  hide(): void {
    this.glow.visible = false;
  }

  /** Burn here for this frame. */
  burn(at: Vector3, still: boolean): void {
    this.glow.position.copy(at);
    this.glow.visible = true;
    if (!still) this.glow.scale.setScalar(0.7 + 0.6 * Math.random());
  }

  spit({ x, y, z }: Vector3, wet: boolean): void {
    this.sparks.burst([x, y, z], 0xff8f3a, 5, wet, true);
  }

  update(dt: number): void {
    this.sparks.update(dt);
    if (!this.glow.visible) this.quiet();
    else if (!this.burning) this.roar();
  }

  private roar(): void {
    this.burning = true;
    const { audio, bus, world } = this.services;
    bus.emit('player:cutting', { burning: true });
    const { x, y, z } = this.glow.position;
    const position = [x, y, z] as const;
    const wet = world.sampleWater(position).submerged;
    const place = { position, ...(wet && { dull: DULL }) };
    audio.play(audioCueId(told ? 'cut_strike_on' : 'cut_strike'), place);
    told = true;
    this.sounds = (wet ? boil : flame).flatMap(
      (cue) => audio.play(cue, { ...place, loop: true }) ?? [],
    );
  }

  private quiet(): void {
    if (this.burning) this.services.bus.emit('player:cutting', { burning: false });
    this.burning = false;
    for (const sound of this.sounds.splice(0)) sound.stop(DIES);
  }

  dispose(): void {
    this.quiet();
    this.off();
    this.render.remove(this.glow);
    this.sparks.dispose();
    for (const mesh of [this.glow, this.core]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }
}
