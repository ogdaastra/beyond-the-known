import {
  Color,
  ACESFilmicToneMapping,
  MathUtils,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  WebGLRenderer,
  type Object3D,
} from 'three';
import { createRouteDetail } from './route-detail';
import { createSiteLights } from './site-light';
import { bindBasinSky } from './basin-sky';
import { createViewLayer } from './view-model';
import { createRenderAssets } from './render-assets';
import {
  QUALITY_PRESETS,
  SYSTEM_ORDER,
  type EventBus,
  type DiscoveryDefinition,
  type GameClock,
  type GameServices,
  type GameSystem,
  type Presence,
  type QualityPreset,
  type QualitySettings,
  type RenderLayer,
  type RenderService,
  type RenderStats,
  type SkyService,
  type SurvivalService,
  type WaterSurface,
} from '../contracts';

import type { Footprint } from './contact-shade';
import { createRelief } from './coast-relief';
import type { CoveredSwim } from './passage-light';
import { createSeaLight } from './sea-light';
import { createWater } from './water';
import { createSeaDrift } from './sea-drift';
import { prepare, warmScene } from './warm';
import { createFurther } from './further';
import { drawsInSoftware } from './sea-view';
import { applyHeightFog, createAtmosphere } from './atmosphere';
import { createDaylight, SkyLook } from './daylight';
import { PlaceLight } from './place-light';
import { createRain, type Landing } from './rain';
import { createFrost } from './frost';
import { createVisor } from './visor';

import type { Weather } from './weather';

const LAYER_INDEX: Readonly<Record<Exclude<RenderLayer, 'viewmodel'>, number>> = {
  world: 0,
  effects: 1,
  debug: 2,
};
// Low draws at most 1080p at its resolution scale. Constrain the area before
// applying that scale so wide windows keep their full aspect ratio.
const LOW_PIXEL_RATIO = 2;
const LOW_DISPLAY_PIXELS = 1920 * 1080;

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
}

export interface ThreeRenderService extends RenderService {
  readonly diveLight: ReturnType<typeof createSeaLight>['dive'];
  readonly renderer: WebGLRenderer;
  readonly view: ReturnType<typeof createViewLayer>;
  enableBasin(
    stones: readonly Footprint[],
    passages: readonly CoveredSwim[],
    sites?: { bus: EventBus; discoveries: readonly DiscoveryDefinition[] },
  ): void;
  setWaterSurfaces(surfaces: readonly WaterSurface[]): void;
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
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;

  const scene = new Scene();
  const camera = new PerspectiveCamera(70, 1, 0.1, 5000);
  for (const index of Object.values(LAYER_INDEX)) camera.layers.enable(index);

  let quality: QualitySettings = QUALITY_PRESETS[initialPreset];

