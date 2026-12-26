import { MeshBasicMaterial } from 'three';
import { QUALITY_PRESETS, type GameServices, type QualityPreset } from '../contracts';
import './debug-menu.css';

/**
 * Engine tools, opened by the Debug menu key. No polling or render-loop hooks, so shut it costs
 * nothing. The game goes on behind it. Teleport is only there for a debug boot: it can spoil places
 * and put a save somewhere it cannot get out of.
 */
export function installDebugMenu(
  { bus, input, render, world }: GameServices,
  { teleport }: { teleport: boolean },
): () => void {
  const dialog = document.createElement('dialog');
  dialog.className = 'engine-debug';
  dialog.setAttribute('aria-label', 'Engine tools');
  dialog.innerHTML = `
    <header>Engine tools <button type="button" data-close>Close</button></header>
    <label>Quality <select></select></label>
    <div><button type="button" data-wire aria-pressed="false">Wireframe</button>
    <button type="button" data-stats>Toggle stats · F3</button></div>`;
  if (teleport) {
    dialog.insertAdjacentHTML(
      'beforeend',
      `
    <form>
      <fieldset><legend>Teleport · feet in metres</legend>
        <label>X<input required type="number" step="any"></label>
        <label>Y<input required type="number" step="any"></label>
        <label>Z<input required type="number" step="any"></label>
      </fieldset>
      <div><button type="button" data-spawn>Use spawn</button><button type="submit">Teleport</button></div>
    </form>`,
    );
  }
  // In the game's own layer, where the pause menu knows that a menu is up and stays away.
  (document.getElementById('ui-root') ?? document.body).append(dialog);
  function button(name: string) {
    const control = dialog.querySelector<HTMLButtonElement>(`[data-${name}]`);
    if (!control) throw new Error('Missing debug button');
    return control;
  }
  const select = dialog.querySelector('select');
  if (!select) throw new Error('Missing debug controls');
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
  if (teleport) wireTeleport(dialog, bus, world);
  const controller = new AbortController();
  const { signal } = controller;
  /** The mouse was in the view when it was opened, and goes back there when it is shut. */
  let relock = false;
  const open = () => {
    if (signal.aborted || dialog.open) return;
    select.value = render.quality.preset;
    relock = input.pointerLocked;
    // The dialog must be up before the pointer is released, or the pause menu takes over.
    dialog.showModal();
    if (document.pointerLockElement) document.exitPointerLock();
  };
  dialog.addEventListener(
    'close',
    () => {
      if (relock) input.requestPointerLock();
      relock = false;
    },
    { signal },
  );
  window.addEventListener(
    'keydown',
    (event) => {
      if (
        !input.bindings().debug_menu.includes(event.code) ||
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
      open();
    },
    { signal },
  );
  const offPause = bus.on('engine:paused', () => {
    // Whatever stopped or started the game has its own say about the mouse.
    relock = false;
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

function wireTeleport(
  dialog: HTMLDialogElement,
  bus: GameServices['bus'],
  world: GameServices['world'],
): void {
  const form = dialog.querySelector('form');
  const back = dialog.querySelector<HTMLButtonElement>('[data-spawn]');
  const [x, y, z] = Array.from(dialog.querySelectorAll('input'));
  if (!form || !back || !x || !y || !z) throw new Error('Missing debug controls');
  const spawn = () => {
    [x.valueAsNumber, y.valueAsNumber, z.valueAsNumber] = world.spawnPoint();
  };
  spawn();
  back.onclick = spawn;
  form.onsubmit = (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    bus.emit('debug:teleport-requested', {
      position: [x.valueAsNumber, y.valueAsNumber, z.valueAsNumber],
    });
    dialog.close();
  };
}
