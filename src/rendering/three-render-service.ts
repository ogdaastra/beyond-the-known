import {
  Color,
  ACESFilmicToneMapping,
  Frustum,
  MathUtils,
  Matrix4,
  type Quaternion,
  PerspectiveCamera,
  Scene,
  Sphere,
  SRGBColorSpace,
  WebGLRenderer,
  type Object3D,
  type RenderItem,
  Vector3,
} from 'three';
import { createCurtains } from './curtain';
import { createEye } from './eye';
import { createFrame } from './frame';
import { createLookingGlass } from './looking-glass';
import { createFaceLight } from './face-light';
import { createRetina, wakeful } from './retina';
import { createSigns } from './signs';
import { createShutter } from './shutter';
import { createResolutionGovernor } from './resolution';
import { sendOnce } from './sent-once';
import { createStandIns } from './stand-ins';
import { createFirstDraws, createSolo, strangers } from './first-draws';
import { createTurns } from './turns';
import { createBothSides } from './both-sides';
import { GROWS, createSceneDetail, type Sea } from './scene-detail';
import { createOpenSky, type AirChart } from './open-sky';
import { bindBasinSky } from './basin-sky';
import { createViewLayer } from './view-model';
import { createRenderAssets } from './render-assets';
import {
  QUALITY_PRESETS,
  SYSTEM_ORDER,
  type EventBus,
  type GameClock,
  type GameServices,
  type GameSystem,
  type LitScreen,
  type LocalWeather,
  type Presence,
  type Reach,
  type QualityPreset,
  type QualitySettings,
  type Realm,
  type RenderLayer,
  type RenderService,
  type RenderStats,
  type SkyService,
  type SurvivalService,
  type Vision,
  type WaterSurface,
} from '../contracts';
import type { Waves, Well } from '../core';
import type { WellLook } from './well-wall';

import { createRelief } from './coast-relief';
import { createSeaLight } from './sea-light';
import { createWater, GLINTS } from './water';
import { createScanGlow } from './scan-glow';
import { createSeaDrift } from './sea-drift';
import {
  createArrivals,
  createDelivery,
  createHeadStart,
  prepare,
  drawables,
  picturesOf,
  showAll,
  unfold,
  warmScene,
} from './warm';
import { createFurther } from './further';
import { roomHands, roomShare } from './deep-rooms';
import { clearSight } from './sea-optics';
import { settle } from './settle';
import { drawsInSoftware, seesOut, surfaceShows, transparentOrder } from './sea-view';
import { createAudit, isNamed, type Change } from './audit';
import { applyHeightFog, createAtmosphere } from './atmosphere';
import { createDaylight, SkyLook } from './daylight';
import { PlaceLight } from './place-light';
import { createDust } from './dust';
import { dustOn, weatherLight, weatherWater } from './local-weather';
import { createRain, type Landing } from './rain';
import { createRoomWater } from './room-water';
import { RealmLight } from './realm';
import { createFrost } from './frost';
import { createVisor } from './visor';
import { createSights } from './sights';
import { moodOf, PLAIN, raysOf, towards, type Mood } from './mood';
import { closedAt } from './eye';
import { createSweep } from './sweep';

import type { Weather } from './weather';

const LAYER_INDEX: Readonly<Record<Exclude<RenderLayer, 'viewmodel'>, number>> = {
  world: 0,
  effects: 1,
  debug: 2,
  signs: 3,
};
// Low draws at most 1080p at its resolution scale. Constrain the area before
// applying that scale so wide windows keep their full aspect ratio.
const LOW_PIXEL_RATIO = 2;
const LOW_DISPLAY_PIXELS = 1920 * 1080;
/** The most that the world is ever drawn at. A denser display gets it enlarged and sharpened. */
const MOST_PIXELS: Readonly<Record<QualityPreset, number>> = {
  low: LOW_DISPLAY_PIXELS,
  medium: 1920 * 1200,
  high: 2560 * 1600,
};

/** What water full of sand off the bed takes out of light in each metre. */
const STIRRED = new Vector3(0.12, 0.13, 0.16);
/** The same for a sea that has closed in, and what is left of the light in it. */
const GLOOM = new Vector3(0.3, 0.23, 0.21);
const [DUSKY, SHADED] = [0.5, 0.75];
const plain = new Color(1, 1, 1);
const ring = (z: number) => (z < 6 ? 0 : z < 16 ? 1 : z < 40 ? 2 : z < 100 ? 3 : 4);
/** In rings around the eye, and by material inside each, so that few have to be switched. */
const nearestFirst = (a: RenderItem, b: RenderItem) =>
  a.groupOrder - b.groupOrder ||
  a.renderOrder - b.renderOrder ||
  ring(a.z) - ring(b.z) ||
  a.material.id - b.material.id ||
  a.z - b.z ||
  a.id - b.id;

export interface Shelter {
  /** Something overhead keeps the rain off. */
  readonly roof: boolean;
  /** In a room with its own light. */
  readonly lit: boolean;
  readonly reducedMotion: boolean;
  /** Raise the dark ends of the day for players who asked for it. */
  readonly bright: boolean;
  readonly ground: Landing;
  /** The places around the player, and how much of each. */
  readonly places: readonly Presence[];
  /** The same for the smaller places in the sea near the shore. */
  readonly reaches?: readonly Reach[];
}

