import { SYSTEM_ORDER, type GameServices, type GameSystem, type Unsubscribe } from '../contracts';

/**
 * Slowly orbits the camera around the origin until a player controller announces itself
 * with `player:spawned`. Lets the build show something before Agent 5's controller lands.
 */
export function createDebugOrbitCameraSystem(radius = 34, height = 9, speed = 0.05): GameSystem {
  let services: GameServices | null = null;
  let active = true;
  let angle = 0;
  let orbiting = true;
  let offSpawn: Unsubscribe | undefined;
  let offTeleport: Unsubscribe | undefined;
  return {
    id: 'debug-orbit-camera',
    order: SYSTEM_ORDER.render - 1,
    init(s) {
      services = s;
      offSpawn = s.bus.once('player:spawned', () => {
        active = false;
        offTeleport?.();
      });
      offTeleport = s.bus.on('debug:teleport-requested', ({ position }) => {
        orbiting = false;
        const [x, y, z] = position;
        s.world.setFocus(position);
        s.render.camera.position.set(x, y + 1.65, z);
        s.render.camera.lookAt(x, y + 1.65, z - 1);
      });
    },
    dispose() {
      offSpawn?.();
      offTeleport?.();
      services = null;
    },
    update(dt) {
      if (!active || !orbiting || !services) return;
      angle += dt * speed;
      const camera = services.render.camera;
      camera.position.set(Math.sin(angle) * radius, height, Math.cos(angle) * radius);
      camera.lookAt(0, 4, -8);
    },
  };
}
