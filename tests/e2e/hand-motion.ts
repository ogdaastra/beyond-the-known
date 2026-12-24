import type { Page } from './play';
import type { Scene, Vector3 } from 'three';
import type { GameServices } from '../../src/contracts';
type Host = Window & { __BTK__?: GameServices & { render: { view: { scene: Scene } } } };
export async function observeStroke(page: Page, mode: 'climbing' | 'diving') {
  // Sample the hand on the real controller route. A stroke or a reach carries it well away from
  // the body and back, and only while travelling in this mode.
  await page.evaluate((expected) => {
    const game = (window as Host).__BTK__;
    const hand = game?.render.view.scene.getObjectByName('left-hand');
    if (!game || !hand) throw new Error('Missing hands');
    let active = false;
    game.bus.on('player:movement-mode-changed', ({ mode }) => {
      active = mode === expected;
    });
    const at: Vector3 = game.render.camera.position.clone();
    const [low, high] = [at.clone().setScalar(Infinity), at.clone().setScalar(-Infinity)];
    const look = () => {
      if (active) {
        hand.getWorldPosition(at);
        low.min(at);
        high.max(at);
        if (high.distanceTo(low) > 0.25) {
          document.body.dataset['stroke'] = 'seen';
          return;
        }
      }
      requestAnimationFrame(look);
    };
    look();
  }, mode);
}
