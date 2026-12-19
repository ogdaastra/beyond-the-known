import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { SYSTEM_ORDER, type GameSystem } from '../../contracts';
import { landmarkReview } from './landmark-review';
import { buildStudy } from './study';
import { waterReview } from './water-review';
import './lookdev.css';

export function createLookDev(canvas: HTMLCanvasElement, parent: HTMLElement): GameSystem {
  let teardown: (() => void) | undefined;
  return {
    id: 'lookdev',
    order: SYSTEM_ORDER.render - 1,
    async init({ render }) {
      const study = await buildStudy(render);
      const studies = landmarkReview();
      render.add(studies.mesh);
      const controls = new OrbitControls(render.camera, canvas);
      controls.minDistance = 0.5;
      controls.maxDistance = 65;
      controls.maxPolarAngle = Math.PI * 0.5;
      const panel = document.createElement('section');
      panel.className = 'lookdev';
      panel.setAttribute('aria-label', 'Material and kit review');
      const note = document.createElement('div');
      note.setAttribute('aria-live', 'polite');
      const bar = document.createElement('div');
      const palette = waterReview();
      function button(text: string, action: () => void) {
        const el = document.createElement('button');
        el.textContent = text;
        el.onclick = action;
        bar.append(el);
        return el;
      }
      function frame(close: boolean) {
        palette.hidden = true;
        studies.mesh.visible = false;
        study.showKit(true);
        if (close) {
          render.camera.position.set(-1, 1.35, 9.35);
          controls.target.set(-1, -0.07, 6.6);
        } else {
          render.camera.position.set(0.5, 3.5, 13.5);
          controls.target.set(0.55, 1.35, 0);
        }
        controls.update();
        note.textContent = close
          ? 'Dry stone  ·  Wet stone  ·  Alloy  ·  Life   /   Water  2, 12, 35, 50 m'
          : 'Drag to orbit  ·  Scroll to zoom  ·  Right-drag to pan';
      }
      button('Kit', () => {
        frame(false);
      });
      button('Materials', () => {
        frame(true);
      });
      button('Water', () => {
        frame(false);
        palette.hidden = false;
        note.textContent = 'Above water · Down and grazing   /   Below · Level and up';
      });
      button('Landmarks', () => {
        palette.hidden = true;
        note.textContent = studies.next();
        study.showKit(false);
        render.camera.position.set(1.85, 51.82, 3.6);
        controls.target.set(0, 49.68, 0);
        controls.update();
      });
      let far = false;
      const detail = button('LOD 0', () => {
        far = !far;
        studies.detail(far ? 1 : 0);
        study.setLevel(far ? 1 : 0);
        detail.textContent = far ? 'LOD 1' : 'LOD 0';
      });
      detail.title = 'Switch between near and far geometry';
      button('Plants', () => {
        frame(false);
        render.camera.position.set(-6, 0.58, 4.78);
        controls.target.set(-6, 0.04, 3.44);
        controls.update();
        note.textContent = 'Cup  ·  Sail  ·  Fan     /     Switch LOD to compare the silhouettes';
      });
      button('Wildlife', () => {
        frame(false);
        render.camera.position.set(-2.55, 0.83, 2.29);
        controls.target.set(-3, 0.555, 2);
        controls.update();
        note.textContent = 'Wildlife  ·  Life size  /  Compare detail levels';
      });
      const exit = document.createElement('a');
      exit.href = './';
      exit.textContent = 'Exit';
      bar.append(exit);
      panel.append(note, palette, bar);
      parent.append(panel);
      frame(false);
      teardown = () => {
        render.remove(studies.mesh);
        studies.dispose();
        controls.dispose();
        study.dispose();
        panel.remove();
      };
    },
    dispose() {
      teardown?.();
      teardown = undefined;
    },
  };
}