export interface ThreeRenderService extends RenderService {
  readonly diveLight: ReturnType<typeof createSeaLight>['dive'];
  readonly renderer: WebGLRenderer;
  readonly view: ReturnType<typeof createViewLayer>;
  /** The camera has left the player's eyes. */
  readonly outside: boolean;
  /** Light the open world, and keep the daylight out of its caves. */
  enableLand(air: AirChart, under?: AirChart): void;
  setWaterSurfaces(surfaces: readonly WaterSurface[]): void;
  /** Draws these waves on the open sea from now on. */
  raiseSea(waves: Waves): void;
  /** The one place where the sea may stand open, and how its walls do. */
  partSea(well: Well, look: WellLook): void;
  connect(bus: EventBus): void;
  setWeather(weather: Weather): void;
  /** Light the open world from a sky that keeps hours. Call every frame, before `advanceWeather`. */
  followSky(sky: SkyService, dt: number, shelter: Shelter): void;
  /** Frost, breath and strain on the glass. `bare` is out of any room or cabin. */
  showStrain(
    strain: Pick<SurvivalService, 'warmth' | 'condition' | 'temperature'>,
    dt: number,
    bare: boolean,
    reducedMotion: boolean,
  ): void;
  advanceWeather(dt: number): void;
  /**
   * Call every frame, once the camera is where it will be drawn from. With `on` the world is smeared a
   * little as the view turns. `hull` is how a cabin around the player lies, which turns with them.
   */
  sweep(on: boolean, hull: Quaternion | null, dt: number): void;
  readonly audit: ReturnType<typeof createAudit>;
  /** Whether light spreads and takes on the colours of a place. */
  enrich(on: boolean): void;
  /** Report how long the last frame took, so that the resolution can follow. */
  pace(seconds: number): void;
  render(): void;
  resize(): void;
  dispose(): void;
}

/**
 * WebGL 2 renderer with a camera-relative sky and quality-scaled drawing buffer.
 */
