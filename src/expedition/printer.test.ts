import { PerspectiveCamera, Quaternion, Scene, Vector3 } from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import type { GameServices } from '../contracts';
import { pack } from './packed';
import { make } from './printed';
import { Printer, type Plate } from './printer';
import type { PrintReply, PrintRequest } from './printed/printing.worker';

afterEach(() => {
  vi.unstubAllGlobals();
});

/** A printer whose shapes come only when the test says so. */
function slow() {
  const asked: PrintRequest[] = [];
  let answer: (reply: PrintReply) => void = () => undefined;
  vi.stubGlobal(
    'Worker',
    class {
      set onmessage(hear: (event: { data: PrintReply }) => void) {
        answer = (data) => {
          hear({ data });
        };
      }
      postMessage(request: PrintRequest) {
        asked.push(request);
      }
      terminate() {
        // Nothing runs.
      }
    },
  );
  const scene = new Scene();
  const camera = new PerspectiveCamera(60, 1, 0.01, 50);
  camera.position.set(1.4, 0.4, 0);
  camera.lookAt(0, 0.2, 0);
  camera.updateMatrixWorld();
  const printer = new Printer(() => false);
  printer.init({
    clock: { paused: false },
    render: { camera, add: (it: Scene) => scene.add(it), remove: (it: Scene) => scene.remove(it) },
  } as unknown as GameServices);
  const run = (seconds: number) => {
    for (let t = 0; t < seconds; t += 0.05) printer.update(0.05);
  };
  const come = () => {
    const { id, item } = asked.at(-1) ?? { id: 0, item: '' };
    const piece = make(item);
    if (!piece) throw new Error(`Nobody has drawn ${item}`);
    const { solid, clear, height, half } = piece;
    answer({ id, piece: { solid: pack(solid), clear: clear && pack(clear), height, half } });
  };
  const seen = (item: string) => {
    const thing = scene.getObjectByName(`printed-${item}`);
    return !!thing?.visible && !!thing.parent?.visible;
  };
  return { printer, run, come, seen };
}
const plate: Plate = {
  frame: { position: new Vector3(), turn: new Quaternion() },
  at: [0, 0, 0],
  angle: 0,
  head: 'rails',
};

it('still shows a thing whose shape comes only after the job is done', () => {
  const { printer, run, come, seen } = slow();
  printer.begin('itm_horn_cord', plate, 1.2);
  printer.reach(1);
  printer.end(true);
  run(0.5);
  expect(printer.shows(plate)).toBe(true);
  come();
  run(0.1);
  expect(seen('itm_horn_cord')).toBe(true);
  // It is handed over like any other.
  run(4);
  expect(seen('itm_horn_cord')).toBe(false);
  expect(printer.shows(plate)).toBe(false);
});

it('does not wait for ever for a shape that never comes', () => {
  const { printer, run } = slow();
  printer.begin('itm_horn_cord', plate, 1.2);
  printer.end(true);
  run(4);
  expect(printer.shows(plate)).toBe(false);
});