  const view = createViewLayer();
  let releaseSky: (() => void) | undefined;
  const resources = createRenderAssets(renderer);
  const seaLight = createSeaLight();
  const atmosphere = createAtmosphere(scene, seaLight);
  const relief = createRelief();
  const route = createRouteDetail();
  const software = drawsInSoftware(renderer) && !new URLSearchParams(location.search).has('passes');
  // Drawn in software, every shape costs far more than the change it hides.
  const further = createFurther(software ? 'low' : initialPreset);
  let warmed = false;
  let sites: ReturnType<typeof createSiteLights> | undefined;
  let still = false;
  const water = createWater(scene, atmosphere, seaLight);
  const drift = createSeaDrift(scene, seaLight);
  const look = new SkyLook();
  const place = new PlaceLight();
  let daylight: ReturnType<typeof createDaylight> | undefined;
  let rain: ReturnType<typeof createRain> | undefined;
  let visor: ReturnType<typeof createVisor> | undefined;
  let frost: ReturnType<typeof createFrost> | undefined;
  const frostLight = new Color();
  let wet = 0;
  let lastSeconds = Number.NaN;
  let submerged = false;
  let wasUnder = false;
  const gale: [number, number] = [0, 0];
  let unsubscribeMedium: (() => void) | undefined;
  let bus: EventBus | undefined;
  let lastDpr = 0;
  let unsubscribeDive: (() => void) | undefined;
  let airExposure: number | undefined;
  let immersion = 0;
  let sheltered = false;
  let target = 0;
  function applyImmersion(value: number) {
    immersion = value;
    atmosphere.setImmersion(value);
    if (airExposure !== undefined)
      renderer.toneMappingExposure = airExposure * (1 - (0.62 * value) / (value + 9));
  }
  function readDepth(depth: number, instant = false) {
    if (airExposure === undefined || !Number.isFinite(depth)) return;
    target = Math.min(512, Math.max(0, depth));
    if (instant || quality.preset === 'low') applyImmersion(target);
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
    renderer.shadowMap.enabled = quality.shadowDistance > 0;
    water.setQuality(quality.preset);
    relief.setDetail(quality.preset !== 'low');
    drift.setQuality(quality.preset);
    if (!software) further.setQuality(quality.preset);
    seaLight.uniforms.seaSteps.value =
      quality.preset === 'low' || software ? 3 : quality.preset === 'high' ? 14 : 9;
    sites?.setDetail(quality.preset !== 'low');
    rain?.setDetail(quality.preset !== 'low');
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
    enableBasin(stones, passages, content) {
      seaLight.passages.replace(passages);
      if (!daylight) {
        daylight = createDaylight();
        scene.add(daylight.fill, daylight.key);
      }
      atmosphere.setGrain(relief.grain);
      water.setRippleMap(relief.grain);
      if (content)
        sites ??= createSiteLights(
          scene,
          content.bus,
          content.discoveries,
          relief,
          seaLight.dive.uniforms,
        );
      sites?.setDetail(quality.preset !== 'low');
      relief.bake(stones, sites?.field);
      releaseSky ??= bindBasinSky(resources.assets, atmosphere.setPanorama);
    },
    assets: resources.assets,
    setWaterSurfaces(surfaces) {
      water.replace(surfaces);
    },
    connect(events) {
      disconnect();
      // The interpolated camera owns the boundary. Fixed-step dive events can
      // arrive just before entry or after surfacing.
      unsubscribeMedium = events.on('player:medium-changed', ({ medium, depth, around }) => {
        // From a dry room on the sea bed, everything past the glass is still underwater.
        const wet = medium === 'water' || around !== undefined;
        sheltered = around !== undefined;
        submerged = wet;
        if (wet) {
          airExposure ??= renderer.toneMappingExposure;
          readDepth(around ?? depth, true);
        } else {
          applyImmersion(0);
          airExposure = undefined;
        }
        atmosphere.setMedium(wet ? 'water' : 'air');
      });
      unsubscribeDive = events.on('player:dive-changed', ({ depth }) => {
        // Water in an airlock says nothing about how deep the airlock is.
        if (!sheltered) readDepth(depth);
      });
      bus = events;
    },
    setWeather(weather) {
      atmosphere.setWeather(weather);
      still = weather.reducedMotion ?? false;
      seaLight.dive.reduce(still);
      water.setReducedMotion(still);
    },
    followSky(sky, dt, { roof, lit, reducedMotion, bright, ground, places }) {
      place.apply(look.read(sky, bright ? 1 : 0), places);
      seaLight.dive.uniforms.seaTint.value.copy(place.sea);
      const flash = reducedMotion ? 0 : sky.flash;
      const pixel = (camera.fov * Math.PI) / 180 / Math.max(1, canvas.height);
      atmosphere.follow(look, sky, reducedMotion, pixel);
      daylight?.apply(look, flash);
      water.setWeather(sky.wind, sky.rain);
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
      view.setLight(Math.min(1.1, 0.16 + 0.84 * level), look.dark, lit);
      if (sky.rain > 0.02 && !submerged) {
        if (!rain) {
          rain = createRain(scene);
          rain.setDetail(quality.preset !== 'low');
        }
        gale[0] = sky.drift[0] * sky.wind * 6;
        gale[1] = sky.drift[1] * sky.wind * 6;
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
      const bare = !submerged && !roof && !lit && !view.inCockpit;
      if (!visor && ((bare && sky.rain > 0.02) || wasUnder))
        visor = createVisor((glass) => {
          view.addGlass(glass);
        });
      if (wasUnder && !submerged && !view.inCockpit) visor?.soak();
      wasUnder = submerged;
      visor?.update(
        dt,
        bare ? sky.rain : 0,
        submerged || view.inCockpit,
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
      // The water depth arrives in metre bands. Ease between them without polling the world.
      if (airExposure !== undefined && immersion !== target) {
        const delta = target - immersion;
        applyImmersion(Math.abs(delta) < 0.0001 ? target : target - delta * Math.exp(-8 * dt));
      }
      sites?.advance(dt, still);
      atmosphere.advance(dt);
      seaLight.dive.advance(dt);
      water.advance(dt);
      drift.update(camera.position, dt, canvas.height, view.inCockpit ? 1.5 : 0.4, still);
    },
    renderer,
    scene,
    camera,
    get quality() {
      return quality;
    },
    add(object: Object3D, layer: RenderLayer = 'world') {
      if (layer === 'viewmodel') {
        if (warmed) prepare(renderer, object, view.camera, view.scene);
        view.add(object);
        return;
      }
      const index = LAYER_INDEX[layer];
      object.traverse((child) => {
        child.layers.set(index);
        applyHeightFog(child, water.light, relief);
        route.register(child);
        further.register(child);
      });
      if (warmed) prepare(renderer, object, camera, scene);
      scene.add(object);
    },
    remove(object: Object3D) {
      object.traverse((child) => {
        route.remove(child);
        further.forget(child);
      });
      view.remove(object);
      scene.remove(object);
    },
    setQuality(preset: QualityPreset) {
      if (preset === quality.preset) return;
      quality = QUALITY_PRESETS[preset];
      resize();
      bus?.emit('engine:quality-changed', { preset });
    },
    setCockpit(on) {
      view.setCockpit(on);
    },
    setSeaLamp(lamp) {
      drift.setLamp(lamp);
    },
    setSeaRooms(rooms) {
      drift.setRooms(rooms, camera.position);
    },
    setSeaShade(spine, half = 1, depth = 0.5) {
      seaLight.shade(spine, half, depth);
    },
    async warm() {
      // A software renderer draws the first view no slower for having waited, only later.
      if (software) return;
      await warmScene(renderer, scene, camera);
      await warmScene(renderer, view.scene, view.camera);
      warmed = true;
    },
    stats(): RenderStats {
      const { render, memory } = renderer.info;
      return {
        drawCalls: render.calls,
        triangles: render.triangles,
        geometries: memory.geometries,
        textures: memory.textures,
      };
    },
    render() {
      if ((window.devicePixelRatio || 1) !== lastDpr) resize();
      seaLight.dive.focus(camera.position.x, camera.position.z, camera.position.y);
      seaLight.passages.focus(camera.position.x, camera.position.z);
      if (immersion > 0) seaLight.settle(camera.position, immersion);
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
      // Sorting out what is in view costs a slow machine less than drawing it. A fast one, more.
      if (low || software) route.begin(camera, canvas.height, low);
      try {
        water.look(renderer, camera, submerged, !low && !software);
        renderer.render(scene, camera);
      } finally {
        route.end();
        if (changed) {
          camera.zoom = originalZoom;
          camera.far = originalFar;
          camera.updateProjectionMatrix();
        }
      }
      view.draw(renderer, camera.fov);
    },
    resize,
    dispose() {
      window.removeEventListener('resize', resize);
      observer.disconnect();
      disconnect();
      bus = undefined;
      releaseSky?.();
      view.dispose();
      scene.traverse(route.remove);
      sites?.dispose();
      relief.dispose();
      rain?.dispose();
      visor?.dispose();
      frost?.dispose();
      daylight?.dispose();
      seaLight.dispose();
      water.dispose();
      drift.dispose();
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
    const land = services?.world.heightAt(x, z) ?? null;
    if (land === null) return null;
    eye[0] = x;
    eye[1] = land;
    eye[2] = z;
    return services?.world.sampleWater(eye).surfaceY ?? land;
  };
  function follow(game: GameServices, dt: number, reducedMotion: boolean) {
    if (!game.sky) return;
    game.render.camera.position.toArray(eye);
    const places = game.world.presenceAt?.(eye) ?? [];
    roofIn -= dt;
    if (roofIn <= 0 && game.sky.rain > 0.02) {
      roofIn = 0.25;
      roof = room || game.physics.raycast(eye, up, 24, ['static']) !== null;
    }
    service.followSky(game.sky, dt, {
      roof,
      lit: room,
      reducedMotion,
      bright: bright(),
      ground,
      places,
    });
    if (game.survival) service.showStrain(game.survival, dt, !room, reducedMotion);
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
      if (import.meta.env.DEV || new URLSearchParams(window.location.search).has('debug')) {
        const { installDebugMenu } = await import('./debug-menu');
        removeMenu = installDebugMenu(services);
      }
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
      if (services) follow(services, clock?.paused ? 0 : dt, reducedMotion ?? false);
      if (!clock?.paused) service.advanceWeather(dt);
      service.render();
    },
    dispose: () => {
      offShelter?.();
      removeMenu?.();
      service.dispose();
    },
  };
}
