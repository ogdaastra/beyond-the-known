import { MeshBasicMaterial } from 'three';
import { QUALITY_PRESETS, type GameServices, type QualityPreset } from '../contracts';
import './debug-menu.css';

/** Installed on debug boot only. No polling or render-loop hooks. */
export function installDebugMenu({ bus, render, world }: GameServices): () => void {
  const dialog = document.createElement('dialog');
  dialog.className = 'engine-debug';
  dialog.setAttribute('aria-label', 'Engine tools');
  dialog.innerHTML = `
    <header>Engine tools <button type="button" data-close>Close</button></header>
    <label>Quality <select></select></label>
    <div><button type="button" data-wire aria-pressed="false">Wireframe</button>
    <button type="button" data-stats>Toggle stats · F3</button></div>
    <form>
      <fieldset><legend>Teleport · feet in metres</legend>
        <label>X<input required type="number" step="any"></label>
        <label>Y<input required type="number" step="any"></label>
        <label>Z<input required type="number" step="any"></label>
      </fieldset>
      <div><button type="button" data-spawn>Use spawn</button><button type="submit">Teleport</button></div>
    </form>`;
  document.body.append(dialog);
  function button(name: string) {
    const control = dialog.querySelector<HTMLButtonElement>(`[data-${name}]`);
    if (!control) throw new Error('Missing debug button');
    return control;
  }
  const select = dialog.querySelector('select');
  const form = dialog.querySelector('form');
  const [x, y, z] = Array.from(dialog.querySelectorAll('input'));
  if (!select || !form || !x || !y || !z) throw new Error('Missing debug controls');
  for (const preset of Object.keys(QUALITY_PRESETS)) select.add(new Option(preset, preset));
  select.onchange = () => {
    render.setQuality(select.value as QualityPreset);
  };
  const wire = new MeshBasicMaterial({ color: 0x3fd6ff, wireframe: true });
  const scene = render.scene;
  let previous = scene.overrideMaterial;
  const toggle = button('wire');
  toggle.onclick = () => {
    if (scene.overrideMaterial === wire) scene.overrideMaterial = previous;
    else {
      previous = scene.overrideMaterial;
      scene.overrideMaterial = wire;
    }
    toggle.setAttribute('aria-pressed', String(scene.overrideMaterial === wire));
  };
  button('stats').onclick = () => {
    // Use the same shortcut as the HUD without depending on its DOM structure.
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'F3', key: 'F3', cancelable: true }));
  };
  button('close').onclick = () => {
    dialog.close();
  };
  const spawn = () => {
    [x.valueAsNumber, y.valueAsNumber, z.valueAsNumber] = world.spawnPoint();
  };
  spawn();
  button('spawn').onclick = spawn;
  form.onsubmit = (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    bus.emit('debug:teleport-requested', {
      position: [x.valueAsNumber, y.valueAsNumber, z.valueAsNumber],
    });
    dialog.close();
  };
  const controller = new AbortController();
  const { signal } = controller;
  function open() {
    if (signal.aborted || dialog.open) return;
    dialog.showModal();
  }
  window.addEventListener(
    'keydown',
    (event) => {
      if (
        event.code !== 'Backquote' ||
        event.repeat ||
        event.isComposing ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.defaultPrevented
      )
        return;
      if (
        !dialog.open &&
        event.target instanceof HTMLElement &&
        event.target.closest('input,select,textarea,[contenteditable]')
      )
        return;
      event.preventDefault();
      if (dialog.open) {
        dialog.close();
        return;
      }
      select.value = render.quality.preset;
      if (document.pointerLockElement) {
        // Let the pause UI handle lock loss first, then stack above it.
        document.addEventListener('pointerlockchange', open, { once: true, signal });
        document.exitPointerLock();
      } else open();
    },
    { signal },
  );
  const offPause = bus.on('engine:paused', () => {
    dialog.close();
  });
  return () => {
    controller.abort();
    offPause();
    dialog.close();
    dialog.remove();
    if (scene.overrideMaterial === wire) scene.overrideMaterial = previous;
    wire.dispose();
  };
}
