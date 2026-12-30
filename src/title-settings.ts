/** The settings over the title: the same page as in the game, with the sound that some of it tries out. */
import { PerspectiveCamera } from 'three';
import type { GameServices } from './contracts';
import keys from '../assets/audio/story-keys.ogg?url';
import texture from '../assets/audio/story-air.ogg?url';
import { HeardVoice } from './audio/heard-voice';
import { OpenMic } from './audio/open-mic';
import { StoryScore } from './audio/score';
import { WebAudio } from './audio/web-audio';
import type { SimulationClock, TypedEventBus } from './core';
import { createHeightFieldPhysicsStub } from './physics/height-field-physics-stub';
import type { Difficulty } from './ui/difficulty';
import { createPauseMenu } from './ui/pause-menu';
import type { Settings } from './ui/settings';
import { askForSpeedTest } from './ui/speed-flag';
import { createTestWorld } from './world/test-world';

export interface TitleSettings {
  show(done: () => void): void;
  /** How loud the music is that some of it plays, from 0 to 1. */
  readonly hear: (level: number) => void;
  dispose(): void;
}

export async function titleSettings(over: {
  readonly root: HTMLElement;
  readonly settings: Settings;
  readonly version: string;
  readonly bus: TypedEventBus;
  readonly clock: SimulationClock;
  readonly difficulty: Difficulty;
}): Promise<TitleSettings> {
  const { root, settings, version, bus, clock, difficulty } = over;
  const score = new StoryScore({ keys, air: texture });
  const audio = new WebAudio(() => settings.values.captions, score);
  const mic = new OpenMic(
    () => audio.speakers(),
    () => undefined,
    () => true,
    () => audio.worn,
    new HeardVoice({
      desk: (context) => audio.aside(context),
      accompany: () => undefined,
      masked: () => false,
      wet: () => false,
      worn: () => audio.worn,
    }),
  );
  // There is no world yet. What asks for one here only wants to know that nothing is going on in it.
  const services = {
    ...{ bus, clock, audio, input: settings.input },
    content: { region: () => undefined, puzzle: () => undefined },
    render: {
      quality: { preset: settings.values.preset },
      setQuality: () => undefined,
      camera: new PerspectiveCamera(),
    },
    physics: createHeightFieldPhysicsStub(),
    world: createTestWorld(),
    // The title keeps the settings, and hands them on.
    persistence: { register: () => undefined },
  } as unknown as GameServices;
  const menu = createPauseMenu(root, settings, version, {
    readRecorder: () => undefined,
    difficulty,
    mic,
    speedTest: () => {
      askForSpeedTest(settings.values);
      location.reload();
      return Promise.resolve(true);
    },
  });
  const systems = [audio, mic, menu];
  for (const system of systems) await system.init?.(services);
  score.setVolume(settings.values.music / 100);
  let frame = 0;
  let last = 0;
  const tick = (now: number) => {
    frame = requestAnimationFrame(tick);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    for (const system of systems) (system as { update?(dt: number): void }).update?.(dt);
  };
  frame = requestAnimationFrame(tick);
  return {
    hear: (level) => {
      score.setVolume(level);
    },
    show: (done) => {
      menu.showSettings(done);
    },
    dispose() {
      cancelAnimationFrame(frame);
      for (const system of systems.reverse()) system.dispose?.();
    },
  };
}
