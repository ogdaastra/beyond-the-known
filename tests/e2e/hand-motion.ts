import type { Page } from './play';
import type { Scene } from 'three';
import type { GameServices } from '../../src/contracts';
type Host = Window & { __BTK__?: GameServices & { render: { view: { scene: Scene } } } };
export async function observeStroke(page: Page, mode: 'climbing' | 'diving') {
  // Sample the submitted glove on the real controller route. A stroke or a reach carries it
  // well away from the body and back, and only while travelling in this mode.
  await page.evaluate((expected) => {
    const game = (window as Host).__BTK__;
    const glove = game?.render.view.scene.getObjectByName('open-glove');
    if (!game || !glove) throw new Error('Missing hands');
    let active = false;
    game.bus.on('player:movement-mode-changed', ({ mode }) => {
      active = mode === expected;
    });
    const original = glove.onAfterRender.bind(glove);
    let low = Infinity,
      high = -Infinity,
      near = Infinity,
      far = -Infinity;
    glove.onAfterRender = (...args) => {
      original(...args);
      if (!active) return;
      low = Math.min(low, glove.rotation.x);
      high = Math.max(high, glove.rotation.x);
      near = Math.min(near, glove.position.y);
      far = Math.max(far, glove.position.y);
      if (high - low > 0.05 && far - near > 0.1) {
        document.body.dataset['stroke'] = 'seen';
        glove.onAfterRender = original;
      }
    };
  }, mode);
}
