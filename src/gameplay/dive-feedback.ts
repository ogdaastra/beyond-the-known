import { SYSTEM_ORDER, type GameServices, type GameSystem, type Unsubscribe } from '../contracts';

type Services = Pick<GameServices, 'bus'> & {
  world: Pick<GameServices['world'], 'sampleWater'>;
  render: Pick<GameServices['render'], 'camera'>;
  clock: Pick<GameServices['clock'], 'paused'>;
};
// Automatic restore can place the camera underwater before listeners mount.
export function eyeSubmerged(s: {
  world: Services['world'];
  render: Pick<GameServices['render'], 'camera'>;
}) {
  const { x, y, z } = s.render.camera.position;
  return s.world.sampleWater([x, y, z]).submerged;
}

const lifetime = 1.15;

// Keep confirmation off the WebGL submission path. On a slow software
// renderer a new material can stall the first successful input.
export function diveReadout(parent: HTMLElement) {
  const layer = parent.ownerDocument.createElement('div');
  layer.className = 'dive-confirmation';
  layer.setAttribute('aria-hidden', 'true');
  layer.style.cssText =
    'position:fixed;left:50%;top:45.25%;width:18vh;height:18vh;transform:translate(-50%,-50%);pointer-events:none';
  layer.hidden = true;
  const svg = parent.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '-32 -32 64 64');
  svg.style.overflow = 'visible';
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', '#d3faff');
  const tick = parent.ownerDocument.createElementNS(svg.namespaceURI, 'path');
  tick.setAttribute('d', 'M -5 0 L -1.5 3.5 L 5 -3.5');
  tick.setAttribute('stroke', '#b6ffdb');
  tick.setAttribute('stroke-width', '2.3');
  tick.setAttribute('stroke-linecap', 'round');
  const trail = parent.ownerDocument.createElementNS(svg.namespaceURI, 'g');
  for (let i = 0; i < 6; i++) {
    const bubble = parent.ownerDocument.createElementNS(svg.namespaceURI, 'circle');
    bubble.setAttribute('cx', String((i % 2 === 0 ? -1 : 1) * (16 + 5 * (i % 3))));
    bubble.setAttribute('cy', String(4 * i));
    bubble.setAttribute('r', String(1.8 + 0.62 * (i % 3)));
    trail.append(bubble);
  }
  svg.append(tick, trail);
  layer.append(svg);
  parent.append(layer);
  return {
    paint(t: number, still: boolean) {
      layer.hidden = false;
      layer.style.opacity = String(Math.min(1, 4 * (1 - t)));
      trail.setAttribute('visibility', still ? 'hidden' : 'visible');
      if (!still)
        trail.setAttribute(
          'transform',
          `translate(${1.7 * Math.sin(6 * t)} ${-49 * t}) scale(${1 + 0.35 * t})`,
        );
    },
    hide() {
      layer.hidden = true;
    },
    dispose() {
      layer.remove();
    },
  };
}

/** Confirm new underwater records only. No marker before the player acts. */
export class DiveFeedback implements GameSystem {
  readonly id = 'dive-feedback';
  readonly order = SYSTEM_ORDER.gameplay + 5;
  private readonly off: Unsubscribe[] = [];
  private services: Services | null = null;
  private wet = false;
  private remaining = 0;
  constructor(
    private readonly view: ReturnType<typeof diveReadout>,
    private readonly reducedMotion: () => boolean,
  ) {}
  init(s: Services) {
    this.services = s;
    this.wet = eyeSubmerged(s);
    this.off.push(
      s.bus.on('player:medium-changed', ({ medium }) => {
        this.wet = medium === 'water';
        if (!this.wet) this.clear();
      }),
      s.bus.on('discovery:recorded', () => {
        if (this.wet && !s.clock.paused) this.remaining = lifetime;
      }),
      s.bus.on('save:loaded', () => {
        this.clear();
      }),
    );
  }
  private clear() {
    this.view.hide();
    this.remaining = 0;
  }
  update(dt: number) {
    if (!this.remaining || !this.services) return;
    this.remaining -= dt;
    if (this.services.clock.paused || this.remaining <= 0) {
      this.clear();
      return;
    }
    this.view.paint(1 - this.remaining / lifetime, this.reducedMotion());
  }
  dispose() {
    if (!this.services) return;
    for (const off of this.off) off();
    this.off.length = 0;
    this.clear();
    this.services = null;
    this.view.dispose();
  }
}
