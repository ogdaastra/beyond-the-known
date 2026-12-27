import {
  SYSTEM_ORDER,
  audioCueId,
  type DreamSound,
  type GameServices,
  type GameSystem,
  type InputDevice,
} from '../contracts';
import { unpack } from './keep';
import type { Memories } from './memories';
import { DreamVision, spanOf, type DrawAnimal } from './vision';

const { exp, max, min } = Math;

/** Seconds that a dream may take to be ready. The veil is down, and nobody waits for longer. */
const PATIENCE = 2.5;
/** Seconds that its sounds may take to come. After that it is dreamt with the ones that are here. */
const HARK = 1.5;
/** Seconds that they are told how to wake up. */
const TOLD = 3.2;
/** How frightened they wake from a bad one, and in how many seconds most of that is gone. */
const FRIGHT = 0.62;
const EASES = 5;
/** How much of a bad dream has to have been dreamt before it stays with them. */
const SEEN = 0.72;
/** Keys that belong to the computer and to nobody's dream. */
const NOBODYS = /^(F\d+|Control|Shift|Alt|Meta|Caps|Audio|Volume|Print|Launch|Browser)/;

const words: Readonly<Record<InputDevice, string>> = {
  keys: 'Any key · Wake up',
  pad: 'Any button · Wake up',
  touch: 'Touch · Wake up',
};

export interface Sleeper {
  readonly still: () => boolean;
  /** They asked for sudden things to come more gently. */
  readonly gentle: () => boolean;
  /** How the animals live that they have scanned, those that can be drawn. */
  readonly known: () => readonly string[];
  readonly draw: DrawAnimal;
}
/** What is heard in a dream. */
interface Voice {
  ready(sound: DreamSound): Promise<void>;
  begin(sound: DreamSound): void;
  /** At once when they were woken, or slowly. */
  end(cut: boolean): void;
}

/** Ends once somebody has dreamt it, or has had enough. Says whether it was a bad one to the end. */
export type Dreaming = () => Promise<boolean>;

/**
 * A night with a dream in it. It is only looked at: the game stands still underneath, and any key is
 * enough to wake up from it.
 */
export class Night implements GameSystem {
  readonly id = 'night';
  readonly order = SYSTEM_ORDER.render - 3;
  /** What a bad dream leaves behind, from 0 to 1, for as long as it takes to shake it off. */
  fright = 0;
  private services: GameServices | null = null;
  private vision: DreamVision | null = null;
  private playing = false;
  private bad = false;
  private woken = false;
  private done: ((bad: boolean) => void) | null = null;
  private stopListening: AbortController | null = null;
  private pressed = true;
  private readonly help = document.createElement('div');

  constructor(
    private readonly root: HTMLElement,
    private readonly memories: Memories,
    private readonly audio: { sleep(amount: number): void },
    private readonly voice: Voice,
    private readonly sleeper: Sleeper,
  ) {
    this.help.className = 'dream-help';
    this.help.setAttribute('role', 'status');
    this.help.hidden = true;
  }

  init(services: GameServices): void {
    if (this.services) throw new Error('Night already active');
    this.services = services;
    this.root.append(this.help);
  }

  /** They fall asleep, and hear nothing more of the world. */
  fall(): void {
    this.audio.sleep(1);
  }
  /** They hear it again, whether they have dreamt or not. */
  rise(): void {
    this.audio.sleep(0);
  }