export function createThreeRenderService(
  canvas: HTMLCanvasElement,
  initialPreset: QualityPreset = 'medium',
): ThreeRenderService {
  const renderer = new WebGLRenderer({
    canvas,
    // The world is smoothed in a picture of its own, and the screen only shows the result.
    antialias: false,
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  // Three sorts by material alone. These surfaces cost so much to shade that whatever is near
  // should go first, and hide what is behind it.
  renderer.setOpaqueSort(nearestFirst);

  const scene = new Scene();
  const camera = new PerspectiveCamera(70, 1, 0.1, 5000);
  for (const index of Object.values(LAYER_INDEX)) camera.layers.enable(index);
  // They are drawn by themselves, over everything.
  camera.layers.disable(LAYER_INDEX.signs);
  const withSigns = (draw: () => void) => {
    camera.layers.enable(LAYER_INDEX.signs);
    try {
      draw();
    } finally {
      camera.layers.disable(LAYER_INDEX.signs);
    }
  };

  let quality: QualitySettings = QUALITY_PRESETS[initialPreset];

  const view = createViewLayer();
  let releaseSky: (() => void) | undefined;
  const resources = createRenderAssets(renderer);
  const seaLight = createSeaLight();
  const atmosphere = createAtmosphere(scene, seaLight);
  const relief = createRelief();
  const detail = createSceneDetail(initialPreset);
  const software = drawsInSoftware(renderer) && !new URLSearchParams(location.search).has('passes');
  // Drawn in software, every shape costs far more than the change it hides.
  const further = createFurther(software ? 'low' : initialPreset);
  const curtains = createCurtains(seaLight.uniforms);
  const deepHands = new Vector3();
  const frame = software ? undefined : createFrame();
  const shutter = createShutter();
  const scanGlow = createScanGlow();
  const roomWater = createRoomWater();
  const sweep = createSweep();
  const sights = createSights();
  let vision: Vision | null = null;
  /** Whether lists of settings go to the graphics card only when they have changed. */
  let thrifty = false;
  const bothSides = createBothSides(renderer);
  const standIns = software ? undefined : createStandIns(renderer);
  // An error would be asked for shader by shader, and each time the driver has to be waited for.
  renderer.debug.checkShaderErrors = software;
  const solos = [
    createSolo(renderer, scene, camera),
    createSolo(renderer, view.scene, view.camera),
  ] as const;
  const exercise = (most = Infinity) =>
    standIns?.exercise((objects, from) => {
      solos.find((solo) => solo.has(from))?.show(objects);
    }, most) ?? 0;
  const turns = createTurns(renderer);
  const firstDraws = createFirstDraws(
    renderer,
    solos[0],
    turns,
    standIns && {
      begin: () => {
        standIns.begin();
      },
      exercise,
    },
  );
  /** Whether the driver is through with something is only heard of between two tasks. */
  const breath = async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
    firstDraws.advance();
  };
  type Show = (draw: (some: () => void) => void) => Promise<void>;
  /** Draws everything in a scene, all of it at once or some of it at a time. `draw` does each. */
  const showing =
    (from: Scene, eye: PerspectiveCamera): Show =>
    async (draw) => {
      if (!turns.gentle) {
        draw(() => {
          showAll(renderer, from, eye);
        });
        return;
      }
      const fold = unfold(from, eye);
      try {
        const all = drawables(from);
        await turns.deal(all, (some) => {
          const without = new Set(all);
          for (const one of some) without.delete(one);
          draw(() => {
            showAll(renderer, from, eye, without);
          });
        });
      } finally {
        fold();
      }
    };
  const [world, hands] = [showing(scene, camera), showing(view.scene, view.camera)];
  const whole: Show = async (draw) => {
    await world(draw);
    await hands(draw);
  };
  const once = (draw: () => void) => {
    draw();
  };
  /** Shorter shaders for all that is there, each of them used once. Some may be on their way. */
  async function shorten(early?: Promise<boolean>, show = whole) {
    await early;
    await standIns?.prepare();
    await firstDraws.finish();
    exercise();
    // Only for what could not be drawn by itself.
    if (standIns?.unused())
      await show((some) => {
        standIns.rehearse(some);
      });
  }
  // Before all others, because the first draw waits for them.
  frame?.compile(renderer);
  const headStart = software ? undefined : createHeadStart(renderer, scene, camera, firstDraws);
  const governor = createResolutionGovernor(quality);
  let warmed = false;
  /** Shaders that something has been drawn with behind the loading screen. */
  const known = new Set<unknown>();
  /** What is left out of the picture for now, to see how long that took. */
  let spared: Change | null = null;
  let sharp = false;
  const audit = createAudit(
    renderer,
    camera,
    (change) => {
      spared = change;
      frame?.spare(change?.smooth === false, change?.speck === true);
      standIns?.use(!change?.whole);
      standIns?.wear(change?.paint ?? null);
      document.getElementById('ui-root')?.toggleAttribute('hidden', change?.bare === true);
      fit();
    },
    (lack) => {
      seaLight.spare(lack);
      const { paint = spared?.paint ?? null, painted } = lack ?? {};
      standIns?.wear(paint, painted ? (object) => isNamed(object, painted) : null);
    },
  );
  const delivery = createDelivery();
  if (!software) delivery.compile(renderer);
  const arrivals = createArrivals();
  const openSky = createOpenSky();
  let still = false;
  const water = createWater(scene, atmosphere, seaLight);
  const drift = createSeaDrift(scene, seaLight);
  const sea: { -readonly [Key in keyof Sea]: Sea[Key] } = {
    level: 0,
    depth: 0,
    sight: 0,
    haze: 0,
    window: 0,
    out: 0,
  };
  let resolution = 1;
  /** The height in pixels of what the world is drawn into. */
  const tall = () => Math.max(1, Math.round(canvas.height * resolution));
  const look = new SkyLook();
  const place = new PlaceLight();
  const realmLight = new RealmLight();
  /** The space of its own that the camera is in, and the water to go back to after it. */
  let realm: Realm | null = null;
  let openWater: readonly WaterSurface[] = [];
  let daylight: ReturnType<typeof createDaylight> | undefined;
  let rain: ReturnType<typeof createRain> | undefined;
  let dust: ReturnType<typeof createDust> | undefined;
  let local: LocalWeather | undefined;
  const blown = new Vector3();
  let longRoom: Matrix4 | null = null;
  let visor: ReturnType<typeof createVisor> | undefined;
  let frost: ReturnType<typeof createFrost> | undefined;
  const frostLight = new Color();
  let wet = 0;
  let lastSeconds = Number.NaN;
  let wellLook: WellLook | null = null;
  let submerged = false;
  /** What is in the picture, before a beat of the story brings it closer. */
  const pictured = new Frustum();
  const looks = new Matrix4();
  const [ball, centre] = [new Sphere(), new Vector3()];
  const gale: [number, number] = [0, 0];
  let unsubscribeMedium: (() => void) | undefined;
  let bus: EventBus | undefined;
  let lastDpr = 0;
  let unsubscribeDive: (() => void) | undefined;
  let airExposure: number | undefined;
  const eye = createEye();
  /** What the eye does to the light of the picture. */
  let gape = 1;
  const retina = createRetina();
  const signs = createSigns();
  const looking = createLookingGlass();
  const faceLight = createFaceLight();
  /** What their body does to their eyes: how afraid they are, and how far they look at their hand. */
  let fright = 0;
  let near = 0;
  /** Light that spreads and stands out, as it suits the place, and the rays of the sun in it. */
  let rich = true;
  let mood: Mood | null = null;
  const rays = { x: 0, y: 0, power: 0 };
  const beams = { sun: new Vector3(), power: 0 };
  const ahead = new Vector3();
  /** Where the sun is in the picture, or its light in the water, which comes down more steeply. */
  function aimRays() {
    const { seaBeam } = seaLight.uniforms;
    if (submerged) ahead.copy(seaBeam.value).negate();
    else ahead.copy(beams.sun);
    const [x, y, z] = ahead.toArray();
    const e = camera.matrixWorld.elements;
    const facing = -(x * e[8] + y * e[9] + z * e[10]);
    ahead.add(camera.position).project(camera);
    rays.x = 0.5 + 0.5 * ahead.x;
    rays.y = 0.5 + 0.5 * ahead.y;
    rays.power = raysOf(ahead.x, ahead.y, facing, beams.power);
  }
  const marking = {
    flash: 0,
    dark: 0,
    sun: 0,
    way: new Vector3(),
    screen: null as LitScreen | null,
  };
  let passed = 0;
  const eyeWas = new Vector3();
  /** How much of the sun is in it, from 0 to 1. */
  let glare = 0;
  let immersion = 0;
  let sheltered = false;
  let target = 0;
  /** Metres of sea over a camera that has left the player's eyes, or null while it is in them. */
  let outside: number | null = null;
  /** What the player's eyes are in meanwhile, and how deep. */
  let eyesWet = false;
  let eyesDepth = 0;
  /** Metres over where they stand that the player is drawn, while their home is going down. */
  let over = 0;
  /** How far the open sea has closed in. */
  let gloom = 0;
  function applyImmersion(value: number) {
    immersion = value;
    atmosphere.setImmersion(value);
    if (airExposure !== undefined)
      renderer.toneMappingExposure = airExposure * gape * (1 - (0.62 * value) / (value + 9));
  }
  function readDepth(depth: number, instant = false) {
    if (airExposure === undefined || !Number.isFinite(depth)) return;
    target = Math.min(1024, Math.max(0, depth));
    if (instant || quality.preset === 'low') applyImmersion(target);
  }
  function plunge(wet: boolean, depth: number) {
    submerged = wet;
    if (wet) {
      airExposure ??= renderer.toneMappingExposure / gape;
      readDepth(depth, true);
    } else {
      applyImmersion(0);
      airExposure = undefined;
    }
    atmosphere.setMedium(wet ? 'water' : 'air');
  }
  function disconnect() {
    unsubscribeMedium?.();
    unsubscribeDive?.();
    if (airExposure !== undefined) {
      applyImmersion(0);
      airExposure = undefined;
      atmosphere.setMedium('air');
    }
  }
  /** Settle on a resolution: no more than the preset draws at most, less what the pace asks for. */
  function fit() {
    if (!frame) return;
    const pixels = Math.max(1, canvas.width * canvas.height);
    resolution =
      Math.min(1, Math.sqrt(MOST_PIXELS[quality.preset] / pixels)) *
      (spared ? (spared.scale ?? 1) : sharp ? 1 : governor.scale);
  }
  const resize = (): void => {
    const width = canvas.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || window.innerHeight;
    lastDpr = window.devicePixelRatio || 1;
    let ratio = lastDpr;
    if (quality.preset === 'low') {
      const area = Math.sqrt(LOW_DISPLAY_PIXELS / Math.max(1, width * height));
      ratio = Math.min(ratio, LOW_PIXEL_RATIO, area);
    }
    renderer.setDrawingBufferSize(width, height, ratio * quality.resolutionScale);
    fit();
    renderer.shadowMap.enabled = quality.shadowDistance > 0;
    detail.setQuality(quality.preset);
    water.setQuality(quality.preset);
    relief.setDetail(quality.preset !== 'low');
    seaLight.rooms.setDetail(quality.preset !== 'low');
    drift.setQuality(quality.preset);
    if (!software) further.setQuality(quality.preset);
    rain?.setDetail(quality.preset !== 'low');
    dust?.setDetail(quality.preset !== 'low');
    atmosphere.setQuality(quality.preset);
    if (quality.preset === 'low' && airExposure !== undefined) applyImmersion(target);
    camera.aspect = width / Math.max(1, height);
    view.resize(camera.aspect);
    camera.far = quality.viewDistance;
    camera.updateProjectionMatrix();
  };
  window.addEventListener('resize', resize);
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();

  return {
    view,
    diveLight: seaLight.dive,
    enableLand(air, under) {
      if (!daylight) {
        daylight = createDaylight();
        scene.add(daylight.fill, daylight.key);
      }
      atmosphere.setGrain(relief.grain);
      water.setRippleMap(relief.grain);
      // Made now, so that its shader is built while the game loads and not as a storm arrives.
      dust = createDust(scene);
      dust.setGrain(relief.grain);
      dust.setDetail(quality.preset !== 'low');
      const failed = (error: unknown) => {
        console.warn('Caves are not dark', error);
      };
      void openSky.load(air).catch(failed);
      if (under) void openSky.load(under, 'under').catch(failed);
      releaseSky ??= bindBasinSky(resources.assets, atmosphere.setPanorama);
    },
    assets: resources.assets,
    setWaterSurfaces(surfaces) {
      openWater = surfaces;
      if (!realm) water.replace(surfaces);
    },
    setRealm(next) {
      const was = realm;
      realm = next;
      if (was?.surfaces === next?.surfaces) return;
      water.replace(next?.surfaces ?? openWater);
      openSky.choose(next ? 'under' : 'over');
      realmLight.hang(openSky.uniforms.keyFrom.value, next);
      // Whoever has just come in or gone out has eyes for this light already.
      lastSeconds = Number.NaN;
      eye.forget();
    },
    connect(events) {
      disconnect();
      // The interpolated camera owns the boundary. Fixed-step dive events can
      // arrive just before entry or after surfacing.
      unsubscribeMedium = events.on('player:medium-changed', ({ medium, depth, around }) => {
        // From a dry room on the sea bed, everything past the glass is still underwater.
        eyesWet = medium === 'water' || around !== undefined;
        eyesDepth = around ?? depth;
        sheltered = around !== undefined;
        if (outside === null) plunge(eyesWet, eyesDepth);
      });
      unsubscribeDive = events.on('player:dive-changed', ({ depth }) => {
        // Water in an airlock says nothing about how deep the airlock is.
        if (sheltered) return;
        eyesDepth = depth;
        if (outside === null) readDepth(depth);
      });
      bus = events;
    },
    setWeather(weather) {
      atmosphere.setWeather(weather);
      still = weather.reducedMotion ?? false;
      seaLight.dive.reduce(still);
      water.setReducedMotion(still);
    },
    followSky(sky, dt, { roof, lit, reducedMotion, bright, ground, places, reaches }) {
      place.apply(look.read(sky, bright ? 1 : 0), places, reaches);
      if (submerged && gloom) {
        look.sea *= 1 - DUSKY * gloom;
        look.beam *= 1 - SHADED * gloom;
      }
      const flash = reducedMotion ? 0 : sky.flash;
      ({ local } = sky);
      if (local && !realm) weatherLight(look, local, flash);
      if (realm)
        realmLight.apply(
          look,
          realm,
          camera.position.toArray(),
          dt,
          reducedMotion,
          local?.breath ?? 0,
        );
      // The rooms under the floor of the sea know neither the hour nor the place over them.
      const under = submerged ? roomShare(seaLight.uniforms.seaEyeDepth.value) : 0;
      seaLight.dive.uniforms.seaTint.value.copy(place.sea).lerp(plain, under);
      if (local) {
        const { seaTint, seaStain } = seaLight.dive.uniforms;
        const open = submerged ? 1 - under : 0;
        weatherWater(local, open, seaTint.value, seaStain.value, seaLight.murk);
      } else seaLight.murk.set(0, 0, 0);
      if (submerged) seaLight.murk.addScaledVector(place.murk, 1 - under);
      if (wellLook?.silt) seaLight.murk.addScaledVector(STIRRED, wellLook.silt);
      if (submerged && gloom) seaLight.murk.addScaledVector(GLOOM, gloom);
      const pixel = (camera.fov * Math.PI) / 180 / tall();
      atmosphere.follow(look, sky, reducedMotion, pixel);
      daylight?.apply(look, flash);
      // The sea is slower than the wind: it gets up behind it, and lies down long after it.
      water.setWeather(Math.max(0.6 * sky.wind, 0.25 + 0.75 * (sky.sea ?? 0)), sky.rain);
      // Stone wets in under a minute and takes a few to dry. A sleeper wakes to it settled.
      const jumped = !(Math.abs(sky.seconds - lastSeconds) < 5);
      lastSeconds = sky.seconds;
      wet = jumped
        ? sky.rain
        : wet + (sky.rain - wet) * (1 - Math.exp(-dt / (sky.rain > wet ? 14 : 75)));
      relief.wetness.value = wet < 0.01 ? 0 : wet;
      relief.wetSheen.value.copy(look.horizon);
      relief.wetFall.value = reducedMotion ? 0 : sky.rain;
      if (sky.rain > 0) relief.wetTime.value = (relief.wetTime.value + dt) % 600;
      const level = 0.7 * (look.keyPower / 3.7) + 0.3 * (look.fillPower / 1.34);
      const { x, y, z } = camera.position;
      const open = openSky.at(x, y, z);
      if (jumped || eyeWas.distanceToSquared(camera.position) > 400) eye.forget();
      eyeWas.copy(camera.position);
      const depth = submerged ? seaLight.uniforms.seaEyeDepth.value : 0;
      eye.look(
        dt,
        { day: level, night: look.dark, open, depth, under, lit },
        { fear: fright, bright, still: reducedMotion },
      );
      openSky.uniforms.skySeen.value = eye.seen;
      const wider = eye.exposure(glare);
      renderer.toneMappingExposure *= wider / gape;
      gape = wider;
      const own = outside === null && !reducedMotion;
      marking.flash = own ? Math.max(flash, 0.7 * (sky.glow?.light ?? 0)) : 0;
      marking.dark = own ? eye.tuned : 0;
      // The lids already know whether anything stands before it, a hand or a cloud.
      marking.sun = own && !submerged ? glare : 0;
      marking.way.fromArray(sky.sun);
      if (!own) retina.clear();
      view.setLight(
        seaLight.rooms.lit() *
          Math.min(1.1, 0.16 + 0.84 * level * (0.2 + 0.8 * MathUtils.smoothstep(open, 0, 0.5))),
        look.dark,
        lit,
        under,
        roomHands(
          seaLight.uniforms.seaEyeDepth.value,
          seaLight.rooms.past(),
          deepHands,
        ).multiplyScalar(seaLight.rooms.lit()),
      );
      const closed = closedAt(open);
      if (rich) {
        view.surround({
          sky: look.sky,
          ground: look.ground,
          key: look.key,
          sun: look.keyDirection,
          beam: look.beam * (1 - closed),
          depth,
          eyes: camera.quaternion,
          share: lit ? 0 : (1 - under) * (1 - 0.5 * closed),
        });
        const next = moodOf({
          night: look.dark,
          low: look.low,
          mist: sky.mist,
          rain: sky.rain,
          gloom: sky.gloom,
          closed,
          lit,
          wet: submerged,
          depth,
          under,
          dazed: outside === null ? eye.dazed : 0,
        });
        mood = towards(jumped ? next : (mood ?? PLAIN), next, 1 - Math.exp(-dt / 0.8));
        beams.sun.copy(look.sunDirection);
        // Down there it has a few metres of water to show itself in, and then it is lost in all of it.
        beams.power =
          look.beam *
          (submerged ? 0.9 * Math.exp(-0.07 * depth) * (1 - under) : 0.7 + 0.6 * look.low);
      } else mood = null;
      if (sky.rain > 0.02 && !submerged) {
        if (!rain) {
          rain = createRain(scene);
          rain.setDetail(quality.preset !== 'low');
          rain.setRoom(longRoom);
        }
        const { gust = sky.wind } = sky;
        gale[0] = sky.drift[0] * gust * 6;
        gale[1] = sky.drift[1] * gust * 6;
        rain.update(
          reducedMotion ? dt * 0.35 : dt,
          camera,
          sky.rain,
          gale,
          look.cloudLit,
          roof,
          ground,
        );
      } else rain?.hide();
      if (local && local.dust > 0.02 && !submerged) {
        const { wind, drift } = sky;
        const amount = dustOn({ dust: local.dust, wind, drift }, blown);
        dust?.update(reducedMotion ? dt * 0.35 : dt, amount, blown, look.horizon, roof || lit);
      } else dust?.hide();
      const bare = !submerged && !roof && !lit && !view.inCockpit && outside === null;
      if (!visor && bare && sky.rain > 0.02)
        visor = createVisor((glass) => {
          view.addGlass(glass);
        });
      visor?.update(
        dt,
        bare ? sky.rain : 0,
        submerged || view.inCockpit || outside !== null,
        reducedMotion,
        camera.aspect,
        look.horizon,
        look.ground,
      );
    },
    showStrain({ warmth, condition, temperature }, dt, bare, reducedMotion) {
      const ice = bare ? MathUtils.smoothstep(0.5 - warmth, 0, 0.45) : 0;
      const chill = bare && !submerged ? MathUtils.smoothstep(7 - temperature, 0, 9) : 0;
      const harm = MathUtils.smoothstep(0.62 - condition, 0, 0.62);
      if (!frost) {
        if (ice + chill + harm < 0.02) return;
        frost = createFrost((glass) => {
          view.addGlass(glass);
        });
      }
      // Ice is only as bright as what falls on the mask, and the sea takes that, red first.
      frostLight.copy(look.horizon);
      frostLight.r *= Math.exp(-0.11 * immersion);
      frostLight.g *= Math.exp(-0.05 * immersion);
      frostLight.b *= Math.exp(-0.045 * immersion);
      frost.update(dt, ice, chill, harm, reducedMotion, camera.aspect, frostLight);
    },
    advanceWeather(dt) {
      passed += dt;
      // The water depth arrives in metre bands. Ease between them without polling the world.
      const goal = target > 0 && over ? Math.max(0.5, target - over) : target;
      if (airExposure !== undefined && immersion !== goal) {
        const delta = goal - immersion;
        applyImmersion(Math.abs(delta) < 0.0001 ? goal : goal - delta * Math.exp(-8 * dt));
      }
      atmosphere.advance(dt);
      seaLight.dive.advance(dt);
      water.advance(dt);
      roomWater.advance(dt, camera.position, still);
      drift.update(
        camera.position,
        dt,
        tall(),
        view.inCockpit && outside === null ? 1.5 : 0.4,
        still,
        local,
      );
    },
    renderer,
    scene,
    camera,
    get lines() {
      return canvas.height;
    },
    get quality() {
      return quality;
    },
    add(object: Object3D, layer: RenderLayer = 'world') {
      if (layer === 'viewmodel') {
        if (warmed) {
          prepare(renderer, object, view.camera, view.scene);
          delivery.queue(object);
        }
        view.add(object);
        return;
      }
      if (layer === 'signs') {
        object.traverse((child) => {
          child.layers.set(LAYER_INDEX.signs);
        });
        signs.add(object);
        scene.add(object);
        // Drawn without the scene, they have none of its lights either.
        prepare(renderer, object, camera, new Scene());
        return;
      }
      const index = LAYER_INDEX[layer];
      const settle = (child: Object3D) => {
        child.layers.set(index);
        bothSides.take(child);
        applyHeightFog(child, water.light, relief, openSky);
        detail.register(child);
        further.register(child);
      };
      object.traverse((child) => {
        settle(child);
        // Some groups lay out their members only when somebody comes near.
        if (child.userData[GROWS])
          child.addEventListener('childadded', ({ child: late }) => {
            late.traverse(settle);
            if (!warmed) return;
            arrivals.add(late);
            delivery.queue(late);
          });
      });
      if (warmed) {
        arrivals.add(object);
        delivery.queue(object);
      }
      scene.add(object);
      if (!warmed) headStart?.add(object);
    },
    remove(object: Object3D) {
      signs.remove(object);
      arrivals.drop(object);
      delivery.drop(object);
      object.traverse((child) => {
        detail.remove(child);
        further.forget(child);
      });
      view.remove(object);
      scene.remove(object);
    },
    setQuality(preset: QualityPreset) {
      if (preset === quality.preset) return;
      quality = QUALITY_PRESETS[preset];
      governor.setQuality(quality);
      resize();
      bus?.emit('engine:quality-changed', { preset });
    },
    heldLight: view.light,
    behindGlass() {
      return frame?.soften(renderer) ?? null;
    },
    setCockpit(on) {
      view.setCockpit(on);
    },
    raiseSea(waves) {
      water.raise(waves);
    },
    partSea(well, look) {
      wellLook = look;
      water.part(well, look);
    },
    setSeaLamp(lamp) {
      drift.setLamp(lamp);
    },
    setSeaGlows(glows, pulse) {
      seaLight.rooms.set(glows, pulse);
    },
    setSeaFires(fires) {
      seaLight.rooms.burn(fires);
    },
    setSeaRooms(rooms) {
      drift.setRooms(rooms, camera.position);
    },
    setDryRoom(frame, roofed = null) {
      water.setDryRoom(frame);
      longRoom = roofed;
      rain?.setRoom(roofed);
      drift.setCabin(roofed);
    },
    setRoomWater(room) {
      roomWater.set(room);
      return !!frame;
    },
    get outside() {
      return outside !== null;
    },
    setOutside(depth) {
      const before = outside;
      outside = depth;
      if (depth === null) {
        if (before !== null) plunge(eyesWet, eyesDepth);
      } else if (before === null || depth > 0 !== submerged) plunge(depth > 0, depth);
      else if (depth > 0) readDepth(depth, true);
    },
    setDescent(descent) {
      over = descent?.over ?? 0;
      seaLight.shroud(descent?.murk ?? 0);
    },
    setGloom(share) {
      gloom = share;
    },
    reel(split, swim, seconds) {
      frame?.reel(split, swim, seconds);
    },
    dazzle(next) {
      glare = next;
    },
    feel(afraid, close) {
      fright = afraid;
      near = close;
    },
    setScreen(next) {
      marking.screen = next;
    },
    get dazed() {
      return outside === null ? eye.dazed : 0;
    },
    setOwnEyes(next) {
      faceLight.set(frame ? next : null);
    },
    shine(at, way, power) {
      // Nothing shines over what they hold before their eyes to read.
      if (outside === null && near < 0.5) faceLight.shine(camera, at, way, power);
    },
    setReflection(next) {
      looking.set(frame ? next : null);
    },
    photograph(share) {
      return shutter.ask(share);
    },
    setSeaShade(spine, half = 1, depth = 0.5) {
      seaLight.shade(spine, half, depth);
    },
    setScanLight(light) {
      scanGlow.set(light);
    },
    readyScanLight(ways) {
      scanGlow.ready(ways);
    },
    takeGlimpse() {
      return frame && outside === null ? sights.want() : Promise.resolve(null);
    },
    setVision(next) {
      vision = next;
    },
    loadGently() {
      turns.begin();
    },
    async warm() {
      // A software renderer draws the first view no slower for having waited, only later. It makes
      // the simpler shapes a few at a time, between its first frames.
      if (software) return;
      const done = (what: string) => performance.mark(`loaded: ${what}`);
      headStart?.end();
      let early: Promise<boolean> | undefined;
      // Simpler shapes for everything that is here already, while nobody is waiting on a frame.
      const simplify = () => {
        scene.traverse((object) => {
          detail.prepare(object);
        });
        detail.advance(Infinity);
      };
      const rest = headStart?.rest() ?? [];
      // Asking for many shaders at once takes the driver a while, too.
      if (turns.gentle)
        await turns.deal(rest, (some) => {
          for (const part of some) renderer.compile(part, camera, scene);
        });
      await warmScene(renderer, scene, camera, {
        async meanwhile() {
          for (const part of rest) firstDraws.owe(part);
          curtains.warm(renderer);
          scanGlow.warm(renderer);
          roomWater.compile(renderer);
          sights.compile(renderer);
          renderer.compile(view.scene, view.camera);
          await breath();
          simplify();
          await breath();
          done('simpler shapes');
          await delivery.stock(renderer, scene, turns.deal, detail.made());
          await delivery.stock(renderer, view.scene, turns.deal);
          await breath();
          await turns.deal(picturesOf(renderer, scene), (some) => {
            for (const one of some) renderer.initTexture(one);
          });
          done('shapes and pictures sent');
          // This one draws, and so it waits until the driver has built what it draws with.
          frame?.warm(renderer);
        },
        waiting: () => {
          firstDraws.advance();
        },
        async built() {
          done('shaders of the world');
          // The first picture takes seconds. The driver builds these on the side meanwhile.
          early = standIns?.prepare(Infinity);
          if (turns.gentle) await firstDraws.finish();
        },
        show: () => world(once),
      });
      // Some only take their finest shape when they are first seen.
      simplify();
      await delivery.stock(renderer, scene, turns.deal, detail.made());
      done('first picture of everything');
      await warmScene(renderer, view.scene, view.camera, { show: () => hands(once) });
      await delivery.stock(renderer, view.scene, turns.deal);
      done('hands');
      await shorten(early);
      done('short shaders');
      for (const program of renderer.info.programs ?? []) known.add(program);
      warmed = true;
    },
    async warmRest() {
      // Some only came once time went by, and may not have been in view since.
      const late = software ? [] : strangers(renderer, scene, known);
      const show: Show = (draw) =>
        turns.deal(late, (some) => {
          draw(() => {
            solos[0].show(some);
          });
        });
      if (late.length) await show(once);
      known.clear();
      if (!software) for (const each of [curtains, retina]) each.use(renderer);
      await shorten(undefined, show);
      standIns?.settle();
      for (const solo of solos) solo.dispose();
      turns.end();
    },
    stats(): RenderStats {
      const { render, memory } = renderer.info;
      return {
        drawCalls: render.calls,
        ...(standIns && { shorter: standIns.made }),
        triangles: render.triangles,
        geometries: memory.geometries,
        textures: memory.textures,
        sharpness: resolution,
      };
    },
    async measure() {
      await standIns?.audition(() => {
        this.render();
      });
      await standIns?.buildDuringPlay();
      return audit.start();
    },
    keepSharp(on) {
      sharp = on;
      fit();
    },
    timeCard: () => audit.time(),
    audit,
    render() {
      if ((window.devicePixelRatio || 1) !== lastDpr) resize();
      if (vision) {
        vision.draw(renderer);
        return;
      }
      seaLight.dive.focus(camera.position.x, camera.position.z, camera.position.y);
      water.ride(camera.position);
      camera.updateMatrixWorld();
      pictured.setFromProjectionMatrix(
        looks.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
      );
      seaLight.settle(camera.position, immersion, water.lifted(camera.position), (at, radius) =>
        pictured.intersectsSphere(ball.set(centre.set(...at), radius)),
      );
      // Tighten the world view for one beat. Never write the player's
      // orientation or leave a changed projection for aiming or the kit.
      const hold = seaLight.dive.uniforms.stageLight.value.y;
      const low = quality.preset === 'low';
      const originalZoom = camera.zoom;
      const originalFar = camera.far;
      // Keep the entire overhead window and the 44 m site light fade.
      // Beyond this the water column has already lost all contrast.
      if (low && immersion > 0) camera.far = Math.min(originalFar, 56 + immersion);
      if (hold > 0 && immersion > 0) camera.zoom *= 1 + 0.16 * hold;
      const changed = originalZoom !== camera.zoom || originalFar !== camera.far;
      if (changed) camera.updateProjectionMatrix();
      const { far } = camera;
      camera.updateMatrixWorld();
      sea.level = water.level;
      sea.depth = immersion > 0 ? seaLight.uniforms.seaEyeDepth.value : 0;
      sea.sight = clearSight(sea.depth);
      sea.window = camera.position.y < sea.level ? water.window(sea.depth) : 0;
      // Only worth finding out for a picture in which anything could show through.
      const out = sea.window > 0 ? water.window(sea.depth, GLINTS) : 0;
      sea.out = seesOut(camera, out) ? out : 0;
      seaLight.uniforms.seaWindow.value = sea.window;
      sea.haze = 255 / atmosphere.airFogScale.value;
      // From inside a well there is water on every side, and no surface to leave things out behind.
      const parted = water.inWell(camera.position);
      const flood = seaLight.uniforms.seaCount.value > 0 && !parted ? sea : null;
      if (immersion > 0 && seaLight.shafts())
        curtains.draw(renderer, camera, Math.round(canvas.width * resolution), tall());
      if (outside === null) {
        looking.draw(renderer, camera, Math.round(canvas.width * resolution), tall());
        faceLight.draw(renderer);
      }
      const target = frame?.open(renderer, resolution);
      const piece = (draw: () => void) => {
        if (frame) frame.unfinished(draw);
        else draw();
      };
      const auto = scene.matrixWorldAutoUpdate;
      const surface = water.root.visible;
      try {
        // Drawing it would also stop the graphics card halfway, for a copy of the picture so far.
        if (flood && !water.standing && !surfaceShows(camera, sea.depth, sea.sight))
          water.root.visible = false;
        settle(scene);
        arrivals.advance(renderer, scene, camera);
        scene.matrixWorldAutoUpdate = false;
        if (frame && target) {
          renderer.setTransparentSort(transparentOrder(water.level, submerged, water.root));
          water.look(
            renderer,
            camera,
            submerged,
            target,
            (eye, height, draw) => {
              detail.begin(eye, height, flood, true);
              try {
                draw();
              } finally {
                detail.end();
              }
            },
            (into) => {
              const needed = !submerged || detail.breaks();
              if (needed) frame.copy(renderer, into);
              return needed;
            },
          );
        }
        detail.begin(camera, target?.height ?? canvas.height, flood);
        const world = () => {
          renderer.render(scene, camera);
        };
        const more = outside === null && view.filled && !spared?.bareHands;
        const lit = !!target && scanGlow.on;
        const signed = signs.shown;
        piece(world);
        // Their eyes keep the picture as it is before anything is laid over it for the player.
        const wakes = outside === null && passed > 0 && wakeful(marking);
        if (frame && target && (lit || signed) && wakes)
          signs.keep(target, (into) => {
            frame.copy(renderer, into);
          });
        if (frame && target && lit)
          scanGlow.draw(
            renderer,
            camera,
            target,
            (into) => {
              frame.copy(renderer, into, true);
            },
            piece,
          );
        if (signed) {
          piece(() => {
            withSigns(() => {
              signs.draw(renderer, camera);
            });
          });
        }
        if (wakes && (lit || signed))
          withSigns(() => {
            const glows = lit
              ? () => {
                  scanGlow.again(renderer, camera);
                }
              : null;
            signs.find(renderer, camera, glows);
          });
        if (shutter.wanted && more) shutter.take(renderer, frame, scene, camera);
        else shutter.refuse();
      } finally {
        water.root.visible = surface;
        scene.matrixWorldAutoUpdate = auto;
        detail.end();
        if (changed) {
          camera.zoom = originalZoom;
          camera.far = originalFar;
          camera.updateProjectionMatrix();
        }
      }
      detail.advance();
      delivery.advance(renderer);
      thrifty ||= sendOnce(renderer);
      standIns?.advance();
      if (sights.wanted)
        frame?.lend(renderer, (drawn) => {
          sights.take(renderer, drawn, camera.near, far, camera.fov);
        });
      // Only what is held is told apart from the world, so without it nothing is smeared.
      const mine = outside === null;
      const smear = mine && view.filled ? sweep.trail(camera) : null;
      const apart = !!smear || (mine && view.filled && (near > 0 || !!mood));
      if (apart) frame?.hold(renderer);
      if (spared?.bareHands) {
        // Only to find out what those cost.
      } else if (frame && outside === null && view.filled && roomWater.shows) {
        // The mask is dry on the inside. With the water laid over it as well, its soft edge would
        // count as something that stands before the water, and leave a dry border all round the view.
        frame.unfinished(() => {
          view.draw(renderer, camera.fov, 'hands');
          frame.overlay(renderer, roomWater, (drawn) => {
            roomWater.prepare(drawn, camera, view.camera);
          });
        });
        piece(() => {
          view.draw(renderer, camera.fov, 'glass');
        });
      } else if (outside === null)
        piece(() => {
          view.draw(renderer, camera.fov);
        });
      if (!frame) return;
      frame.finish(renderer);
      if (mine && frame.picture)
        retina.take(renderer, frame.picture, passed, marking, camera, signs.bare());
      passed = 0;
      frame.see({
        rods: mine ? eye.rods : 0,
        fear: mine ? fright : 0,
        near: mine ? near : 0,
        marks: mine ? retina.marks : null,
      });
      if (mood && !spared?.raw) aimRays();
      frame.light(spared?.raw ? null : mood, rays);
      frame.show(renderer, smear, apart);
    },
    sweep(on, hull, dt) {
      // From outside, the craft stays where it is in the picture and only the land goes by.
      if (on && frame && outside === null) sweep.follow(camera, hull, dt);
      else sweep.stop();
    },
    enrich(on) {
      rich = on;
    },
    pace(seconds) {
      // Whatever they dream says nothing about how long the world takes.
      if (audit.running) audit.feed(seconds);
      else if (frame && !vision && !sharp && governor.feed(seconds)) fit();
    },
    resize,
    dispose() {
      window.removeEventListener('resize', resize);
      observer.disconnect();
      disconnect();
      bus = undefined;
      releaseSky?.();
      view.dispose();
      scene.traverse((object) => {
        detail.remove(object);
      });
      detail.dispose();
      delivery.dispose();
      frame?.dispose();
      retina.dispose();
      signs.dispose();
      looking.dispose();
      faceLight.dispose();
      shutter.dispose();
      scanGlow.dispose();
      roomWater.dispose();
      sights.dispose();
      curtains.dispose();
      openSky.dispose();
      relief.dispose();
      rain?.dispose();
      dust?.dispose();
      visor?.dispose();
      frost?.dispose();
      daylight?.dispose();
      seaLight.dispose();
      water.dispose();
      drift.dispose();
      headStart?.end();
      for (const solo of solos) solo.dispose();
      standIns?.dispose();
      further.clear();
      atmosphere.dispose();
      resources.dispose();
    },
  };
}

export function createRenderSystem(
  service: ThreeRenderService,
  basinReducedMotion?: () => boolean,
  bright: () => boolean = () => false,
  blur: () => boolean = () => false,
  hull: () => Quaternion | null = () => null,
  rich: () => boolean = () => true,
): GameSystem {
  let lastMotion: boolean | undefined;
  let clock: GameClock | undefined;
  let removeMenu: (() => void) | undefined;
  let services: GameServices | undefined;
  let roofIn = 0;
  let roof = false;
  let room = false;
  let offShelter: (() => void) | undefined;
  const up = [0, 1, 0] as const;
  const eye: [number, number, number] = [0, 0, 0];
  const ground: Landing = (x, z) => {
    // Whoever is dry below the level of the sea is under the land, and so is the rain round them.
    const { y } = services?.render.camera.position ?? { y: 0 };
    const land = services?.world.heightAt(x, z, y < -2 ? y : undefined) ?? null;
    if (land === null) return null;
    eye[0] = x;
    // Close under the surface, where waves still count.
    eye[1] = Math.max(land, -1);
    eye[2] = z;
    return services?.world.sampleWater(eye).surfaceY ?? land;
  };
  function follow(game: GameServices, dt: number, reducedMotion: boolean) {
    if (!game.sky) return;
    const indoors = room && !service.outside;
    game.render.camera.position.toArray(eye);
    const places = game.world.presenceAt?.(eye) ?? [];
    roofIn -= dt;
    if (roofIn <= 0 && (game.sky.rain > 0.02 || (game.sky.local?.dust ?? 0) > 0.02)) {
      roofIn = 0.25;
      roof = indoors || game.physics.raycast(eye, up, 24, ['built', 'terrain']) !== null;
    }
    service.followSky(game.sky, dt, {
      roof,
      lit: indoors,
      reducedMotion,
      bright: bright(),
      ground,
      places,
      reaches: game.world.reachesAt?.(eye) ?? [],
    });
    if (game.survival) service.showStrain(game.survival, dt, !indoors, reducedMotion);
  }
  return {
    id: 'render',
    order: SYSTEM_ORDER.render,
    async init(game) {
      services = game;
      clock = services.clock;
      offShelter = services.bus.on('shelter:changed', ({ inside, powered }) => {
        room = inside && powered;
      });
      service.connect(services.bus);
      service.setWaterSurfaces(services.world.waterSurfaces ?? []);
      const { installDebugMenu } = await import('./debug-menu');
      removeMenu = installDebugMenu(services, {
        teleport: import.meta.env.DEV || new URLSearchParams(window.location.search).has('debug'),
      });
    },
    update: (dt) => {
      // Settings can change on restore or while paused. Keep manual overrides
      // until the preference actually changes.
      const reducedMotion = basinReducedMotion?.();
      if (reducedMotion !== undefined && reducedMotion !== lastMotion) {
        lastMotion = reducedMotion;
        service.setWeather({
          dusk: 0.45,
          fogScale: 1.08,
          particles: 0.5,
          wind: [0.18, -0.07],
          reducedMotion,
        });
      }
      service.enrich(rich());
      if (services) follow(services, clock?.paused ? 0 : dt, reducedMotion ?? false);
      service.pace(dt);
      if (!clock?.paused) service.advanceWeather(dt);
      service.sweep(blur() && !reducedMotion, hull(), dt);
      service.audit.before();
      service.render();
      service.audit.after();
    },
    dispose: () => {
      offShelter?.();
      removeMenu?.();
      service.dispose();
    },
  };
}