  /** Behind the veil: what they dream tonight, ready to begin, or null for a night like any other. */
  async dream(): Promise<Dreaming | null> {
    const { services, memories, sleeper, voice } = this;
    const dream = memories.sleep(sleeper.known());
    if (!dream || !services?.render.setVision || this.vision) return null;
    const { scenes, bad, visitor } = dream;
    const sound: DreamSound = {
      span: spanOf(scenes.length, bad),
      voice: dream.voice,
      bad,
      gentle: sleeper.gentle(),
    };
    let late = false;
    const after = (seconds: number) =>
      new Promise<null>((done) => {
        window.setTimeout(done, seconds * 1000, null);
      });
    const patience = after(PATIENCE).then(() => {
      late = true;
      return null;
    });
    const heard = Promise.race([voice.ready(sound).catch(() => null), after(HARK)]);
    // A dream that can't be had is a night without one.
    const vision = await Promise.race([
      Promise.all([Promise.all(scenes.map(unpack)), heard])
        .then(([sceneries]) =>
          late ? null : new DreamVision(sceneries, visitor, sleeper.draw, bad, sleeper.still()),
        )
        .catch(() => null),
      patience,
    ]);
    if (!vision) return null;
    if (!this.services) {
      vision.dispose();
      return null;
    }
    // It is drawn once before anybody can see it, which is when the graphics card gets it ready.
    this.vision = vision;
    this.bad = bad;
    this.playing = this.woken = false;
    services.render.setVision(vision);
    return () =>
      new Promise((done) => {
        this.done = done;
        this.playing = true;
        voice.begin(sound);
        this.listen();
      });
  }

  private listen(): void {
    const { help, services, root } = this;
    this.stopListening?.abort();
    const listening = (this.stopListening = new AbortController());
    const options = { capture: true, signal: listening.signal } as const;
    this.pressed = true;
    root.toggleAttribute('data-dreaming', true);
    help.textContent = words[services?.input.device ?? 'keys'];
    help.hidden = false;
    // Not every key press that wakes somebody up is meant to do something else as well.
    const wake = (event: Event) => {
      if (event instanceof KeyboardEvent && (event.repeat || NOBODYS.test(event.key))) return;
      if (event.type !== 'keydown' || !(event as KeyboardEvent).metaKey) event.preventDefault();
      event.stopImmediatePropagation();
      this.wake();
    };
    for (const kind of ['keydown', 'pointerdown', 'mousedown', 'touchstart'])
      window.addEventListener(kind, wake, { ...options, passive: false });
    document.addEventListener(
      'pointerlockchange',
      () => {
        if (!document.pointerLockElement) this.wake();
      },
      options,
    );
  }

  private wake(): void {
    if (!this.playing || this.woken) return;
    this.woken = true;
    this.vision?.leave();
    this.voice.end(true);
  }

  /** A controller sends no events, so somebody has to look. */
  private button(): boolean {
    let down = false;
    try {
      for (const pad of navigator.getGamepads())
        down ||= !!pad?.buttons.some((button) => button.pressed);
    } catch {
      return false;
    }
    const fresh = down && !this.pressed;
    this.pressed = down;
    return fresh;
  }

  update(dt: number): void {
    if (this.services && !this.services.clock.paused) {
      this.fright = this.fright < 0.01 ? 0 : this.fright * exp(-dt / EASES);
    }
    const { vision, help } = this;
    if (!vision || !this.playing) return;
    if (this.button()) this.wake();
    const before = vision.time;
    // Whoever looked at another window for a while has not missed any of it.
    vision.advance(min(dt, 0.1));
    if (before < TOLD && vision.time >= TOLD) help.toggleAttribute('data-gone', true);
    if (vision.over) this.end();
  }

  private end(): void {
    const { services, vision, done, sleeper } = this;
    const stays = this.bad && !!vision && vision.share >= SEEN && !this.woken;
    this.clear();
    if (stays) {
      this.fright = max(this.fright, sleeper.gentle() ? FRIGHT / 2 : FRIGHT);
      services?.audio.play(audioCueId('hold_gasp_on'), { volume: sleeper.gentle() ? 0.35 : 0.7 });
    } else if (!this.woken) this.voice.end(false);
    if (stays) this.voice.end(true);
    done?.(stays);
  }

  private clear(): void {
    this.stopListening?.abort();
    this.stopListening = null;
    this.playing = false;
    this.done = null;
    this.help.hidden = true;
    this.help.toggleAttribute('data-gone', false);
    this.root.toggleAttribute('data-dreaming', false);
    this.services?.render.setVision?.(null);
    this.vision?.dispose();
    this.vision = null;
  }

  dispose(): void {
    const { done } = this;
    this.clear();
    this.voice.end(true);
    this.help.remove();
    this.services = null;
    done?.(false);
  }
}
