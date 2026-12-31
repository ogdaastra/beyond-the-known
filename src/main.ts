/**
 * Composition root: the ONLY place where concrete implementations are chosen and wired.
 * Every other module depends on src/contracts interfaces.
 *
 * As each workstream lands its real implementation, swap the stub here in one line.
 */
import { BoxGeometry, Mesh, MeshStandardMaterial } from 'three';
import {
  SYSTEM_ORDER,
  audioCueId,
  itemId,
  discoveryId,
  entityId,
  regionId,
  puzzleId,
  saveSlotId,
  type DiscoveryId,
  type EntityId,
  type GameEventMap,
  type GameServices,
  type GameSystem,
  type InteractionVerb,
  type Mount,
  type AudioCueId,
  type LargeBody,
  type Looming,
  type ItemDefinition,
  type PuzzleId,
  type SurvivalMode,
  type Vec3,
} from './contracts';
import {
  GameLoop,
  MENU,
  PerfMonitor,
  SimulationClock,
  TypedEventBus,
  createContentService,
  mayMove,
  parseContent,
  type ContentFile,
  type ContentSet,
  giveTurn,
} from './core';
import { MemoryPersistence } from './persistence/memory-persistence';
import { createNullInput } from './player/null-input';
import keys from '../assets/audio/story-keys.ogg?url';
import texture from '../assets/audio/story-air.ogg?url';
import { StoryScore } from './audio/score';
import {
  createNullAudio,
  BrookVoice,
  holes,
  narrows,
  BodyVoice,
  DreamVoice,
  animalRecordings,
  FlowVoice,
  LargeBodies,
  HomeMusic,
  MachineVoices,
  Music,
  MusicDirector,
  Ears,
  Aloud,
  OwnSounds,
  Ringing,
  Space,
  UnderVoice,
  WebAudio,
  roarCues,
  PhotoVoice,
} from './audio';
import { DiscoveryEngine, Findings } from './discovery';
import { NightFind } from './gameplay/night-find';
import { puzzleSave } from './gameplay/puzzle-save';
import { shelfMechanism } from './gameplay/shelf-control';
import { basinMechanism } from './gameplay/mechanism';
import { EdgeLook } from './ui/edge-look';
import { TouchControls } from './ui/touch-controls';
import { createSaveSystem } from './ui/save-controls';
import { unaided } from './ui/difficulty';
import {
  IndexedPictures,
  IndexedSongs,
  MemoryPictures,
  migrateSection,
  packPictures,
  Persistence,
  sweepPictures,
  unpackPictures,
} from './persistence';
import { IndexedDBStore } from './persistence/slot-store';
import { Stoop } from './player/stoop';
import { Fingertrap } from './player/fingertrap';
import { Cradle } from './player/cradle';
import { Hitch } from './player/hitch';
import { RidersAir } from './riders-air';
import { SelfLikeness } from './player/figure/likeness';
import { castFrom } from './player/figure/rider';
import { Wardrobe } from './player/figure/wardrobe';
import { FirstPersonKit } from './player/first-person-kit';
import { HeadMotion } from './player/head-motion';
import { digits } from './player/arm-model';
import { SuitWear } from './player/suit-wear';
import { HandPrints } from './world/handprints';
import { BrowserInput, FirstPersonController, KeepStill } from './player';
import { LAND } from './player/player-save';
import { InteractionSystem, ScannerSystem } from './gameplay';
import type { PromptLabel } from './gameplay/interaction-system';
import { beatSource } from './gameplay/beat-source';
import { createInteractionPrompt } from './ui/interaction-prompt';
import { createHeightFieldPhysicsStub, createPhysicsSystem, createRapierPhysics } from './physics';
import {
  buildTestEnvironment,
  createDebugOrbitCameraSystem,
  createRenderSystem,
  createThreeRenderService,
} from './rendering';
import { withRelief } from './rendering/coast-relief';
import { Blackout, sightOf } from './rendering/blackout';
import { Eyelids } from './rendering/eyelids';
import { Sight } from './sight';
import { VisorFilm } from './rendering/visor-film';
import { MaskEyes } from './expedition/mask-eyes';
import { createCoastFinishes } from './rendering/materials/coast';
import { plantGeometry } from './rendering/materials/coastal';
import { createLandSkin } from './rendering/materials/land';
import { attachDrift } from './rendering/materials/drift';
import { cullTerrain } from './rendering/terrain-ranges';
import { storyReader } from './ui/reader';
import { attentionHud } from './ui/attention';
import { FirstBreath } from './first-breath';
import { FirstControls } from './ui/first-controls';
import { showEnding, showRecorder } from './ui/opening';
import { PadMenus } from './ui/pad-menu';
import { createPauseMenu } from './ui/pause-menu';
import { Settings } from './ui/settings';
import type { Launch } from './ui/launch';
import { createSpeedTest } from './ui/speed-test';
import { askForSpeedTest, forgetSpeedTest, speedTestAsked } from './ui/speed-flag';
import { DiveFeedback, diveReadout } from './gameplay/dive-feedback';
import { ScanFeedback } from './gameplay/scan-feedback';
import { ScanHighlight } from './gameplay/scan-highlight';
import { returnFlow, inReturnFlow } from './gameplay/return-flow';
import { SurveyGear } from './gameplay/gear';
import { FocusSites } from './gameplay/focus-sites';
import { Expedition, type Bench } from './expedition/expedition';
import { BuildPage } from './expedition/build-page';
import { CrawlSpray } from './expedition/crawl-spray';
import { Builder } from './expedition/builder';
import { habitatGround } from './expedition/habitat-ground';
import { resettle, type Survey } from './expedition/resettle';
import { Unstuck } from './expedition/unstuck';
import { Chimes } from './expedition/chimes';
import { HabitatSystem } from './expedition/habitat-system';
import { Shudder } from './expedition/shudder';
import { sinkHomes } from './expedition/sinking';
import { SinkingSystem } from './expedition/sinking/sinking-system';
import { HomeWalls } from './expedition/home-walls';
import { roofsOf } from './expedition/home-panes';
import { HomePage } from './expedition/home-page';
import { Reefs } from './expedition/reef';
import { HomeWatch } from './expedition/home-watch';
import { Bellows } from './expedition/bellows';
import { BellLines } from './expedition/bell-lines';
import { Darkroom } from './expedition/darkroom';
import { Decoys } from './expedition/decoys';
import { Deposits } from './expedition/deposits';
import { Lodes } from './expedition/lodes';
import { Waysides } from './expedition/wayside';
import { Fragments } from './expedition/fragments';
import { ItemFeed } from './expedition/item-feed';
import { Keepsakes } from './expedition/keepsakes';
import { LettingGo } from './expedition/letting-go';
import { LostGoods } from './expedition/lost-goods';
import { Outing } from './expedition/outing';
import { HULL, type Vessel } from './expedition/fleet';
import { OutingSystem } from './expedition/outing-system';
import { Regard } from './expedition/regard';
import { BenchMenu, type Maker, type OpenBench } from './expedition/bench-menu';
import { KitMenu } from './expedition/kit-menu';
import { Seat } from './expedition/seat';
import { showerHead } from './expedition/shower';
import { Printer } from './expedition/printer';
import { FabricatorMenu } from './expedition/fabricator-menu';
import { WallProjector } from './expedition/wall-projector';
import { WindowSelf } from './expedition/window-self';
import { Workshop } from './expedition/workshop';
import {
  SurveyCraft,
  cabinFeet,
  cabinLie,
  clearHull,
  craftOrigin,
  craftRoof,
  inCabin,
} from './expedition/survey-craft';
import { HandTools } from './expedition/hand-tools';
import { ToolCell } from './expedition/tool-cell';
import { LabPage } from './expedition/home-benches';
import type { Home } from './expedition/habitats';
import { nursery, warmNests } from './expedition/warm-nests';
import { BORN } from './wildlife/birth';
import { RaiseLife } from './wildlife/raise-life';
import { Breakers } from './expedition/breakers';
import { Horizons, type Shipyard } from './expedition/horizons';
import { Waking } from './expedition/waking';
import { Arrival } from './expedition/arrival';
import { Memories, Night, TIRED } from './dream';
import { FurnishPage, RefitPage } from './expedition/refit-page';
import { findLook } from './expedition/find-look';
import { LivingSamples } from './expedition/samples';
import { headgear } from './expedition/headgear';
import { HeavyInHand } from './expedition/heavy-in-hand';
import { SuppliesInHand } from './expedition/supplies-in-hand';
import { Atlases } from './expedition/atlases';
import { Breath } from './expedition/breath';
import { ClosedEyes } from './expedition/closed-eyes';
import { HeldBreath } from './expedition/held-breath';
import { LastAir } from './expedition/last-air';
import { LeftBreath } from './expedition/left-breath';
import { StandIn } from './expedition/stand-in';
import { DivingBell } from './expedition/bell/diving-bell';
import { bellSave } from './expedition/bell/save';
import { Cabs } from './expedition/cabs';
import { doorsBetween } from './expedition/doorways';
import { enclosureAt, floorAt, homeward } from './expedition/footing';
import { bareAt } from './expedition/furnishing';
import { machinesOf } from './expedition/habitat-machines';
import { Salvage } from './expedition/salvage';
import { Seeps } from './expedition/seeps';
import { PhotoWall } from './expedition/photo-wall';
import { OwnSongs } from './expedition/own-songs';
import { Photos } from './expedition/photos';
import { PhotosPage } from './expedition/photos-page';
import { Skimmer } from './expedition/skimmer';
import { Snapper, subjectOf } from './expedition/snapper';
import { SurvivalSystem, type Rescue } from './expedition/survival-system';
import { SwumLight } from './expedition/swum-light';
import { TripsPage } from './expedition/trips-page';
import { WayBack } from './expedition/way-back';
import { HeardVoice } from './audio/heard-voice';
import { OpenMic } from './audio/open-mic';
import { Whistling } from './expedition/whistle';
import { WhistledBack } from './expedition/whistled-back';
import { ChaseView } from './expedition/chase-view';
import { PaintMenu } from './expedition/livery/paint-menu';
import { craftClass } from './expedition/crafts';
import { TRACK } from './expedition/strider';
import { Striders } from './expedition/striders';
import { Vehicles } from './expedition/vehicles';
import {
  CityLife,
  DeepLife,
  Dealings,
  GiantLife,
  SlopeLife,
  Song,
  Tenants,
  FretLife,
  WindowLife,
  OpenLife,
  FarLife,
  LivingLand,
  LivingSea,
  type Shoal,
  Mimics,
  LostLife,
  NightLife,
  SearcherLife,
  ElderLife,
  Veils,
  drawable,
  drifters,
  likeness,
  sampledHerds,
  type LandSenses,
  type Lamp,
  WingLife,
} from './wildlife';
import { createMantle } from './rendering/materials/mantle';
import { makeFieldKit } from './rendering/materials/field-kit';
import { PlantScan, Scenery, Stir, coverMap } from './scenery';
import { createHudSystem } from './ui';
import { createTestWorld, createWorld, type StreamedWorld } from './world';
import { courtCradle, mountReturn, returnCradle, ringCradle } from './world/homeward';
import { buildShelf } from './world/shelf';
import { shelfLight } from './world/shelf/light';
import { buildShutter } from './world/shelf/weir';
import { controlsAt, mountBasin } from './world/basin';
import { BEAT, cityWind, cupPlaces, fins, mountCity, roofFins, updrafts } from './world/city';
import { cityControls } from './city-controls';
import { deepGrowth } from './deep-growth';
import { favourAt } from './shallow-growth';
import { farControls } from './far-controls';
import { soundingDangers } from './sounding-dangers';
import { soundingGrowth, soundingOpen } from './sounding-growth';
import { soundingLife } from './sounding-life';
import { localWeather } from './local-weather';
import { allRound } from './all-round';
import { brushPast } from './brush-past';
import { passingRock } from './passing-rock';
import { wetWeather } from './wet-weather';
import { beatAnswers } from './beat-answers';
import { handHearing, palmHum } from './hand-hearing';
import { HandVoice } from './audio/hand-voice';
import { OpenAir } from './open-air';
import { StandingSea } from './standing-sea';
import { WellVoice } from './audio/well-voice';
import { StormSea } from './storm-sea';
import { Feeling } from './feeling';
import { Nerves } from './nerves';
import { lastSong, oneSong, songbook } from './one-song';
import { GiantsReef } from './giants-reef';
import { quietSea, type Stretch } from './quiet-sea';
import { CloseCalls } from './close-calls';
import { ColdLayer } from './cold-layer';
import { ByEar } from './by-ear';
import { caller, FarCalls, stillCallers } from './far-calls';
import { buildColdFilm } from './world/cold-film';
import { Strata } from './world/strata';
import { bellVoice } from './bell-voice';
import { soundingVoice } from './sounding-voice';
import { soundingWorks } from './sounding-works';
import { stances as waysideStances, waysides } from './world/wayside/plan';
import { mountDescent } from './world/descent';
import { mountFlue } from './expedition/flue';
import { keptOpen } from './kept-open';
import { mountPassages } from './world/passages';
import { mountWrecks } from './world/wrecks';
import { swellAt } from './world/glow';
import { WornPaths } from './world/worn-paths';
import { sameLand } from './world/old-land';
import { heart, holdRealm, SEA, TOP, within as inHollow } from './world/hollow';
import { mountSoundingScene, within as inSounding } from './world/sounding';
import { SailGear } from './gameplay/sail';
import { gapTo, regionOf } from './world/patches';
import { dayAt, hourAt, Sky } from './world/sky';

/** Where the water goes far enough down for a lamp to matter. */
const deepWater = new Set(['drowned_expanse', 'the_fracture', 'the_hollow', 'the_sounding']);
/** How long the first screen takes to fade. index.html says the same. */
const LOADED_MS = 600;
/** Pictures that are drawn behind the cover before anybody may look at one. */
const SEEN = 3;
/** Milliseconds after which nothing more is drawn behind it. By then most plants have grown. */
const RESTS = 2500;
/** Metres down at which a picture needs a flash by day. */
const DIM = 42;
/** Seconds into the game at which pictures that no save has any more are thrown away. */
const SWEEPS = 40;
/** Metres above which somebody in the water, or in a hull, is moved by its waves. */
const SWELL_ENDS = -6;
/** What is left of a current for somebody who wants it weaker, and how much faster help brings them up. */
const CALMED = 0.4;
const BUOYANT = 1.5;
const VERSION = `${__APP_VERSION__}+${__APP_COMMIT__}`;

declare global {
  interface Window {
    /** Full service access for debugging; only with ?debug or in dev builds. */
    __BTK__?: GameServices & {
      livingSea?: LivingSea;
      waking?: Waking;
      first?: FirstBreath;
      memories?: Memories;
      night?: Night;
      livingLand?: LivingLand;
      cityLife?: CityLife;
      farLife?: FarLife;
      deepLife?: DeepLife;
      hitch?: Hitch;
      suits?: SuitWear;
      handPrints?: HandPrints;
      openLife?: OpenLife;
      giantLife?: GiantLife;
      raiseLife?: RaiseLife;
      dealings?: Dealings;
      windowLife?: WindowLife;
      fretLife?: FretLife;
      slopeLife?: SlopeLife;
      nightLife?: NightLife;
      searcherLife?: SearcherLife;
      mimics?: Mimics;
      riders?: WingLife;
      lostLife?: LostLife;
      scenery?: Scenery;
      reefs?: Reefs;
    };
  }
}

const params = new URLSearchParams(window.location.search);
const status: BootStatus = {
  ready: false,
  error: null,
  version: VERSION,
  contentSet: null,
  frames: 0,
};
window.__BTK_STATUS__ = status;

function loadContent(): { files: ContentFile[]; set: ContentSet } {
  const modules = import.meta.glob<unknown>('../content/**/*.json', {
    eager: true,
    import: 'default',
  });
  const files = Object.entries(modules).map(([path, data]) => ({
    path: path.replace(/^(\.\.\/)+/, ''),
    data,
  }));
  const set: ContentSet = params.has('range') || params.get('content') === 'mock' ? 'mock' : 'main';
  return { files, set };
}

/** How much of the time has gone by when each of the steps of loading begins. */
const STEPS = [0, 0, 0.05, 0.1, 0.25, 0.55] as const;
/** What was chosen on the title, for as long as its cover lies over the page. */
let launched: Launch | null = null;

function loading(step: 1 | 2 | 3 | 4 | 5, label: string): void {
  launched?.cover.progress(STEPS[step]);
  performance.mark(`loaded: until ${label.replace('…', '').toLowerCase()}`);
  const progress = document.querySelector<HTMLProgressElement>('#loading progress');
  const message = document.querySelector('#loading span');
  if (progress && message) {
    progress.value = step;
    message.textContent = label;
  }
}

function showBootError(message: string): void {
  if (launched) {
    launched.cover.fail(message);
    return;
  }
  document.getElementById('loading')?.remove();
  const element = document.getElementById('boot-error');
  if (element) {
    element.hidden = false;
    element.textContent = message;
  }
}

function buildRange(
  { render, physics, bus, discovery }: GameServices,
  interaction: InteractionSystem,
  target: EntityId,
): () => void {
  const environment = buildTestEnvironment(render, physics);
  const post = new Mesh(
    new BoxGeometry(0.8, 2, 0.8),
    new MeshStandardMaterial({ color: 0x3fd6ff }),
  );
  post.position.set(0, 1, 0);
  render.add(post);
  const handle = physics.addCollider({
    position: [0, 1, 0],
    group: 'static',
    shape: { kind: 'box', halfExtents: [0.4, 1, 0.4] },
    userData: target,
  });
  const unregister = interaction.register(target, 'listen');
  const off = bus.on('interaction:performed', (event) => {
    if (event.target !== target) return;
    const recorded = discovery.record(discoveryId('mock_signal_a'));
    if (recorded) bus.emit('save:requested', { reason: 'checkpoint' });
    else bus.emit('ui:notification', { kind: 'system', text: 'Already recorded.' });
  });

  return () => {
    off();
    unregister();
    physics.removeCollider(handle);
    render.remove(post);
    post.geometry.dispose();
    post.material.dispose();
    environment.dispose();
  };
}

async function boot(launch: Launch | null): Promise<void> {
  const canvas = document.getElementById('game-canvas');
  const uiRoot = document.getElementById('ui-root');
  if (!(canvas instanceof HTMLCanvasElement) || !uiRoot)
    throw new Error('Page is missing #game-canvas or #ui-root');

  const { files, set } = loadContent();
  const { bundle, issues } = parseContent(files, set);
  for (const issue of issues) console.error(`[content] ${issue.path}: ${issue.message}`);
  status.contentSet = set;

  const bus = new TypedEventBus<GameEventMap>();
  const clock = new SimulationClock();
  const perf = new PerfMonitor();
  if (params.has('lookdev')) {
    const { createLookDev } = await import('./rendering/materials/lookdev');
    const render = createThreeRenderService(canvas);
    const content = createContentService(bundle);
    // Review has no gameplay loop or device storage. Keep debug services safe to inspect.
    const services: GameServices = {
      bus,
      clock,
      content,
      render,
      physics: createHeightFieldPhysicsStub(),
      world: createTestWorld(),
      input: createNullInput(),
      audio: createNullAudio(),
      discovery: new DiscoveryEngine({ content, bus, clock }),
      persistence: new MemoryPersistence({ bus, clock, gameVersion: VERSION }),
    };
    const systems = [
      createRenderSystem(render),
      createLookDev(canvas, uiRoot),
      createHudSystem({ root: uiRoot, perf, version: VERSION, showDebug: params.has('debug') }),
      {
        id: 'boot-status',
        order: Number.MAX_SAFE_INTEGER,
        update: () => (status.frames = clock.frame),
      },
    ];
    return startScene(services, systems, new GameLoop({ systems, clock, perf }));
  }

  loading(2, 'Loading the game…');
  const physics = await createRapierPhysics();
  loading(3, 'Building the land…');
  const padMenus = new PadMenus(uiRoot);
  const input = new BrowserInput(canvas, clock, {
    menu: padMenus,
    changed: (device) => {
      document.documentElement.dataset['device'] = device;
      bus.emit('input:device-changed', { device });
    },
  });
  const score = set === 'main' ? new StoryScore({ keys, air: texture }) : undefined;
  const music = score && new Music();
  if (score && music) {
    music.makeRoom = (seconds, to) => {
      score.makeRoom(seconds, to);
    };
    score.began = () => {
      music.stop();
    };
  }
  const render = createThreeRenderService(canvas);
  if (launch) render.loadGently?.();
  const speedTest = set === 'main' ? speedTestAsked() : null;
  const settings = new Settings(
    input,
    matchMedia('(prefers-reduced-motion: reduce)').matches,
    (level) => {
      score?.setVolume(level);
      music?.setVolume(level);
    },
    render.quality.preset,
    params.has('debug'),
  );
  if (speedTest) settings.adopt(speedTest);
  if (launch) {
    const keeper = settings.provider(() => undefined);
    keeper.restore(keeper.parse(launch.settings));
    settings.early = launch.early;
  }
  const content = createContentService(bundle);
  const coast = set === 'main' ? createCoastFinishes(render) : undefined;
  const finish = coast && withRelief(coast.finish);
  const landSkin = set === 'main' ? createLandSkin(coast, coverMap()) : undefined;
  let streamed: StreamedWorld | undefined;
  try {
    if (set === 'main')
      streamed = await createWorld({
        bus,
        content,
        render,
        physics,
        ...(landSkin && { skin: landSkin }),
      });
    if (streamed) {
      const { air, airUnder } = streamed.layout;
      const chart = (layout: typeof air) => ({ ...layout, url: `/streamed/${layout.file}` });
      render.enableLand(chart(air), chart(airUnder));
    }
    // Raise all of it now, behind the loading screen, not a piece at a time in front of somebody.
    await streamed?.settled();
  } catch (error) {
    landSkin?.dispose();
    coast?.dispose();
    input.dispose();
    physics.dispose();
    render.dispose();
    throw error;
  }
  const world = streamed ?? createTestWorld();
  const drift = streamed ? attachDrift(bus, render) : undefined;
  const lowerLight = streamed ? shelfLight() : undefined;
  // The range keeps its own saves. Mock IDs and flat-ground poses cannot enter the basin.
  const slot = launch?.slot ?? saveSlotId(streamed ? 'main_slot_1' : 'slot_1');
  const discovery = new DiscoveryEngine({ content, bus, clock });
  const survey = (land: StreamedWorld): Survey => ({
    ...habitatGround(services),
    landing: land.spawnPoint(),
    stand: (craft, x, z, heading) => cabs?.stand(craft, x, z, heading) ?? null,
    async load(at) {
      await land.prepareGround(at);
      await land.settled();
    },
  });
  // A test has a game of its own, and nothing of that reaches the disk.
  const persistence = new (speedTest ? MemoryPersistence : Persistence)({
    bus,
    clock,
    gameVersion: VERSION,
    async withPlayerRestore(section, apply) {
      if (!streamed || orbitOnly) {
        apply();
        return;
      }
      const provider = player.saveProvider();
      const saved = provider.parse(migrateSection(provider, section));
      player.setRelocating(true);
      try {
        await streamed.prepareGround(saved.position);
        apply();
        if (saved.land < LAND && kit) {
          // Whatever stood here in the game before this one is in nobody's way.
          habitats?.clear();
          vehicles?.clear();
          cabs?.clear();
          const rolling = kit.fleet.vessels.some(
            ({ craft, piloted, aboard }) => craftClass(craft).cabin && (piloted || aboard),
          );
          const kept = !rolling && ['swimming', 'diving', 'piloting'].includes(saved.mode);
          const position = await resettle(
            { habitats: kit.habitats, fleet: kit.fleet, bags: kit.survival.bags },
            { position: saved.position, wet: kept },
            { ...survey(streamed), kept: (at) => sameLand(saved.land, at) },
          );
          await streamed.prepareGround(position);
          provider.restore({
            ...saved,
            land: LAND,
            position: [...position],
            crouched: false,
            mode: kept || rolling ? saved.mode : 'walking',
          });
        }
      } finally {
        player.setRelocating(false);
      }
    },
    restoreElapsed: (seconds) => {
      clock.restoreElapsed(seconds);
    },
  });
  persistence.register(discovery.saveProvider());
  const pictures = speedTest ? new MemoryPictures() : new IndexedPictures();
  const photoSounds = speedTest
    ? new MemoryPictures()
    : new IndexedPictures('beyond-the-known-photo-sounds');
  const photos = new Photos(pictures, photoSounds);
  let habitats: HabitatSystem | undefined;
  /** A home on its way to the bottom of the sea, with them in it. */
  let sinking: SinkingSystem | undefined;
  let tenants: Tenants | undefined;
  let elder: ElderLife | undefined;
  let builder: Builder | undefined;
  let vehicles: Vehicles | undefined;
  let cabs: Cabs | undefined;
  /** The glass ball on its cable. Whoever sits in it still has their own breath. */
  let bell: DivingBell | undefined;
  let vessels: Horizons | undefined;
  let chase: ChaseView | undefined;
  let painting: PaintMenu | undefined;
  let seat: Seat | undefined;
  let waking: Waking | undefined;
  let arrival: Arrival | undefined;
  let memories: Memories | undefined;
  let night: Night | undefined;
  /** The picture is taken from somewhere else than their own eyes. */
  const elsewhere = () => (!!chase && chase.away > 0) || !!seat?.away || !!arrival?.on;
  const noBuilding = streamed
    ? keptOpen(content.bundle, [streamed.spawnPoint()[0], streamed.spawnPoint()[2]])
    : [];
  const kit = streamed
    ? new Expedition(content.bundle, bus, () => clock.elapsed, noBuilding)
    : undefined;
  if (kit) {
    persistence.register(kit.saveProvider());
    persistence.register(kit.survival.saveProvider());
    persistence.register(photos.saveProvider());
  }
  const outing = kit && new Outing();
  if (outing) persistence.register(outing.saveProvider());
  const sky = streamed ? new Sky() : undefined;
  if (sky) persistence.register(sky.saveProvider());

  const findings = new Findings({
    content,
    discovery,
    bus,
    reach: () => kit?.survival.rated ?? Infinity,
  });
  persistence.register(findings.saveProvider());

  const audio = new WebAudio(() => settings.values.captions, score);
  const dreamVoice = new DreamVoice();
  audio.attach(dreamVoice);
  const photoVoice = new PhotoVoice();
  audio.attach(photoVoice);
  const staging = bundle.story?.[0]?.revelation;
  const wardrobe = new Wardrobe(headgear, () => kit?.wornIn('body')?.id);
  const services: GameServices = {
    bus,
    clock,
    content,
    render,
    cast: castFrom(wardrobe),
    physics,
    world,
    input: settings.input,
    audio,
    discovery,
    findings,
    persistence,
    ...(sky && { sky }),
    ...(kit && { survival: kit.survival }),
  };

  const orbitOnly = params.has('debug') && params.has('orbit');
  /** Where on an animal their hand lies, and how it is taken away. */
  let stroked: () => Vec3 | null = () => null;
  let followed: () => Vec3 | null = () => null;
  let unhand = () => {};
  const calm = new KeepStill(
    () => !!stroked(),
    () => {
      unhand();
    },
  );
  /** One animal that they raise, and the hands that they hold it in while it is small. */
  let raised: RaiseLife | undefined;
  let cradle: Cradle | undefined;
  const lap = new KeepStill(
    () => !!raised?.held,
    () => raised?.putBack(),
    undefined,
    BORN + 4,
    'keep-still-for-it',
  );
  let trap: Fingertrap | undefined;
  let stoop: Stoop | undefined;
  let suits: SuitWear | undefined;
  let buried: Lodes | undefined;
  /** Nothing else can be done with a hand in a clam. */
  const trapped = () => (trap?.hold ?? 0) > 0.5;
  /** Something very large that they hold on to, or could. */
  let hitch: Hitch | undefined;
  let ridersAir: RidersAir | undefined;
  let carriers: (() => readonly Mount[]) | undefined;
  /** Nobody swims, falls or drives through one of them. */
  const fends = (at: Vec3, room: number, out: [number, number, number]) =>
    carriers?.().some((one) => one.fends?.(at, room, out)) ?? false;
  const orbit = createDebugOrbitCameraSystem();
  /** They keep their eyes shut, to listen. */
  let eyes: ClosedEyes | undefined;
  const interaction = new InteractionSystem(
    undefined,
    () =>
      builder?.active ||
      !!stroked() ||
      Math.max(calm.amount, lap.amount) > 0.5 ||
      trapped() ||
      waking?.down ||
      eyes?.dark
        ? true
        : // Nothing is scanned from a vehicle without a scanner of its own, and so not from a chair
          // aboard one either.
          vehicles?.active
          ? !vehicles.scans || 'scan'
          : seat?.taken
            ? !!cabs?.hands || 'scan'
            : // There is a lot to be seen from the back of something, and nothing to be reached.
              hitch?.on
              ? hitch.telling || 'scan'
              : (cabs?.hands ?? false),
    () => seat?.aim() ?? cabs?.aim() ?? null,
  );
  const shelfControl =
    streamed && !orbitOnly
      ? shelfMechanism(content, interaction, () => settings.values.reducedMotion, buildShutter)
      : null;
  // Where they look while a hologram is up, which draws the view along with it.
  const regard = new Regard(uiRoot, () => settings.values.pointerDrift / 100);
  let menu: KitMenu | undefined;
  let atWork: BenchMenu | undefined;
  let maker: FabricatorMenu | undefined;
  let hands: FirstPersonKit | undefined;
  const gear = new SurveyGear(
    uiRoot,
    () => kit?.loadout.lampMetres ?? 0,
    () => vehicles?.beam() ?? cabs?.beam() ?? painting?.beam() ?? null,
    () => elsewhere() && !seat?.away && !!hands?.glancing,
  );
  const skimmer: Skimmer | undefined =
    kit && !orbitOnly
      ? new Skimmer(
          kit,
          () => player.movementMode,
          () => settings.values.reducedMotion,
          (position) => vehicles?.outlet() ?? cabs?.outlet() ?? habitats?.dock(position) ?? null,
        )
      : undefined;
  // What is worn, less what the cold and a bad fall take off it.
  const suit = kit && {
    get airCapacity() {
      return kit.loadout.airCapacity * kit.survival.rules.air;
    },
    get swimSpeed() {
      return kit.loadout.swimSpeed * kit.survival.pace;
    },
    get runSpeed() {
      return kit.loadout.runSpeed * kit.survival.pace;
    },
  };
  let survival: SurvivalSystem | undefined;
  /** How the scanner learns of something that moves about, or grows in great numbers. */
  let watched: LandSenses['watch'] | undefined;
  let plants: PlantScan | undefined;
  let land: LivingLand | undefined;
  let townsfolk: CityLife | undefined;
  let cityParts: ReturnType<typeof cityControls> | undefined;
  const sail: SailGear | undefined =
    kit && !orbitOnly
      ? new SailGear(
          updrafts,
          () => kit.loadout.glideSpeed,
          () => player.sailing,
          () => settings.values.reducedMotion,
          (draft) => draft !== 0 || !!cityParts?.wellOpen,
        )
      : undefined;
  const difficulty = kit && {
    current: () => kit.survival.mode,
    choose: (mode: SurvivalMode) => {
      if (survival) survival.choose(mode);
      else kit.survival.choose(mode);
    },
    oneLife: () => kit.survival.oneLife,
    begin: (oneLife: boolean) => {
      kit.survival.oneLife = oneLife;
    },
  };
  /** Whether the sea may be made any easier for them. */
  const helped = () => !difficulty || !unaided(difficulty);
  let stormSea: StormSea | undefined;
  let standingSea: StandingSea | undefined;
  let paths: WornPaths | undefined;
  const player: FirstPersonController = new FirstPersonController(
    streamed
      ? {
          prepareGround: streamed.prepareGround.bind(streamed),
          hasReserve: () => gear.reserve,
          calmed: () => (helped() && settings.values.calmCurrents ? CALMED : 1),
          buoyant: () => (helped() && settings.values.easyAscent ? BUOYANT : 1),
          holdsBreath: () => !!speedTest || !!chest?.holding || !!first?.airless,
          ...(suit && { suit: () => suit }),
          gust: () => cityParts?.gust(survival?.gust ?? null) ?? survival?.gust ?? null,
          toss: (at, depth, out) => stormSea?.toss(at, depth, out) ?? null,
          borne: (feet, out) => vehicles?.borne(feet, out) ?? false,
          shove: () => land?.shove ?? townsfolk?.shove ?? null,
          // It does not pull while their hands are on their mask, or on a tool.
          ...(skimmer && {
            drive: () => (hands?.masking || hands?.atWork || hitch?.on ? null : skimmer.hand()),
          }),
          still: () => Math.max(calm.amount, lap.amount, trap?.hold ?? 0),
          burden: () => hands?.burden ?? 1,
          trodden: () => paths?.pace ?? 1,
          laden: () => !!hands && (hands.motion.load > 0.3 || hands.atWork || hands.masking),
          drawn: (now) => trap?.drawn(now) ?? stoop?.drawn(now) ?? null,
          leans: (now, feet) => stoop?.leans(now, feet) ?? null,
          clings: (now) => hitch?.drawn(now) ?? null,
          fends,
          ride: () => vehicles?.ride() ?? cabs?.ride() ?? cityParts?.lifts.ride() ?? null,
          // Air that rises under somebody sets them down as gently as a ladder would.
          onLadder: (feet) => (habitats?.onLadder(feet) ?? false) || (sail?.rise(feet) ?? 0) > 2,
          ...(sail && { sail: sail.under }),
          risingCurrent: (feet) => !!localLight?.bank.solved && inReturnFlow(feet),
          inAirStream: (feet) =>
            !!hitch?.carrier?.air || (shelfControl?.inAirStream(feet) ?? false),
        }
      : {},
  );
  /** Put the explorer down on their feet. The ground there has to be loaded already. */
  const place = (feet: Vec3, yaw = 0) => {
    const provider = player.saveProvider();
    const pose = { position: [...feet], yaw, pitch: 0, crouched: false, mode: 'walking' } as const;
    provider.restore(provider.parse({ ...provider.capture(), ...pose }));
  };
  const basinControl =
    streamed && !orbitOnly
      ? basinMechanism(content, interaction, controlsAt, () => settings.values.reducedMotion)
      : null;
  await giveTurn();
  const stones = streamed
    ? mountBasin(
        { physics, bus, render: cullTerrain(render), world },
        plantGeometry('cup', false),
        basinControl
          ? {
              puzzle: basinControl.binding().puzzle,
              solved: () => basinControl.binding().bank.solved,
            }
          : undefined,
      )
    : undefined;
  await giveTurn();
  const removeShelf = lowerLight
    ? buildShelf({ physics, bus, render: cullTerrain(render), world }, lowerLight)
    : undefined;
  await giveTurn();
  const city = streamed
    ? mountCity({ physics, bus, render: cullTerrain(render), world })
    : undefined;
  if (city && !orbitOnly)
    cityParts = cityControls(content, interaction, city.works, player, {
      still: () => settings.values.reducedMotion,
      wind: (feet) => cityWind(feet, clock.elapsed, sky?.wind),
    });
  await giveTurn();
  const realm = streamed ? holdRealm({ world, render }, sky) : undefined;
  const far = streamed
    ? farControls(
        { physics, bus, render: cullTerrain(render), world },
        content,
        orbitOnly ? undefined : interaction,
        (puzzle) => {
          // Long enough to see what it does before anything is said about it.
          ending = { puzzle, wait: 12 };
        },
      )
    : undefined;
  await giveTurn();
  const deepest = streamed
    ? (() => {
        const old = { physics, bus, render: cullTerrain(render), world };
        return {
          scene: mountSoundingScene(old),
          works: soundingWorks(old, content, orbitOnly ? undefined : interaction),
        };
      })()
    : undefined;
  await giveTurn();
  const wrecks = streamed
    ? mountWrecks({ physics, bus, render: cullTerrain(render), world })
    : undefined;
  await giveTurn();
  const descent = streamed
    ? mountDescent({ physics, bus, render: cullTerrain(render), world })
    : undefined;
  await giveTurn();
  const passages = streamed
    ? mountPassages({ physics, bus, render: cullTerrain(render), world })
    : undefined;
  const flue = streamed ? mountFlue({ render: cullTerrain(render), physics }) : undefined;
  /** The layers that the open sea lies in, for the ears, the eyes and everything that swims. */
  const strata = new Strata((x, z) => world.heightAt(x, z));
  await giveTurn();
  const coldFilm = streamed ? buildColdFilm(render, strata) : undefined;
  let ending: { puzzle: PuzzleId; wait: number } | null = null;
  const mechanisms =
    streamed && !orbitOnly
      ? [
          basinControl,
          shelfControl,
          ...(cityParts?.dials ?? []),
          ...(far?.dials ?? []),
          ...(deepest?.works.dials ?? []),
        ].filter((system) => system !== null)
      : [];
  const physical = mechanisms.map((system) => system.binding());
  if (physical.length) persistence.register(puzzleSave(physical));
  const deepRegion = streamed && content.region(regionId('submerged_ruins'));
  if (deepRegion) {
    const id = puzzleId(staging?.puzzle ?? 'puz_ruins_resonance_sluice');
    const local = physical.find((entry) => entry.puzzle === id);
    const anchor =
      staging?.position ??
      content.discovery(discoveryId('ruins_flooded_sluice_gate'))?.location?.position;
    const sunk = [deepRegion, ...content.bundle.regions.filter(({ id }) => deepWater.has(id))];
    render.diveLight.bind(
      (x, z) => -Math.min(...sunk.map((region) => gapTo(region, x, z))),
      bus,
      anchor,
      local && {
        id,
        active: () => local.bank.solved,
        stage: true,
        shift: staging?.lightShiftSeconds ?? 2.5,
      },
    );
  }
  const localLight = shelfControl?.binding();
  // One stands at the end of each long way out. Both go back to the landing.
  const shaft = cityParts?.dials[0]?.binding();
  const carry = (cradle: typeof returnCradle) => ({
    register: () => interaction.register(cradle.target, 'use'),
    move: (position: Vec3) => {
      place(position);
    },
    hold: (active: boolean) => {
      player.setRelocating(active);
    },
  });
  const removeReturns = [
    { cradle: returnCradle, latch: localLight },
    { cradle: courtCradle, latch: shaft },
    // Only one of the last two can ever be worked, so there is never more than one of these.
    ...(far?.dials.slice(-2) ?? []).map((each) => ({
      cradle: ringCradle,
      latch: each?.binding(),
    })),
  ].map(({ cradle, latch }) =>
    streamed && latch
      ? mountReturn(
          services,
          streamed,
          cradle,
          latch.puzzle,
          () => latch.bank.solved,
          carry(cradle),
        )
      : undefined,
  );
  const stopLight =
    localLight && lowerLight
      ? bus.on('puzzle:state-changed', ({ puzzle, state }) => {
          if (puzzle === localLight.puzzle)
            lowerLight.set(state === 'solved', settings.values.reducedMotion);
        })
      : undefined;
  const stopRestore =
    localLight && lowerLight
      ? bus.on('save:loaded', () => {
          lowerLight.set(localLight.bank.solved, true);
        })
      : undefined;
  const target = entityId('range_receiver');
  const removeScene = streamed ? undefined : buildRange(services, interaction, target);

  let lids: Eyelids | undefined;
  const readRecorder = () => {
    showRecorder(uiRoot, services, settings.values.captions, arrival?.ready ? arrival : null);
  };
  let first: FirstBreath | undefined;
  let cabinLight: ((share: number) => void) | undefined;
  const lesson =
    streamed && !orbitOnly
      ? new FirstControls(uiRoot, () => settings.values.controlHints)
      : undefined;
  if (lesson) persistence.register(lesson.saveProvider());
  const unstuck =
    streamed && kit && !orbitOnly
      ? new Unstuck({
          feet: () => player.feet,
          mode: () => player.movementMode,
          vessel: () => vehicles?.piloted ?? (bell?.aboard ? null : cabs?.aboard) ?? null,
          survey: () => survey(streamed),
          async move(to, aboard) {
            player.setRelocating(true);
            try {
              await streamed.prepareGround(to);
              await streamed.settled();
              if (!aboard) player.setDown(to, player.saveProvider().capture().yaw);
            } finally {
              player.setRelocating(false);
            }
            // Every vehicle listens for this, and takes whoever is in it along.
            if (aboard) bus.emit('debug:teleport-requested', { position: to });
          },
        })
      : undefined;
  let whistling: Whistling | undefined;
  let ears: Space | undefined;
  let masked = () => false;
  const mic =
    streamed && !orbitOnly
      ? new OpenMic(
          () => audio.speakers(),
          (call) => whistling?.blown(call),
          () => clock.paused,
          () => audio.worn,
          new HeardVoice({
            desk: (context) => audio.aside(context),
            accompany: (echoing) => ears?.accompany(echoing),
            masked: () => masked(),
            wet: () => !!ears?.immersed,
            worn: () => audio.worn,
          }),
        )
      : undefined;
  const pauseMenu = createPauseMenu(
    uiRoot,
    settings,
    VERSION,
    streamed && !orbitOnly
      ? {
          readRecorder,
          opening: { running: () => !!first?.running, skip: () => first?.skip() },
          ...(unstuck && {
            unstuck: () => {
              // There is nothing to be stuck in, and the way down is over in a minute.
              if (sinking?.active) return;
              if (!bell?.free()) void unstuck.free();
            },
          }),
          ...(mic && { mic }),
          ...(difficulty && { difficulty }),
          ...(launch && {
            async quit() {
              // The save has the computer to itself, so that it takes no longer than it must.
              loop.stop();
              const left = await saves.quit();
              if (!left) loop.start();
              return left;
            },
            async speedTest() {
              askForSpeedTest(settings.values);
              const left = await saves.quit();
              if (!left) forgetSpeedTest();
              return left;
            },
          }),
          rewind: { moments: () => saves.moments(), to: (moment) => saves.rewind(moment) },
        }
      : undefined,
  );
  const saves = createSaveSystem(
    uiRoot,
    slot,
    launch ? { slot, fresh: launch.fresh, restart: (id) => persistence.startNew(id) } : undefined,
    {
      pack: async (json) => packPictures(photoSounds, await packPictures(pictures, json), 'sounds'),
      unpack: async (data) =>
        unpackPictures(photoSounds, await unpackPictures(pictures, data), 'sounds'),
    },
  );
  // Init order controls registration and reverse teardown. The loop sorts by system order.
  const systems: GameSystem[] = [
    ...(unstuck ? [unstuck] : []),
    createRenderSystem(
      render,
      streamed ? () => settings.values.reducedMotion : undefined,
      () => settings.values.brightNights,
      () => settings.values.motionBlur,
      () => cabs?.hull() ?? null,
      () => settings.values.richLight,
    ),
    createPhysicsSystem(physics),
    settings.hands,
    ...(mic ? [mic] : []),
    findings,
    ...(sky ? [sky] : []),
    {
      id: 'environment',
      order: 0,
      update(dt) {
        lowerLight?.update(dt, settings.values.reducedMotion);
        drift?.update(clock.elapsed, settings.values.reducedMotion);
        stones?.update(
          clock.paused ? 0 : dt,
          clock.elapsed,
          settings.values.reducedMotion,
          render.camera.position.toArray(),
          sky?.daylight,
        );
        city?.update(
          clock.paused ? 0 : dt,
          clock.elapsed,
          settings.values.reducedMotion,
          render.camera.position.toArray(),
          sky,
        );
        const eye = render.camera.position.toArray();
        realm?.update(eye);
        landSkin?.open(!realm?.inside);
        far?.update(
          clock.paused ? 0 : dt,
          clock.elapsed,
          settings.values.reducedMotion,
          eye,
          sky?.daylight,
        );
        for (const part of deepest ? [deepest.scene, deepest.works] : [])
          part.update(clock.paused ? 0 : dt, clock.elapsed, settings.values.reducedMotion, eye);
        wrecks?.update(clock.elapsed, settings.values.reducedMotion, eye);
        descent?.update(eye);
        passages?.update(clock.paused ? 0 : dt, settings.values.reducedMotion, eye);
        flue?.update(eye, clock.elapsed, bell?.shining ?? 0, settings.values.reducedMotion);
        coldFilm?.update(clock.paused ? 0 : dt, settings.values.reducedMotion, eye);
        if (far && realm) {
          const { held, freed } = far.under.state;
          // Held for good it is brighter and does not swell. Let go, it is dim and soft.
          realm.light(1 + 0.25 * held - 0.45 * freed, (1 - held) * (1 - 0.85 * freed));
        }
        if (ending && !clock.paused && (ending.wait -= dt) <= 0) {
          const { puzzle } = ending;
          ending = null;
          showEnding(uiRoot, services, settings.values.captions, puzzle);
        }
      },
      dispose() {
        removeScene?.();
        deepest?.works.dispose();
        deepest?.scene.dispose();
        far?.dispose();
        passages?.dispose();
        flue?.dispose();
        coldFilm?.dispose();
        descent?.dispose();
        wrecks?.dispose();
        realm?.dispose();
        city?.dispose();
        stones?.dispose();
        removeShelf?.();
        for (const remove of removeReturns) remove?.();
        stopLight?.();
        stopRestore?.();
        drift?.dispose();
        coast?.dispose();
        streamed?.dispose();
        landSkin?.dispose();
        input.dispose();
        padMenus.dispose();
      },
    },
    ...(streamed && !orbitOnly
      ? [attentionHud(uiRoot), storyReader(uiRoot, () => settings.values.commentary, staging)]
      : []),
    ...(lesson ? [lesson] : []),
    pauseMenu,
    ...(orbitOnly
      ? [
          {
            ...orbit,
            update(dt: number, alpha: number) {
              orbit.update?.(clock.paused || settings.values.reducedMotion ? 0 : dt, alpha);
            },
          },
        ]
      : [player, interaction, createInteractionPrompt(uiRoot)]),
    new TouchControls(
      uiRoot,
      canvas,
      input.touch,
      () => {
        // Beside the hologram there is nothing to press Escape on.
        maker?.close();
      },
      () => !!snapper?.view || !!cabs?.driven,
    ),
    createHudSystem({ root: uiRoot, perf, version: VERSION, showDebug: params.has('debug') }),
    ...(speedTest && streamed
      ? [
          createSpeedTest({
            root: uiRoot,
            perf,
            version: VERSION,
            script: input.script,
            preferences: () => settings.values,
            look: () => player.saveProvider().capture(),
            async place([x, y, z], yaw, pitch) {
              const ground = y ?? world.heightAt(x, z) ?? 0;
              player.setRelocating(true);
              try {
                await streamed.prepareGround([x, ground, z]);
                await streamed.settled();
                player.setDown([x, y ?? world.heightAt(x, z) ?? ground, z], yaw, pitch);
              } finally {
                player.setRelocating(false);
              }
            },
          }),
        ]
      : []),
    audio,
    ...mechanisms,
    saves,
    {
      id: 'boot-status',
      order: Number.MAX_SAFE_INTEGER,
      update: () => (status.frames = clock.frame),
    },
  ];
  // The explorer and their home, to the ear. It joins the mix with the first sound.
  let scanning = () => 0;
  let fear = () => 0;
  let nerves = () => ({ fear: 0, struck: Infinity });
  let looming: () => readonly Looming[] = () => [];
  /** The giants, whose hearts and fins are heard one by one. */
  let bodies: () => readonly LargeBody[] = () => [];
  let marvelled = () => false;
  /** Where something nearly had them. Their body does not forget. */
  const closeCalls = new CloseCalls(() => looming());
  let washed: (hard: number) => void = () => undefined;
  /** What rock hands on to a palm that lies on it. */
  let throughPalm: Feeling['through'] = () => undefined;
  let heartbeat: BodyVoice | undefined;
  let chest: HeldBreath | undefined;
  let lastAir: LastAir | undefined;
  /** No breath goes in or out, because they hold it or because there is none. */
  const breathless = {
    get holding() {
      return !!chest?.holding || !!lastAir?.out;
    },
    get hush() {
      return Math.max(chest?.hush ?? 0, lastAir?.hush ?? 0);
    },
    get pulse() {
      return Math.max(chest?.pulse ?? 0, lastAir?.pulse ?? 0);
    },
    get strain() {
      return Math.max(chest?.strain ?? 0, lastAir?.pulse ? lastAir.strain : 0);
    },
    get gone() {
      return lastAir?.out ? lastAir.gone : null;
    },
  };
  /** Their chest pulls for air that it is not given. */
  let heaves: (strength: number) => void = () => undefined;
  let jolted: (strength: number) => void = () => undefined;
  let ringing: Ringing | undefined;
  let own: OwnSounds | undefined;
  let plugged = () => 0;
  let aloud: Aloud | undefined;
  let homeMusic: HomeMusic | undefined;
  if (kit && !orbitOnly) {
    /** At the controls. Somebody on their feet in a cabin still hears their own steps. */
    const aboard = () => !!vehicles?.piloted || !!cabs?.driven;
    const flow = new FlowVoice();
    const body = (heartbeat = new BodyVoice());
    const space = (ears = new Space({
      within: (position) => enclosureAt(kit, position),
      aboard: () => !!vehicles?.piloted || !!cabs?.sheltered,
      vast: (position) => inHollow([...position]) || inSounding([...position]),
      doors: (from, to) => doorsBetween(kit, from, to),
      veil: (source, ear) => strata.over(source, ear),
      bare: (position) => bareAt(kit, position),
    }));
    masked = () => !!hands?.masked;
    const atWork = () => machinesOf(kit.habitats, (home) => !!habitats?.lit(home));
    const machines = new MachineVoices(atWork, space);
    homeMusic = new HomeMusic(space);
    const large = new LargeBodies(
      () => bodies(),
      space,
      () => audio.spare,
    );
    aloud = new Aloud({
      aboard: () => !!vehicles?.piloted || !!cabs?.aboard,
      masked: () => !!hands?.masked,
      holding: () => breathless.holding,
      nerves: () => nerves(),
      stop: (seconds) => {
        diver?.stop(seconds);
      },
      growled: () => hands?.growl(),
      supplying: () => !!hands?.supplying,
      music: () => (score?.playing ? 'score' : (music?.playing ?? null)),
      tune: () => music?.tune ?? null,
      cooking: () =>
        atWork()
          .filter(({ kind, level }) => kind === 'galley' && level > 0)
          .map(({ position }) => position),
    });
    own = new OwnSounds(
      {
        mode: () => player.movementMode,
        floor: (feet) => (cabs?.sheltered ? 'deck' : cabs?.inside ? 'plate' : floorAt(kit, feet)),
        onLadder: (feet) => !!habitats?.onLadder(feet),
        aboard,
        masked: () => !!hands?.masked,
        within: () => cabs?.within() ?? null,
        moves: () => hands?.motion ?? null,
        plugged: () => plugged(),
        wading: (feet) => stones?.fresh.wading(feet) ?? 0,
        trodden: () => paths?.under ?? 0,
        lamp: () => !!gear.shining,
        scan: () => scanning(),
        fear: () => fear(),
        nerves: () => nerves(),
        gentle: () => settings.values.softSounds,
        chest: () => breathless,
      },
      flow,
      body,
    );
    audio.attach(space, space);
    audio.attach(flow);
    audio.attach(body);
    audio.attach((ringing = new Ringing()));
    if (stones) {
      const brook = new BrookVoice(() => {
        const { camera } = render;
        const { x, y, z } = camera.position;
        if (clock.paused || world.sampleWater([x, y, z]).submerged || aboard())
          return { level: 0, from: [0, 0, 0], rush: 0 };
        const heard = stones.fresh.heard([x, y, z]);
        const indoors = !!cabs?.sheltered || !!enclosureAt(kit, [x, y, z]);
        return indoors ? { ...heard, level: 0.35 * heard.level } : heard;
      });
      audio.attach(brook);
      let lookIn = 0;
      systems.push({
        id: 'brook-voice',
        order: SYSTEM_ORDER.audio + 4,
        update(dt) {
          lookIn -= dt;
          if (lookIn > 0) return;
          lookIn = 0.15;
          brook.update();
        },
      });
    }
    if (passages) {
      const running = new BrookVoice(() => {
        const { camera } = render;
        const { x, y, z } = camera.position;
        if (clock.paused || !world.sampleWater([x, y, z]).submerged || aboard())
          return { level: 0, from: [0, 0, 0], rush: 0 };
        return passages.heard([x, y, z]);
      }, narrows);
      audio.attach(running);
      let lookIn = 0;
      systems.push({
        id: 'passage-voice',
        order: SYSTEM_ORDER.audio + 4,
        update(dt) {
          lookIn -= dt;
          if (lookIn > 0) return;
          lookIn = 0.15;
          running.update();
        },
      });
    }
    if (streamed) {
      const back = new BrookVoice(() => {
        if (!ridersAir || clock.paused || aboard()) return { level: 0, from: [0, 0, 0], rush: 0 };
        return ridersAir.heard();
      }, holes);
      audio.attach(back);
      let lookIn = 0;
      systems.push({
        id: 'riders-air-voice',
        order: SYSTEM_ORDER.audio + 4,
        update(dt) {
          lookIn -= dt;
          if (lookIn > 0) return;
          lookIn = 0.15;
          back.update();
        },
      });
    }
    if (far) {
      const under = new UnderVoice(() => {
        const { camera } = render;
        const { x, y, z } = camera.position;
        const { held, freed } = far.under.state;
        const away: [number, number, number] = [heart[0] - x, heart[1] - y, heart[2] - z];
        const metres = Math.hypot(...away);
        const near = inHollow([x, y, z]) && !clock.paused ? Math.max(0.12, 1 - metres / 330) : 0;
        const one = Math.max(1, metres);
        return {
          level: near * (aboard() || world.sampleWater([x, y, z]).submerged ? 0.45 : 1),
          from: [away[0] / one, away[1] / one, away[2] / one],
          swell: swellAt(clock.elapsed, metres),
          held,
          freed,
        };
      });
      audio.attach(under);
      let lookIn = 0;
      systems.push({
        id: 'under-voice',
        order: SYSTEM_ORDER.audio + 5,
        update(dt) {
          lookIn -= dt;
          if (lookIn > 0) return;
          lookIn = 0.15;
          under.update();
        },
      });
    }
    audio.attach(machines);
    audio.attach(homeMusic);
    audio.attach(large);
    systems.push(
      space,
      space.feeler,
      machines,
      homeMusic,
      large,
      own,
      aloud,
      ...soundingVoice(audio, services, aboard),
      bellVoice(audio, clock, () => bell),
    );
  }
  // Carrying and making things. Every part reads the one expedition record.
  let deposits: Deposits | undefined;
  let decoys: Decoys | undefined;
  let bellLines: BellLines | undefined;
  let bellows: Bellows | undefined;
  let snapper: Snapper | undefined;
  let wall: PhotoWall | undefined;
  let album: PhotosPage | undefined;
  /** A find that is in the journal already, by the body that it belongs to. */
  let familiar: (body: string) => string | null = () => null;
  const beatFrom = beatSource(services.content);
  let salvage: Salvage | undefined;
  let diver: Breath | undefined;
  let samples: LivingSamples | undefined;
  let tools: HandTools | undefined;
  let alive: ReturnType<typeof sampledHerds> = {};
  if (kit && skimmer && outing) {
    const still = () => settings.values.reducedMotion;
    const blade = new ToolCell(kit, still);
    const breathe = (fraction: number) => player.refillAir(fraction);
    // A power cell goes to what they are in, then to what is in their hands.
    const power = (): string | null => {
      if (vehicles?.piloted) return vehicles.recharge();
      if (cabs?.inside) return cabs.recharge();
      if (skimmer.view?.swapping || blade.swapping) return null;
      const wanting = skimmer.wanting || blade.wanting;
      if (habitats?.dark || (habitats?.hungry && !wanting)) return habitats.recharge();
      // Work that stands still for want of it comes first, and then whichever has less left.
      const starved = !!(deposits?.starved || salvage?.starved);
      const first = starved || !kit.loadout.driveSpeed || blade.charge < kit.drive;
      return kit.handCell() && (blade.wanting || !skimmer.wanting) && (first || !skimmer.wanting)
        ? blade.recharge()
        : skimmer.recharge();
    };
    // Whatever they breathe, eat, drink or put on a wound goes through their hands, and does them
    // good a moment later. Returns why it would be wasted.
    const consume = ({ id, use }: Pick<ItemDefinition, 'id' | 'use'>): string | null => {
      if (!use) return null;
      // One that they have only just begun on counts as had.
      hands?.hurry();
      if (!kit.pack.count(id)) return 'That was the last one.';
      const refusal = use.breath
        ? player.wantsAir
          ? null
          : 'Your air is already full.'
        : kit.survival.wasted(use);
      if (refusal) return refusal;
      const land = () => {
        if (kit.pack.count(id) && !(use.breath ? !breathe(use.breath) : kit.survival.take(use)))
          kit.consume(id);
      };
      const { condition } = kit.survival;
      const now = player.air < 0.12 || condition < 0.2;
      if (hands)
        hands.help(itemId(id), land, { now, danger: player.air < 0.4 || nerves().fear > 0.4 });
      else land();
      // The picture in the air makes way for whatever takes both hands.
      if (hands?.wantsBoth) menu?.close();
      return null;
    };
    // Returns why it could not be used, and only takes one from the pack when it was.
    const use = ({ id, use }: Pick<ItemDefinition, 'id' | 'use'>): string | null => {
      if (use && !use.lure && !use.line && !use.bellows && !use.camera && !use.charge)
        return consume({ id, use });
      const refusal = use?.lure
        ? (decoys?.drop(id, use.lure) ?? null)
        : use?.line
          ? (bellLines?.start() ?? null)
          : use?.bellows
            ? (bellows?.stand() ?? null)
            : use?.camera
              ? (snapper?.toggle() ?? null)
              : use?.charge
                ? power()
                : 'That cannot be used.';
      // A power cell stays theirs, with whatever is left in it.
      if (!refusal && !use?.charge && !use?.camera) kit.consume(id);
      return refusal;
    };
    const projector = new WallProjector(still);
    const darkroom = new Darkroom(
      photos,
      (find) => content.discovery(discoveryId(find))?.title ?? null,
      (photo) => wall?.fresh(photo),
    );
    kit.darkroom = darkroom;
    const printer = new Printer(still, (item) => darkroom.loan(item));
    const works = new Workshop(kit, printer, darkroom);
    works.init(services);
    const benchMenu: BenchMenu = (atWork = new BenchMenu(uiRoot, kit, works));
    const fabricator: FabricatorMenu = (maker = new FabricatorMenu(
      uiRoot,
      kit,
      works,
      projector,
      (target) => camp.maker(target) ?? habitats?.maker(target) ?? aboard(target),
      ({ bench, site }) => {
        benchMenu.open(bench, site);
      },
    ));
    padMenus.beside = (code, again) => fabricator.press(code, again);
    const open: OpenBench = (bench, page) => {
      if (page !== 'make') menu?.open(bench, page);
      else benchMenu.open(bench);
    };
    const camp = new SurveyCraft(interaction, kit, open, still, BEAT);
    cabinLight = (share) => {
      camp.light(share);
    };
    arrival = new Arrival({
      landing: streamed?.spawnPoint() ?? craftOrigin,
      beat: BEAT,
      still,
      taken: elsewhere,
      flow: (dt) => {
        render.advanceWeather(dt);
      },
      pen: (seconds) => {
        camp.filmed = seconds;
      },
    });
    habitats = new HabitatSystem(interaction, kit, uiRoot, open, still);
    const house = habitats;
    const roars = (cue: AudioCueId) => roarCues.has(cue);
    const chimes = new Chimes(kit.habitats, {
      raised: (home) => house.raised(home),
      looming: () => looming(),
      hull: () => (vehicles?.piloted ? vehicles.hullAt : null),
      roars,
    });
    habitats.chimes = chimes;
    if (homeMusic) habitats.songs = new OwnSongs(new IndexedSongs(), homeMusic);
    const animals = new Map(
      content.bundle.creatures
        .filter((one) => !one.deprecated && drawable(one))
        .map((one) => [one.scanDiscovery ?? one.id, one]),
    );
    seat = new Seat(uiRoot, player, still);
    habitats.seat = seat;
    const bed = (waking = new Waking(player, {
      still,
      share: () => settings.values.headMotion / 100,
      rouse: () => hands?.rouse(),
    }));
    const shudder = new Shudder(house, roars, still);
    const down = streamed;
    const adrift =
      down &&
      (sinking = sinkHomes(uiRoot, kit, house, open, {
        passage: {
          feet: () => player.feet,
          yaw: () => player.saveProvider().capture().yaw,
          async load(at) {
            player.setRelocating(true);
            await down.prepareGround(at);
            await down.settled();
          },
          place,
          release: () => {
            player.setRelocating(false);
          },
        },
        ground: () => habitatGround(services),
        survey: (at, metres) => down.peek(at, metres),
        still,
        share: () => settings.values.headMotion / 100,
        sand: (hard) => {
          shudder.hit(hard);
        },
        wake: (bunk) => {
          if (lids) lids.startled = true;
          return bed.begin(bunk, false);
        },
        moor: () => vehicles?.moor(),
        finds: content.bundle,
        found: (id) => discovery.isRecorded(discoveryId(id)),
      }));
    const asks = content.bundle.creatures.find(({ habit }) => habit === 'asks_for_touch');
    const past = (memories = new Memories({
      free: () =>
        !elsewhere() &&
        !waking?.away &&
        !vehicles?.active &&
        !cabs?.aboard &&
        !builder?.active &&
        !maker?.near &&
        !hands?.glancing &&
        !hands?.masking &&
        !trapped() &&
        !uiRoot.querySelector('dialog[open]'),
      housed: () => !!habitats?.here(),
      looming: () => looming(),
      strokes: () => !!stroked(),
      voices: (cue) => animalRecordings.has(cue),
      drawable,
      ...(asks?.habit && { strokedHabit: asks.habit }),
    }));
    persistence.register(past.saveProvider());
    const dreamer = (night = new Night(uiRoot, past, audio, dreamVoice, {
      still,
      gentle: () => settings.values.softSounds,
      known: () =>
        discovery
          .recordedDiscoveries()
          .flatMap(({ discovery: id }) => animals.get(id)?.habit ?? []),
      draw: (habit, shade) => likeness({ habit }, shade),
    }));
    // Whoever only wants some time to go by gets up as they always did.
    let long = false;
    habitats.nights = {
      fall: () => {
        dreamer.fall();
      },
      dream: () => {
        long = past.up >= TIRED;
        return dreamer.dream();
      },
      rise: (bunk, bad) => {
        dreamer.rise();
        if (lids) lids.startled = bad;
        return long && bunk ? bed.begin(bunk, bad) : Promise.resolve();
      },
    };
    habitats.menagerie = {
      known: () =>
        discovery.recordedDiscoveries().flatMap((record) => {
          const one = animals.get(record.discovery);
          const { observation: note = '', species } = content.discovery(record.discovery) ?? {};
          const id = one?.regions[0] ?? '';
          const region = { id, name: content.bundle.regions.find((r) => r.id === id)?.name ?? '' };
          return one ? [{ id: one.id, name: one.name, species, note, region }] : [];
        }),
      figure: (id) =>
        likeness(content.bundle.creatures.find((one) => one.id === id) ?? { habit: undefined }),
    };
    const away = () => chase?.away ?? 0;
    let airLeft = 1;
    bus.on('player:dive-changed', ({ breath }) => (airLeft = breath));
    vehicles = new Vehicles(
      uiRoot,
      interaction,
      kit,
      player,
      still,
      (vessel) => {
        open(vessel, 'pack');
      },
      away,
      () => ({ progress: scanning(), spot: interaction.spot }),
      {
        looming: () => looming(),
        chest: () => hands?.motion.fill ?? 0.5,
        air: () => airLeft,
        lamp: () => !!gear.shining,
        palms: () => hands?.palms ?? [],
      },
      () => {
        const { steering: flying, values } = settings;
        const { invertY, levels } = values;
        return { hand: flying !== 'look', push: flying === 'push', upended: invertY, levels };
      },
    );
    vehicles.fends = fends;
    habitats.harbour = vehicles;
    deposits = new Deposits(interaction, kit, still);
    salvage = new Salvage(interaction, kit, still);
    const [seams, wrecks] = [deposits, salvage];
    const yard: Shipyard = {
      setDown: (feet, yaw, pitch) => {
        player.setDown(feet, yaw, pitch);
      },
      open: (vessel) => {
        open(vessel, 'pack');
      },
      grid: ([x, y, z]) =>
        habitats?.cable([x, y, z]) ??
        (Math.hypot(x - craftOrigin[0], z - craftOrigin[2]) < 14 ? kit.craft.power : null),
      sleep: (warm, minutes, bunk) => {
        habitats?.sleep(warm, minutes, bunk);
      },
      still,
      away,
      gum: () => suits?.gummed(),
      refit: (vessel) => {
        const page = new RefitPage(kit, vessel, () => {
          horizons.raiseNext(vessel);
        });
        open(aboardOf(vessel, { name: `The ${vessel.name}'s plans`, verb: 'Refit', page }), 'make');
      },
      furnish: (vessel, spot) => {
        const page = new FurnishPage(kit, vessel, spot, () => {
          horizons.altered();
        });
        open(aboardOf(vessel, { name: `The ${vessel.name}`, verb: 'Furnish', page }), 'make');
      },
      work: (vessel, at) => {
        open(aboardOf(vessel, benches[at](vessel)), 'make');
      },
      journal: () => {
        menu?.showFindings();
      },
      fly: (vessel) => {
        vehicles?.board(vessel);
      },
      taken: () => {
        vehicles?.changed();
      },
      watching: () => chase?.watching ?? null,
    };
    /** Whatever is made aboard comes out of her stores, on her own power. */
    const aboardOf = (vessel: Vessel, bench: Omit<Bench, 'storage' | 'power'>): Bench => ({
      storage: vessel.storage,
      power: vessel.power,
      ...bench,
    });
    const aboard = (target: EntityId): Maker | null => {
      const vessel = horizons.makerOf(target);
      const site = vessel && horizons.makerSite(vessel);
      return site ? { bench: aboardOf(vessel, { name: 'Bodger' }), site } : null;
    };
    const benches: Record<
      Parameters<Shipyard['work']>[1],
      (vessel: Vessel) => Omit<Bench, 'storage' | 'power'>
    > = {
      galley: (vessel) => ({
        ...{ name: 'Galley', verb: 'Cook', station: 'galley' },
        ...horizons.servery(vessel, 'galley'),
      }),
      bench: (vessel) => ({ name: 'Workbench', ...horizons.servery(vessel, 'bench') }),
      // It asks a home for nothing but what is in its lockers, and her stores do as well.
      laboratory: ({ storage }) => {
        const lockers: Pick<Home, 'storage'> = { storage };
        const page = new LabPage(kit, lockers as Home);
        return { name: 'Laboratory', verb: 'Study', page };
      },
    };
    const horizons = new Horizons(uiRoot, interaction, kit, yard);
    vessels = horizons;
    // Every kind of vehicle that somebody climbs into. All the rest is asked of the one they are in.
    const striders = new Striders(uiRoot, interaction, kit, yard);
    const kinds = [
      striders,
      new Atlases(uiRoot, interaction, kit, yard, [
        (eye, look, metres) => seams.prize(eye, look, metres),
        (eye, look, metres) => wrecks.prize(eye, look, metres),
      ]),
      horizons,
      (bell = new DivingBell(uiRoot, interaction, {
        setDown: (feet, yaw, pitch) => {
          player.setDown(feet, yaw, pitch);
        },
        still,
        breath: () => ({ holding: !!chest?.holding, gasp: chest?.gasp ?? 0 }),
        voice: () => mic?.noise ?? 0,
        scans: () => scanning() > 0,
        shaken: (strength) => {
          jolted(strength);
        },
      })),
    ];
    persistence.register(bellSave(bell));
    const lodes = new Lodes(kit);
    buried = lodes;
    striders.digs = lodes;
    systems.push(lodes);
    const { habitats: places } = kit;
    kit.fleet.berths = () => [...places.berths(), ...horizons.berths()];
    cabs = new Cabs(kinds);
    // Everything that can be flown or driven, for the view of it from outside.
    painting = new PaintMenu(uiRoot, vehicles, breathe, still, () => {
      interaction.relabel();
    });
    chase = new ChaseView(
      [painting.subject, vehicles.outside, ...kinds.map(({ outside }) => outside)],
      still,
    );
    builder = new Builder(uiRoot, kit, habitats, still, {
      changed() {
        vehicles?.changed();
        cabs?.changed();
      },
      aboard: () => !!cabs?.aboard || !!vehicles?.piloted || !!sinking?.active,
      focus: () => (vehicles?.active || seat?.taken ? 'use' : interaction.kind),
      called: () => snapper?.builds ?? input.wasPressed('build'),
      list: () => menu?.openBuilding(),
      stand: (vehicle, aim) => cabs?.site(vehicle, aim) ?? null,
    });
    settings.hands.loosens = () => !!builder?.loosens;
    const edges = new EdgeLook(window);
    // Pushed to an edge by hand the view goes there. Else it turns to what has just come up.
    settings.hands.edges = () => {
      // A finger leaves no pointer behind at the edge.
      const pushed = input.device === 'touch' ? ([0, 0] as const) : edges.amount();
      return pushed[0] || pushed[1] ? pushed : fabricator.pull();
    };
    const watch = new OutingSystem(kit, outing, {
      aboard: () => !!vehicles?.piloted || !!cabs?.aboard,
    });
    decoys = new Decoys(
      kit,
      interaction,
      () =>
        vehicles?.piloted || cabs?.aboard
          ? 'Not from in here.'
          : habitats?.here()
            ? 'It would only keep you awake in here.'
            : null,
      still,
    );
    bellLines = new BellLines(
      kit,
      interaction,
      () =>
        vehicles?.piloted || cabs?.aboard
          ? 'Not from in here.'
          : habitats?.here()
            ? 'It needs water to hang in.'
            : null,
      still,
    );
    persistence.register(bellLines.saveProvider());
    bellows = new Bellows(
      kit,
      interaction,
      () =>
        vehicles?.piloted || cabs?.aboard
          ? 'Not from in here.'
          : habitats?.here()
            ? 'It has to stand under water.'
            : null,
      breathe,
      still,
      (name) => tools?.part(name),
    );
    persistence.register(bellows.saveProvider());
    snapper = new Snapper(uiRoot, kit, photos, {
      movement: () => player.movementMode,
      barred: () => !!vehicles?.piloted || !!cabs?.driven || trapped() || !!maker?.up,
      sighted: () => hands?.sighted ?? 0,
      when: () => ({ day: dayAt(sky?.seconds ?? 0), hour: hourAt(sky?.seconds ?? 0) }),
      dark: () => {
        if (habitats?.here()) return habitats.dark;
        const { y } = render.camera.position;
        return y < -DIM || (sky?.daylight ?? 1) < 0.25;
      },
      flash: (strength) => {
        gear.flash(strength);
      },
      subject: (share) => subjectOf(render.camera, physics, share, familiar),
      beat: (eye) => {
        const since = clock.elapsed % BEAT;
        return { since, until: BEAT - since, from: beatFrom(eye) };
      },
      listen: (on) => {
        audio.listenAlong(on);
      },
      heard: () => audio.overheard(),
      still,
      part: (name) => {
        if (!tools) throw new Error('No tools to hold');
        return tools.part(name);
      },
    });
    const wet = () => ['swimming', 'diving', 'piloting'].includes(player.movementMode);
    const photoWall = (wall = new PhotoWall(uiRoot, kit, darkroom, interaction, {
      here: () => habitats?.here() ?? null,
      viewOf: (home) => habitats?.viewOf(home) ?? null,
      locker: (target) => !!habitats?.isLocker(target),
      movement: () => player.movementMode,
      barred: () => !!vehicles?.piloted || !!cabs?.driven || trapped() || !!maker?.up,
      still,
      before: (photo) => {
        photoVoice.near(photo);
      },
    }));
    album = new PhotosPage(darkroom, {
      carry: (id) => {
        photoWall.carry(id);
      },
      refusal: () => (wet() ? 'It stays in the sleeve while your hands are wet.' : null),
      home: (id) => kit.habitats.homes.find((home) => home.id === id)?.name ?? null,
    });
    let sweep = 0;
    systems.push(decoys, bellLines, bellows, snapper, photoWall, {
      id: 'old-pictures',
      order: SYSTEM_ORDER.ui,
      init() {
        if (speedTest) return;
        // Without the saves nobody knows which of them are still wanted, and then all of them stay.
        sweep = window.setTimeout(() => {
          void new IndexedDBStore()
            .all()
            .then((all) =>
              Promise.all([sweepPictures(pictures, all), sweepPictures(photoSounds, all)]),
            )
            .catch(() => undefined);
        }, SWEEPS * 1000);
      },
      dispose() {
        window.clearTimeout(sweep);
      },
    });
    samples = new LivingSamples(interaction, kit, () => alive);
    tools = new HandTools(kit, {
      deposits,
      salvage,
      samples,
      building: () => !!builder?.active,
      cell: blade,
    });
    render.add(tools.sample, 'viewmodel');
    trap = new Fingertrap({
      deposits,
      movement: () => player.movementMode,
      still,
      share: () => settings.values.headMotion / 100,
      striker: () => tools?.striker ?? { what: 'scanner', tool: null },
      knock: (harm) => {
        kit.survival.knock(harm);
      },
      shout: (seconds) => diver?.shout(seconds),
    });
    stoop = new Stoop({
      work: () => deposits?.groundwork ?? null,
      still,
      held: () => !!trap?.snare || !!hitch?.on,
      share: () => settings.values.headMotion / 100,
    });
    const rescue: Rescue = {
      aboard: () => !!vehicles?.piloted || !!cabs?.aboard,
      climb: () => player.climb,
      async bring(feet, yaw, call) {
        const here = player.saveProvider().capture().position;
        player.setRelocating(true);
        try {
          await streamed?.prepareGround(feet);
          if (call.aborted) return;
          place(feet, yaw);
          // A room's floor and walls have to be there before anybody stands in it.
          habitats?.arrive(feet);
        } catch (error) {
          // A failed fetch may have let go of the ground they were standing on.
          await streamed?.prepareGround(here);
          throw error;
        } finally {
          player.setRelocating(false);
        }
      },
      still,
      adrift: () => !!sinking?.active,
    };
    survival = new SurvivalSystem(uiRoot, kit, interaction, rescue);
    const wayBack = new WayBack(uiRoot, kit, rescue);
    const homes = new HomePage(kit, habitats, wayBack);
    const building = new BuildPage(kit, builder);
    menu = new KitMenu(uiRoot, kit, use, building, homes, new TripsPage(outing), () =>
      bell?.inside ? null : cabs?.driven,
    );
    menu.takeOut = () => builder?.takeOut() ?? null;
    menu.busy = trapped;
    menu.paint = (vessel, relock) => {
      painting?.open(vessel, relock);
    };
    menu.photos = album;
    const left = new LeftBreath({
      out: () => !vehicles?.piloted && !cabs?.aboard,
      hand: (side, out) => hands?.hold(side, out) ?? false,
      passing: () => {
        const by = looming()
          .filter(({ far }) => far < 30)
          .map(({ at }) => ({ at, reach: 12, force: 0.5 }));
        const hull = vehicles?.piloted && vehicles.hullAt;
        return hull ? [...by, { at: hull, reach: 6, force: 0.8 }] : by;
      },
      still,
    });
    persistence.register(left.air.saveProvider());
    systems.push(
      left,
      survival,
      trap,
      stoop,
      deposits,
      salvage,
      samples,
      skimmer,
      blade,
      (diver = new Breath(
        () => !!vehicles?.piloted || !!cabs?.aboard,
        still,
        (out, effort) => {
          if (!aloud?.breathe(out)) own?.breathe(out, effort);
        },
        left.air,
      )),
      (lastAir = new LastAir({
        emptied: (out) => {
          diver?.choke(out);
        },
        heaved: (strength) => {
          heaves(strength);
        },
        winded: (strength) => {
          own?.winded(strength);
        },
        gentle: () => settings.values.softSounds,
      })),
      (chest = new HeldBreath(
        {
          free: () =>
            !vehicles?.piloted &&
            (!cabs?.driven || !!bell?.inside) &&
            !trapped() &&
            !uiRoot.querySelector(MENU),
          // Sitting still costs nothing, however fast the seat goes down.
          pace: () => (bell?.inside ? 0 : (diver?.speeds ?? 0)),
          fear: () => (first?.airless ? 0 : nerves().fear),
          relieved: () => !!first?.relieved,
        },
        () => {
          audio.hold(breathless.hush);
        },
        (strength) => {
          heaves(strength);
        },
      )),
      (whistling = new Whistling({
        blowing: () => !!mic?.whistling,
        free: () =>
          !chest?.holding &&
          !vehicles?.piloted &&
          !cabs?.driven &&
          !trapped() &&
          !waking?.down &&
          !uiRoot.querySelector(MENU),
        masked: () => !!hands?.masked,
        // Inside a home or a hull it stays with them.
        open: () => !habitats?.here() && !cabs?.sheltered,
      })),
      (eyes = new ClosedEyes({
        free: () =>
          !elsewhere() &&
          !trapped() &&
          !waking?.down &&
          !snapper?.view &&
          !maker?.up &&
          !builder?.active &&
          !uiRoot.querySelector(MENU),
        heeds: (much) => {
          audio.attend(much);
        },
      })),
      new WhistledBack(() => followed()),
      camp,
      chimes,
      habitats,
      ...(adrift ? [adrift, adrift.picture, adrift.home] : []),
      shudder,
      vehicles,
      ...kinds,
      chase,
      chase.home,
      seat,
      seat.home,
      waking,
      waking.home,
      arrival,
      arrival.home,
      memories,
      night,
      builder,
      new HomeWatch(uiRoot, kit, habitats),
      ...soundingDangers({
        kit,
        interaction,
        sheltered: () => !!habitats?.here() || !!cabs?.sheltered,
        piloting: () => !!vehicles?.piloted || !!cabs?.driven,
        still,
        breathe,
        gasping: () => !!lastAir?.fresh,
      }),
      wayBack,
      menu,
      painting,
      regard,
      benchMenu,
      fabricator,
      projector,
      printer,
      edges,
      new ItemFeed(uiRoot, kit),
      watch,
      {
        id: 'expedition',
        order: interaction.order,
        init() {
          bus.on('save:loaded', () => {
            kit.settle();
            // The craft now has a real hull. An older save can stand where a wall is.
            const provider = player.saveProvider();
            const pose = provider.capture();
            const clear = clearHull(pose.position);
            if (clear) provider.restore({ ...pose, position: clear });
          });
        },
        update(dt) {
          if (clock.paused) return;
          kit.charge(dt);
          if (trapped()) return;
          const carried = (effect: keyof NonNullable<ItemDefinition['use']>) =>
            [...kit.items.values()].find(({ id, use }) => use?.[effect] && kit.pack.count(id) > 0);
          const say = (text: string, kind: 'answer' | 'system' = 'answer') => {
            bus.emit('ui:notification', { kind, text });
          };
          if (input.wasPressed('recharge') && !vehicles?.seal()) {
            const refusal = power();
            if (refusal) say(refusal);
          }
          if (
            input.wasPressed('bare_hands') &&
            !vehicles?.piloted &&
            !cabs?.driven &&
            !uiRoot.querySelector(MENU)
          ) {
            kit.toggleHands();
            bus.emit('audio:cue', { cue: audioCueId('kit_move'), position: null });
          }
          if (input.wasPressed('quick_use')) {
            // Air first, under water. Then whatever is most pressing that the pack can answer.
            const flask = carried('breath');
            if (flask && !use(flask)) return;
            const needs = kit.survival.needs();
            const help = needs.map(carried).find((item) => item);
            const refusal = help ? use(help) : null;
            if (help) say(refusal ?? `${help.name} used.`, refusal ? 'answer' : 'system');
            else
              say(
                needs.length
                  ? 'Nothing in your pack would help.'
                  : flask
                    ? 'You need nothing now.'
                    : 'No air flask in your pack.',
              );
          }
        },
        dispose() {
          tools?.dispose();
        },
      },
    );
  }
  if (streamed && !orbitOnly) {
    const still = () => settings.values.reducedMotion;
    /** Rooms and hulls keep the sea out of their ears, and most of what goes on in it. */
    const housed = () => !!habitats?.here() || !!cabs?.sheltered || !!vehicles?.piloted;
    const shaken = new Nerves(() => nerves().fear, housed);
    // Each is drawn beside the game once they have one, so that it is there when they want it.
    const supplies = new SuppliesInHand();
    const expect = () => {
      for (const slot of kit?.pack.contents() ?? []) if (slot) supplies.expect(slot.item);
    };
    bus.on('inventory:changed', ({ delta, item }) => {
      if (delta > 0) supplies.expect(item);
    });
    bus.on('save:loaded', expect);
    const heavy = new HeavyInHand();
    // What the first wrecks give, before anybody has found one.
    heavy.expect('itm_hull_panel');
    systems.push({
      id: 'heavy-in-hand',
      order: SYSTEM_ORDER.gameplay,
      dispose() {
        heavy.dispose();
      },
    });
    systems.push({
      id: 'supplies-in-hand',
      order: SYSTEM_ORDER.gameplay,
      dispose() {
        supplies.dispose();
      },
    });
    /** What the weather is like for somebody's sleeves. */
    const wears = (suits = new SuitWear(() => {
      const indoors = housed();
      if (indoors || !sky) return { sun: 0.35, rain: 0, indoors };
      const { x, y, z } = render.camera.position;
      const open = world.groundAt?.(x, z, y)?.open ?? 1;
      const rain = sky.sheltered ? 0 : sky.rain * Math.min(1, open / 0.6);
      return { sun: sky.daylight * (1 - 0.6 * sky.cloud) * open, rain, indoors };
    }));
    persistence.register(wears.saveProvider());
    const kitInHand = new FirstPersonKit({
      movement: () => player.movementMode,
      reducedMotion: () => settings.values.reducedMotion,
      share: () => settings.values.headMotion / 100,
      lowered: () => !!maker?.up,
      abed: () => !!waking?.down,
      createKit: () => makeFieldKit(render.assets, bus),
      own: () => player,
      bracing: () => player.bracing,
      gliding: () => player.gliding,
      scanInFocus: () => interaction.scanInFocus,
      work: () => {
        const work = tools?.view(clock.elapsed) ?? { stroke: null, tool: null };
        // What carries them goes on by itself, so they can let go of it for a picture.
        const drive = snapper?.view ?? (hitch?.on ? null : (wall?.view ?? skimmer?.view)) ?? null;
        return { ...work, drive };
      },
      bare: () => !!kit?.bareHanded,
      senses: {
        glance: regard.glance,
        scan: () => scanning(),
        hour: () => (sky ? hourAt(sky.seconds) : null),
        lungs: () => diver?.lungs ?? null,
        left: () => {
          const { x, y, z } = render.camera.position;
          return vehicles?.waiting([x, y, z]) ?? null;
        },
        handling: (item) => (kit?.items.get(item)?.use?.charge ? 'slot' : null),
        picture: () => menu?.picture ?? atWork?.picture ?? null,
        outside: () => elsewhere(),
      },
      supplies,
      heavy,
      within: () => cabs?.within() ?? null,
      fins: () => (kit?.loadout.swimSpeed ?? 1) > 1,
      suit: () => kit?.wornIn('body')?.id ?? null,
      wears,
      shower: showerHead(),
      chair: () => seat?.handles ?? null,
      handles: () => vehicles?.handles() ?? cabs?.handles() ?? null,
      find: (item) => {
        const found = kit?.items.get(item);
        return found ? findLook(found) : null;
      },
      stroked: () => stroked(),
      door: () => vehicles?.door() ?? cabs?.door() ?? null,
      nerves: () => shaken,
      snare: () => trap?.snare ?? null,
      ground: () =>
        deposits
          ? {
              work: deposits.groundwork,
              form: deposits.groundForm,
              spill: (at, grains) => {
                deposits.spill(at, grains);
              },
            }
          : null,
      clings: () => (cradle?.rests ? cradle : hitch) ?? null,
      sun: () => (sky ? { way: sky.sun, glare: lids?.dazzled ?? 0 } : null),
      stowaway: () => vehicles?.stowaway ?? null,
      hulls: (from, way, metres) => vehicles?.felt(from, way, metres) ?? null,
      glass: (from, way, metres) => habitats?.felt(from, way, metres) ?? null,
      winces: () => {
        lids?.wince();
        head.startle(0.4);
      },
      sound: (cue, volume) => audio.play(audioCueId(cue), { volume }),
      around: () => {
        const eye = render.camera.position.toArray();
        const swims = player.movementMode === 'swimming' || player.movementMode === 'diving';
        const craft = vehicles?.piloted
          ? vehicles.hullAt
          : cabs?.aboard?.craft === 'horizon'
            ? (cabs.hullAt ?? eye)
            : null;
        const at = craft ?? eye;
        const waves = stormSea?.waves;
        const wave =
          (swims || craft) && waves?.height && at[1] > SWELL_ENDS ? waves.at(at[0], at[2]) : null;
        const walled = housed() || !!ears?.underRock || !!(kit && enclosureAt(kit, eye));
        const rain = swims || walled || sky?.sheltered ? 0 : (sky?.rain ?? 0);
        const open = rain ? (world.groundAt?.(eye[0], eye[2], eye[1])?.open ?? 1) : 1;
        const evening = !!sky && !walled && sky.cloud < 0.6 && hourAt(sky.seconds) > 12;
        return {
          // A hull takes the edge off a quiet sea, and nothing off a storm.
          afloat: swims ? 1 : craft ? 0.5 + 0.5 * Math.min(1, Math.abs(wave?.rate ?? 0)) : 0,
          wave,
          walled,
          rain: rain * Math.min(1, open / 0.6),
          fear: nerves().fear,
          dusk: evening ? sky.sun : null,
          rapt: !!standingSea?.rapt,
          carries: (item) => !!kit?.pack.count(item),
        };
      },
    });
    interaction.hand = (grasp) => kitInHand.use(grasp);
    hands = kitInHand;
    const handPrints = new HandPrints({ palms: () => kitInHand.feels, digits });
    persistence.register(handPrints.prints.saveProvider());
    if (habitats) habitats.basin = kitInHand;
    const head = new HeadMotion(
      () => kitInHand.motion,
      still,
      // Whoever reads what stands in a wall, or strokes an animal, holds their head still.
      () =>
        (settings.values.headMotion / 100) *
        (1 - (maker?.near ?? 0)) *
        (1 - Math.max(calm.amount, lap.amount, trap?.hold ?? 0, hitch?.given ?? 0)),
      regard.glance,
    );
    const hearing = new Ears(audio, housed, () =>
      player.movementMode === 'piloting' ? null : kitInHand.motion,
    );
    plugged = () => hearing.alone;
    const eyelids = (lids = new Eyelids(
      still,
      () => housed() || elsewhere(),
      () => kitInHand.shaded,
      () => eyes?.shut ?? 0,
    ));
    const feeling = new Feeling({
      motion: () => (player.movementMode === 'piloting' ? null : kitInHand.motion),
      cutting: () => {
        const work = tools?.view(clock.elapsed);
        return !!work && work.stroke !== null && work.style === 'steady';
      },
      scan: () => scanning(),
      strokes: () => !!stroked(),
      carrier: () => hitch?.carrier ?? null,
      looming: () => looming(),
      indoors: () => !!habitats?.here(),
    });
    washed = (hard) => {
      feeling.washed(hard);
    };
    throughPalm = (what, loud) => {
      feeling.through(what, loud);
    };
    if (heartbeat)
      heartbeat.beats = (wait, rate, loud) => {
        feeling.beat(wait, rate, loud);
      };
    jolted = (strength) => {
      feeling.shock('hull', 0.75 * strength);
      head.startle(0.4 * strength);
    };
    heaves = (strength) => {
      feeling.heave(strength);
      head.startle(0.26 * strength);
    };
    // Whatever goes through them goes through all of them at once.
    let flinched = -Infinity;
    let shut = 0;
    shaken.onShock((what, strength) => {
      feeling.shock(what, strength);
      closeCalls.shock(what);
      if (what === 'blow') calm.end();
      if (what === 'blow') lap.end();
      if (what === 'blow') hitch?.release();
      if (what === 'blow') hearing.struck(strength);
      if (what === 'blow') chest?.lose();
      if (what !== 'roar') eyes?.startle();
      // Whoever has a hand in a clam does nothing but look at it.
      if (what === 'hull' || strength < 0.3 || trapped()) return;
      head.startle(strength);
      if (clock.elapsed - flinched < 7) return;
      flinched = clock.elapsed;
      eyelids.blink(0.6 + 0.4 * strength);
      kitInHand.flinch();
    });
    const swum = new SwumLight({
      out: () =>
        ['swimming', 'diving'].includes(player.movementMode) &&
        !elsewhere() &&
        !vehicles?.active &&
        !cabs?.aboard &&
        !habitats?.here(),
      lamp: () => !!gear.shining,
      still,
    });
    persistence.register(swum.swum.saveProvider());
    systems.push(
      swum,
      new Seeps(() => settings.values.reducedMotion),
      ...(localLight
        ? [
            returnFlow(
              localLight.puzzle,
              () => localLight.bank.solved,
              () => settings.values.reducedMotion,
              staging?.position,
            ),
          ]
        : []),
      gear,
      ...(sail ? [sail] : []),
      ...(cityParts?.systems ?? []),
      kitInHand,
      handPrints,
      {
        id: 'wrist-in-view',
        order: SYSTEM_ORDER.ui,
        // What there is to press can wait until the bracelet is down again, or their eyes are open.
        update: () => {
          const reads = kitInHand.glancing && (!elsewhere() || !!seat?.away);
          uiRoot.toggleAttribute('data-glancing', reads || !!eyes?.dark);
        },
      },
      shaken,
      hearing,
      head,
      new CrawlSpray(
        () => kitInHand.motion,
        () => sky?.daylight ?? 1,
        still,
      ),
      eyelids,
      new WindowSelf(
        {
          home: () => (elsewhere() && !seat?.taken ? null : (habitats?.mirror ?? null)),
          masked: () => kitInHand.masked,
        },
        new SelfLikeness(
          {
            camera: () => render.camera,
            now: () => clock.elapsed,
            still,
            body: () => kitInHand.motion,
            ground: () => player.feet?.[1] ?? render.camera.position.y - 1.62,
            chair: () => seat?.handles ?? null,
            tool: () => kitInHand.tooled(),
            given: (side, out) => {
              kitInHand.given(side, out);
            },
          },
          wardrobe,
        ),
      ),
      new Sight(
        () => nerves().fear,
        () => kitInHand.raised,
        () => settings.values.focus,
      ),
      new Blackout(
        still,
        () => settings.values.headMotion / 100,
        () => trap?.red ?? 0,
        () => Math.max(chest?.dim ?? 0, lastAir?.dim ?? 0),
        () => waking?.blurred ?? 0,
      ),
      {
        // Going up or down too fast is in their ears and in their balance as well.
        id: 'bends',
        order: SYSTEM_ORDER.audio - 3,
        update(dt) {
          const { level, warnings } = kit?.survival.bends ?? { level: 0, warnings: 0 };
          const { split, swim } = sightOf(level);
          hearing.daze = 0.6 * swim;
          hearing.drowsy = waking?.drowsy ?? 0;
          head.dizzy = swim;
          ringing?.set(clock.paused ? 0 : split * (settings.values.softSounds ? 0.5 : 1), dt);
          if (warnings > shut) eyelids.blink(0.8);
          shut = warnings;
        },
      },
      feeling,
      new VisorFilm(
        () => kitInHand.motion,
        () => kitInHand.pane,
        still,
      ),
      new MaskEyes(
        () => kitInHand.pane,
        () => nerves().fear,
      ),
    );
  }
  if (set === 'mock' && !orbitOnly) {
    const scanner = new ScannerSystem();
    const unregisterScan = scanner.register(target, discoveryId('mock_symbol_a'));
    const offScan = bus.on('scanner:scan-completed', ({ discovery }) => {
      if (discovery) bus.emit('save:requested', { reason: 'checkpoint' });
    });
    systems.push(scanner, {
      id: 'range-scan-target',
      order: scanner.order,
      dispose() {
        offScan();
        unregisterScan();
      },
    });
  }
  if (streamed && !orbitOnly) {
    const scanner = new ScannerSystem();
    scanning = () => Math.max(scanner.progress, deposits?.reading ?? 0);
    interaction.known = (id) => {
      const find = scanner.find(id);
      return !!find && discovery.isRecorded(find);
    };
    familiar = (body) => {
      const find = scanner.find(entityId(body));
      return find && discovery.isRecorded(find) ? find : null;
    };
    const shining: Lamp[] = [];
    const pod = drifters(content);
    const watch: LandSenses['watch'] = (id, discovery, site) => {
      const offScan = scanner.register(id, discovery);
      const offFocus = interaction.register(id, 'scan', site);
      return () => {
        offFocus();
        offScan();
      };
    };
    watched = watch;
    const passed = new Waysides({
      places: waysides,
      stances: waysideStances,
      watch: (id, discovery) => {
        const offScan = scanner.register(id, discovery);
        const offFocus = interaction.register(id, 'scan');
        return () => {
          offFocus();
          offScan();
        };
      },
    });
    systems.push(passed);
    if (buried)
      buried.watch = (id, find) => {
        const offScan = scanner.register(id, find);
        const offFocus = interaction.register(id, 'use', undefined, () => ({
          ...{ text: 'Too deep to dig by hand', blocked: true },
          name: discovery.isRecorded(find) ? content.discovery(find)?.title : undefined,
          scan: discovery.isRecorded(find) ? undefined : 'Scan',
        }));
        return () => {
          offFocus();
          offScan();
        };
      };
    const senses: Omit<LandSenses, 'indoors'> = {
      craft: () => vehicles?.hullAt ?? cabs?.hullAt ?? null,
      bow: () => cabs?.bow ?? null,
      lamps: () => {
        shining.length = 0;
        const beam = gear.shining;
        if (beam) shining.push(beam);
        if (habitats) shining.push(...habitats.windows);
        if (decoys) shining.push(...decoys.lamps);
        return shining;
      },
      hulls: () =>
        kit?.fleet.of('manta').map((vessel) => ({
          id: vessel.id,
          position:
            vessel === vehicles?.piloted ? (vehicles.hullAt ?? vessel.position) : vessel.position,
          piloted: vessel === vehicles?.piloted,
        })) ?? [],
      lures: () => decoys?.lures ?? [],
      cover: (at) => veils.cover(at),
      quiet: () => (kit?.loadout.quiet ?? 1) * (player.crouched ? 0.6 : 1),
      breath: () => ({ held: chest?.holding ? chest.hush : 0, gasp: chest?.gasp ?? 0 }),
      // What they say in a home stays there, and what they say on land is not for the sea.
      voice: (under) =>
        !habitats?.here() && !cabs?.sheltered && under === !!whistling?.under
          ? (mic?.noise ?? 0)
          : 0,
      struck: (craft, from, how) => {
        if (craft && cabs?.inside) cabs.shoved();
        else if (craft) vehicles?.shoved();
        else if (sea.sea.visitor.guard) sea.sea.visitor.guard(from);
        else {
          survival?.shoved();
          suits?.hurt(from, how);
        }
      },
      still: () => settings.values.reducedMotion,
      strata,
      watch,
    };
    const homeWalls = kit && new HomeWalls(kit.habitats);
    const veils = new Veils(senses);
    /** Every home, and the water that they first came down in, where they were only now and then. */
    const haunts = () => {
      const hour = sky?.seconds ?? clock.elapsed;
      const homes = kit?.habitats.homes ?? [];
      return [
        { at: world.spawnPoint(), seconds: clock.elapsed / 3 },
        ...homes.map(({ origin, pieces }) => ({
          at: origin,
          seconds: Math.min(
            clock.elapsed,
            Math.max(0, ...pieces.map(({ since }) => hour - (since ?? hour))),
          ),
        })),
      ];
    };
    const sea = new LivingSea(
      {
        ...senses,
        structures: () => [
          ...(homeWalls?.all() ?? []),
          ...(cabs?.hulls() ?? []),
          ...(standingSea?.structures() ?? []),
        ],
        gnawed: (id, share) => vehicles?.gnawed(id, share),
        haunts: () => haunts(),
        marvelled: () => marvelled(),
        carrier: () => hitch?.carrier ?? null,
        rated: () => kit?.survival.rated ?? 0,
      },
      pod && {
        pod,
        shell: () => createMantle(),
        charged: () => !!localLight?.bank.solved,
      },
    );
    /** Behind a wall, or a hull that stands still. One that moves is an animal to them. */
    const indoors = () => !!habitats?.here() || (!!cabs?.sheltered && !cabs.hullAt);
    const shore = new LivingLand({
      ...senses,
      indoors,
      sea: sea.sea,
      trodden: (eye, near, far) => paths?.stretch(eye, near, far) ?? null,
    });
    land = shore;
    alive = sampledHerds(sea, shore);
    townsfolk = new CityLife(senses, shore.land, {
      wind: (at, seconds) => cityWind(at, seconds, sky?.wind),
      columns: updrafts,
      stones: [...fins, ...roofFins].map(([x, z, half]) => ({ at: [x, z], half })),
      cups: cupPlaces,
    });
    /** An animal that something can be done with, and that can be scanned while they are at it. */
    const offered = (
      verb: InteractionVerb,
      words: string | (() => PromptLabel),
      id: EntityId,
      find: DiscoveryId | null | undefined,
      site: Parameters<typeof interaction.register>[2],
    ) => {
      const offScan = find ? scanner.register(id, find) : undefined;
      const offFocus = interaction.register(id, verb, site, () => ({
        ...(typeof words === 'string' ? { text: words } : words()),
        name: find && discovery.isRecorded(find) ? content.discovery(find)?.title : undefined,
        scan: find && !discovery.isRecorded(find) ? 'Scan' : undefined,
      }));
      const offRecord = bus.on('discovery:recorded', (fresh) => {
        if (fresh.discovery === find) interaction.relabel();
      });
      return () => {
        offRecord();
        offFocus();
        offScan?.();
      };
    };
    const openLife = new OpenLife(
      {
        ...senses,
        stroke: (id, find, site) => offered('pet', 'Pet', id, find, site),
        accept: (id, site) => interaction.register(id, 'use', site, () => ({ text: 'Take it' })),
        ...(kit && { presents: new Keepsakes(kit, render) }),
      },
      sea,
    );
    persistence.register(openLife.bonds.saveProvider());
    persistence.register(sea.familiars.saveProvider());
    persistence.register(sea.regular.saveProvider());
    tenants = new Tenants(sea, openLife);
    const lost =
      kit &&
      new LostLife(
        {
          watch,
          goods: new LostGoods(kit, render, content.bundle.deposits ?? []),
          accept: (id, site, name) =>
            interaction.register(id, 'use', site, () => ({ text: 'Take it', name: name() })),
        },
        sea,
      );
    if (kit && lost && decoys) {
      persistence.register(lost.things.saveProvider());
      openLife.present.left = (item, at) => {
        lost.lose({ item, count: 1 }, at, at);
      };
      systems.push(
        new LettingGo(kit, lost, decoys, () =>
          habitats?.here() || vehicles?.piloted || cabs?.aboard
            ? render.camera.position.toArray()
            : null,
        ),
      );
    }
    if (kit && habitats) {
      const rooms = habitats;
      const goods = kit;
      cradle = new Cradle({
        camera: () => render.camera,
        elapsed: () => clock.elapsed,
        turn: (yaw, pitch) => {
          player.turn(yaw, pitch);
        },
        still: senses.still,
      });
      const lit = (home: Home) => rooms.lit(home);
      raised = new RaiseLife(
        {
          ...{ watch, still: senses.still, lap: cradle, pack: nursery(goods) },
          offer: (id, verb, find, site, words) => offered(verb, () => words(), id, find, site),
          place: () =>
            rooms.here()
              ? 'home'
              : vehicles?.piloted || cabs?.aboard
                ? 'craft'
                : player.movementMode === 'swimming' || player.movementMode === 'diving'
                  ? 'sea'
                  : 'land',
          bowls: () => warmNests(goods, lit),
          holding: () => hitch?.holds ?? null,
          notify: (text) => {
            bus.emit('ui:notification', { kind: 'system', text });
          },
          relabel: () => {
            interaction.relabel();
          },
        },
        sea,
      );
      persistence.register(raised.record.saveProvider());
      const one = raised;
      rooms.nests = {
        label: (home, piece) => one.label(home.id, piece.id, lit(home) && !home.rationed),
        use: (home, piece) => {
          one.use(home.id, piece.id);
        },
        lifts: (home, piece) => one.lifts(home.id, piece.id),
      };
    }
    const giants = new GiantLife(senses, sea);
    const slopes = new SlopeLife(senses, sea);
    const depths = soundingLife(senses, sea.sea);
    let all: readonly Mount[] | undefined;
    let parts: readonly LargeBody[] | undefined;
    let eldest: readonly LargeBody[] = [];
    const mounts = () =>
      (all ??= [...sea.mounts, ...giants.mounts, ...depths.mounts, ...(raised?.mounts ?? [])]);
    carriers = mounts;
    /** The shoal in the bay before the landing. It is only known once there are any. */
    let small: Shoal | undefined;
    const outside = ({ home }: Shoal) => Math.hypot(home[0], home[2] + 20);
    const landing = streamed.spawnPoint();
    if (waking) {
      const bed = waking;
      first = new FirstBreath(uiRoot, {
        wake: () => bed.begin({ lie: cabinLie }, false),
        stepOut: () => {
          player.setDown(landing, player.saveProvider().capture().yaw);
        },
        cabin: (share) => cabinLight?.(share),
        inside: () => !!player.feet && inCabin(player.feet),
        swims: () =>
          (player.movementMode === 'swimming' || player.movementMode === 'diving') &&
          !vehicles?.piloted &&
          !cabs?.aboard,
        air: () => player.air,
        fill: () => {
          player.refillAir(1);
        },
        holds: () => !!chest?.holding,
        noise: () => Math.max(chest?.gasp ?? 0, mic?.noise ?? 0, mic?.level ?? 0),
        pace: () => diver?.speeds ?? 0,
        gasp: () => {
          chest?.relieve();
        },
        shoal: () => (small ??= [...sea.shoals].sort((a, b) => outside(a) - outside(b))[0]),
        frights: () => sea.others,
        crowd: () => Math.min(...sea.giants.map(({ far }) => far)),
        over: () => {
          lesson?.begin();
        },
        busy: () => !!uiRoot.querySelector(MENU),
      });
      persistence.register(first.saveProvider());
    }
    bodies = () =>
      (parts ??= [
        ...[...sea.bodies, ...giants.bodies, ...depths.bodies, ...eldest],
        ...(first ? [first.body] : []),
      ]);
    ridersAir = new RidersAir(mounts, senses.still);
    hitch = new Hitch({
      mounts,
      movement: () => player.movementMode,
      busy: () =>
        !!builder?.active ||
        !!stroked() ||
        !!raised?.held ||
        trapped() ||
        !!hands?.atWork ||
        !!hands?.masking ||
        !!vehicles?.active ||
        !!cabs?.aboard ||
        !!seat?.taken,
      needed: () => {
        const camera = !!snapper?.view;
        return [camera || !!hands?.glancing, camera || input.isDown('scan') || !!hands?.atWork];
      },
      still: senses.still,
      rated: () => kit?.survival.rated ?? Infinity,
      share: () => settings.values.headMotion / 100,
      offer: (id, find, position) =>
        offered('cling', 'Hold on', id, find, {
          position,
          radius: 5,
          aim: 0,
          girth: 1,
        }),
      turn: (yaw, pitch) => {
        player.turn(yaw, pitch);
      },
      fling: (velocity) => {
        player.fling(velocity);
      },
    });
    stroked = () => openLife.palm ?? raised?.palm ?? standingSea?.palm ?? vehicles?.palm ?? null;
    const nights = new NightLife(senses, sea);
    followed = nights.whereabouts;
    const searcher = new SearcherLife(
      {
        ...{ watch, struck: senses.struck },
        breathing: () => (diver?.lungs.phase ?? 1) < 0.34,
        busy: (at) =>
          (!!kit && !!enclosureAt(kit, at)) ||
          (kit?.habitats.homes ?? []).some(
            ({ origin: [x, y, z] }) => Math.hypot(x - at[0], y - at[1], z - at[2]) < 90,
          ) ||
          !!elder?.near ||
          giants.stoops.some(({ far, temper }) => far < 90 || temper.mood !== 'calm'),
        figure: (render) => new StandIn(render, services.cast),
      },
      sea,
    );
    persistence.register(searcher.lessons.saveProvider());
    elder = new ElderLife(
      {
        watch,
        rated: () => kit?.survival.rated ?? Infinity,
        parked: () => Array.from(vessels?.lying() ?? [], ({ position }) => position),
        busy: (at) =>
          !!(window as Window & { __NOTHING_RARE__?: boolean }).__NOTHING_RARE__ ||
          !!standingSea?.quiet ||
          (!!kit && !!enclosureAt(kit, at)) ||
          inHollow([...at]) ||
          inSounding([...at]) ||
          giants.stoops.some(({ far, temper }) => far < 90 || temper.mood !== 'calm'),
      },
      sea,
    );
    eldest = elder.bodies;
    persistence.register(elder.one.saveProvider());
    const mimics = new Mimics(senses, sea.sea);
    persistence.register(mimics.repertoire.saveProvider());
    const riders = new WingLife({ watch, escorted: () => vehicles?.escorted() ?? null }, sea.sea);
    unhand = () => {
      openLife.letGo();
      raised?.letGo();
      vehicles?.letGo();
    };
    const peepers =
      habitats &&
      new WindowLife(
        {
          watch,
          outlook: () => habitats.outlook,
          seat: () => seat?.eyes ?? null,
          torch: () => !!gear.shining,
        },
        ...([sea, openLife, giants, slopes] as const),
      );
    systems.push(
      calm,
      lap,
      scanner,
      veils,
      ...(kit
        ? [new Fragments(interaction, scanner, kit, () => habitats?.windows ?? [], senses.still)]
        : []),
      sea,
      shore,
      townsfolk,
      new FarLife(senses, shore.land),
      depths,
      openLife,
      hitch,
      ...(raised ? [raised] : []),
      ridersAir,
      tenants,
      giants,
      oneSong(sea, giants, depths),
      slopes,
      nights,
      searcher,
      elder,
      mimics,
      riders,
      ...(lost ? [lost] : []),
      new Dealings(senses, sea, openLife, giants, slopes, shore),
      ...(first ? [first] : []),
      ...(habitats && peepers
        ? [
            peepers,
            new FretLife(
              {
                watch,
                outlook: () => habitats.outlook,
                hand: () => {
                  const palm = hands?.onGlass;
                  if (!palm) return null;
                  const { at, normal, points, side } = palm;
                  return {
                    at: at.toArray(),
                    out: [-normal.x, -normal.y, -normal.z],
                    points: points.toArray(),
                    which: side,
                  };
                },
                stay: (seconds) => {
                  hands?.leaveOnGlass(seconds);
                },
                taken: () => !!peepers.caller || !!peepers.passer,
              },
              sea,
            ),
          ]
        : []),
      new NightFind('city_pool_stars', [196.8, 22.9, 81], 9, senses.watch),
      new FocusSites(interaction, scanner, pod),
    );
    systems.push(
      new ScanHighlight(
        interaction,
        scanning,
        (id) => deposits?.form(id) ?? passed.form(id) ?? plants?.form(id) ?? null,
      ),
      new ScanFeedback(
        {
          get progress() {
            return Math.max(
              scanner.progress,
              deposits?.progress ?? 0,
              salvage?.progress ?? 0,
              samples?.progress ?? 0,
              builder?.progress ?? 0,
            );
          },
        },
        () => player.movementMode === 'diving',
      ),
      new DiveFeedback(diveReadout(uiRoot), () => settings.values.reducedMotion),
    );
    if (sky) {
      const around = {
        walls: (at: Vec3) =>
          !!vehicles?.piloted ||
          !!cabs?.sheltered ||
          !!ears?.underRock ||
          !!standingSea?.inside ||
          !!(kit && enclosureAt(kit, at)),
        still: () => settings.values.reducedMotion,
      };
      const breakers = new Breakers(around.still);
      const wellVoice = new WellVoice();
      audio.attach(wellVoice);
      const built = {
        gap: (at: Vec3, most?: number) =>
          Math.min(
            most ?? 40,
            ...[...(homeWalls?.all() ?? []), ...(cabs?.hulls() ?? [])].map(
              (one) => Math.hypot(...one.at.map((v, i) => v - (at[i] ?? 0))) - one.reach,
            ),
          ),
      };
      // It would come to a browser test at a different moment every time.
      const { __NOTHING_RARE__: tested } = window as Window & { __NOTHING_RARE__?: boolean };
      standingSea = new StandingSea(
        {
          free: () =>
            !tested &&
            player.movementMode === 'diving' &&
            !vehicles?.piloted &&
            !cabs?.aboard &&
            !hitch?.on &&
            !trapped() &&
            !waking?.down &&
            !ears?.underRock &&
            !(sky.eclipse > 0.01) &&
            !(elder?.near && elder.one.far < 130) &&
            !looming().some(({ minds, mood }) => minds && mood !== 'calm') &&
            !inHollow(render.camera.position.toArray()) &&
            !inSounding(render.camera.position.toArray()),
          away: () => !!vehicles?.piloted || !!cabs?.aboard || !!waking?.down,
          built: () => built,
          listens: () => eyes?.since ?? 0,
          still: around.still,
          washed: (hard) => {
            washed(hard);
          },
          beaten: (loud) => {
            throughPalm('beat', loud);
          },
          marvels: (what) => {
            aloud?.marvel(1, what);
          },
          touches: (at) => {
            const id = entityId('pet_well_visitor');
            const site = { position: at, radius: 2.2, aim: 0, girth: 0.3, yields: false };
            return { id, stop: interaction.register(id, 'pet', site, () => ({ text: 'Touch' })) };
          },
        },
        wellVoice,
      );
      persistence.register(standingSea.saveProvider());
      stormSea = new StormSea(sky, {
        still: around.still,
        hushed: () => standingSea?.calm ?? 0,
        lee: () => vessels?.lee ?? null,
        struck: (hard, at) => {
          washed(hard);
          breakers.struck(hard, at);
        },
      });
      systems.push(
        localWeather(sky, audio, services, around),
        new OpenAir(sky, audio, services, around),
        stormSea,
        standingSea,
        breakers,
      );
    }
    if (music && kit && ears) {
      const sea = systems.find((system) => system instanceof LivingSea);
      const deep = systems.find((system) => system instanceof DeepLife);
      const large = systems.find((system) => system instanceof GiantLife);
      const slopes = systems.find((system) => system instanceof SlopeLife);
      const song = systems.find((system) => system instanceof Song);
      const lone = systems.find((system) => system instanceof SearcherLife);
      const others = [sea, deep, large, slopes, lone, elder, bell].map(
        (one): Stretch | undefined =>
          one && {
            get looming() {
              return first?.alone ? [] : one.looming;
            },
            get dens() {
              return first?.alone || !('dens' in one) ? [] : one.dens;
            },
          },
      );
      const stretches = [...others, first];
      looming = () => stretches.flatMap((each) => each?.looming ?? []);
      const out = (at: Vec3) => !enclosureAt(kit, at) && !inHollow([...at]) && !inSounding([...at]);
      const moving = () => [
        ...(sea?.giants ?? []).map((one) => caller('giant', () => one.whereabouts)),
        ...(large?.hoopbacks ?? []).map((one) => caller('hoop', () => one.whereabouts)),
        ...(large?.overcasts ?? []).map((one) => caller('over', () => one.whereabouts)),
        ...(large?.stoops ?? []).map((one) => caller('stoop', () => one.home)),
      ];
      const busy = () => looming().some(({ minds, mood }) => minds && mood !== 'calm');
      const farCalls = new FarCalls(audio, strata, { moving, out, busy });
      systems.push(
        new ColdLayer(audio, strata, { looming, out }),
        farCalls,
        new ByEar(audio, {
          callers: () => [...stillCallers(services), ...moving()],
          heed: () => eyes?.heed ?? 0,
          since: () => eyes?.since ?? 0,
          out,
          busy: () => busy() || farCalls.open > 0.1,
          veil: (source, ear) => strata.over(source, ear),
        }),
      );
      const wallsAt = (at: Vec3) =>
        vehicles?.piloted || cabs?.aboard ? 'hull' : enclosureAt(kit, at) ? 'home' : 'none';
      const { dread, systems: quiet } = quietSea(audio, services, ears, {
        stretches,
        walls: wallsAt,
        caller: () => deep?.great?.far ?? Infinity,
        song: () => Math.max(song?.heard ?? 0, farCalls.open, elder?.heard ?? 0),
        stands: () => standingSea?.quiet ?? 0,
        remembered: (at) => closeCalls.fear(at),
      });
      // A breath that is held to listen with shut eyes keeps nothing small from talking.
      const hushed = () => Math.max(dread.quiet, breathless.hush * (1 - (eyes?.heed ?? 0)));
      persistence.register(closeCalls.saveProvider());
      systems.push(closeCalls);
      if (song) systems.push(songbook(audio, song));
      systems.push(lastSong(audio, elder));
      fear = () => (player.movementMode === 'diving' ? dread.uneasy : 0);
      nerves = () => ({ fear: Math.max(dread.fear, night?.fright ?? 0), struck: dread.since });
      systems.push(
        ...quiet,
        allRound(audio, services, {
          walls: (at) => !!vehicles?.piloted || !!cabs?.aboard || !!enclosureAt(kit, at),
          quiet: hushed,
        }),
        ...(vehicles
          ? [
              passingRock(audio, services, {
                hull: () => (vehicles.piloted ? vehicles.outside() : null),
                gentle: () => settings.values.softSounds,
              }),
            ]
          : []),
        ...(sea ? [brushPast(audio, services, sea, hushed)] : []),
        wetWeather(audio, services, {
          walls: wallsAt,
          underRock: () => ears.underRock,
          panes: () => habitats?.weathered ?? [],
          roofs: () => [craftRoof, ...roofsOf(kit.habitats, render.camera.position.toArray())],
        }),
        beatAnswers(
          audio,
          services,
          [deposits, salvage, systems.find((system) => system instanceof Fragments)].flatMap(
            (each) => (each ? [(ear: Vec3, metres: number) => each.answering(ear, metres)] : []),
          ),
          {
            home: (at) => !!enclosureAt(kit, at),
            quiet: hushed,
          },
        ),
      );
      const palmVoice = new HandVoice();
      audio.attach(palmVoice);
      systems.push(
        handHearing(palmVoice, services, {
          palms: () => hands?.feels ?? [],
          under: ({ at, normal }) => {
            const off = (metres: number) => at.clone().addScaledVector(normal, metres).toArray();
            const into = normal.clone().negate().toArray();
            // A hull hangs in the water, and nothing gets into it from the ground.
            if (cabs?.aboard || vehicles?.felt(off(0.2), into, 0.4)) return 'none';
            return enclosureAt(kit, off(0.4)) || enclosureAt(kit, off(-0.4)) ? 'room' : 'rock';
          },
          beat: (eye) => beatFrom(eye),
          shakers: () => [sea, deep, large].flatMap((each) => each?.shakers ?? []),
          hum: (at) => {
            if (habitats?.dark) return 0;
            const all = machinesOf(kit.habitats, (home) => !!habitats?.lit(home));
            return palmHum(at, all);
          },
          stay: (seconds) => {
            hands?.leaveHands(seconds);
          },
          shakes: (what, loud) => {
            throughPalm(what, loud);
          },
          remark: (text) => {
            audio.remark(text);
          },
        }),
      );
      const director = new MusicDirector(music, {
        scored: () => score.playing,
        fromHome: () => homeward(kit, render.camera.position),
        // Until it has roared, the only sign of it is that everything else has stopped.
        threat: () =>
          dread.roused ? Math.max(sea?.menace ?? 0, deep?.menace ?? 0, large?.menace ?? 0) : 0,
        watched: () => dread.watched,
        hunted: () => dread.hunted,
        quiet: () => Math.max(dread.quiet, breathless.hush),
        giant: () =>
          Math.min(
            deep?.great?.far ?? Infinity,
            large?.far ?? Infinity,
            // Something that frightens them half to death is no marvel yet.
            ...(sea?.regular.stranger ? [] : (sea?.giants ?? [])).map(({ far }) => far),
          ),
        stranger: () => sea?.meeting === 'stranger',
        friend: () => sea?.meeting === 'friend',
        aboard: () => !!vehicles?.piloted || !!cabs?.aboard,
        marvel: (strength, name) => {
          aloud?.marvel(strength, name);
        },
      });
      audio.attach(music);
      persistence.register(director.saveProvider());
      marvelled = () => director.knows('seen giant');
      systems.push(director);
    }
    if (pod) audio.followSwimmers(pod.members.map(({ voice }) => voice));
  }
  if (streamed) {
    const still = () => settings.values.reducedMotion;
    const surface = bundle.regions.filter(({ under }) => !under);
    const eyeAt = (): Vec3 => {
      const { x, y, z } = render.camera.position;
      return [x, y, z];
    };
    paths = new WornPaths({
      feet: () => {
        const onFoot = ['walking', 'running', 'crouching'].includes(player.movementMode);
        const elsewhere = !!vehicles?.piloted || !!cabs?.aboard || !!habitats?.here();
        return onFoot && !elsewhere ? player.feet : null;
      },
      wheels: () => {
        const { x, y, z } = render.camera.position;
        const rover = cabs?.of('strider')?.under();
        return rover && Math.hypot(rover.at[0] - x, rover.at[1] - y, rover.at[2] - z) < 60
          ? { ...rover, half: TRACK }
          : null;
      },
      wading: (feet) => stones?.fresh.wading(feet) ?? 0,
    });
    persistence.register(paths.ground.saveProvider());
    systems.push(paths);
    const scenery = new Scenery({
      open: [...noBuilding, ...soundingOpen, ...cupPlaces.map((at) => ({ at, radius: 1.6 }))],
      built: () => [
        ...(habitats?.windows ?? []),
        ...(habitats?.yard ?? []),
        // A hull has to be able to reach its clamps.
        ...(kit?.habitats.berths() ?? []).map(({ at }) => ({ position: at, size: HULL.wide })),
        ...(vessels?.lying() ?? []),
        ...(elder?.covers ?? []),
        ...(sinking?.swept() ?? []),
      ],
      still,
      under: () => {
        const { x, y, z } = render.camera.position;
        return cabs?.under([x, y, z]) ?? null;
      },
      stone: (material) => finish?.(material, 'rock'),
      regionAt: (x, z) => regionOf(surface, x, 0, z)?.id,
      favour: favourAt,
      hollows: [
        {
          id: 'the_hollow',
          field: { minX: -400, maxX: 80, minZ: -176, maxZ: 320 },
          sea: SEA,
          top: TOP,
          heart,
          sun: 0.7,
          within: inHollow,
          inside: () => realm?.inside ?? false,
        },
        ...soundingGrowth(eyeAt),
        // Last, because the largest of them has the way down to all of those in its floor.
        ...deepGrowth(eyeAt),
      ],
    });
    plants = watched && new PlantScan(scenery, { watch: watched });
    if (kit && habitats)
      systems.push(
        new Reefs(kit.habitats, habitats.shop, scenery, tenants, (home) => !!sinking?.loose(home)),
      );
    if (elder) systems.push(new GiantsReef(elder, scenery, tenants ?? null));
    systems.push(
      scenery,
      ...(plants ? [plants] : []),
      new Stir({
        ...(watched && { watch: watched }),
        tops: (names, at, metres) => scenery.tops(names, at, metres),
        indoors: () => !!habitats?.here() || !!cabs?.sheltered,
        under: () => (realm?.inside ? SEA : null),
        still,
      }),
    );
  }
  await giveTurn();
  const loop = new GameLoop({ systems, clock, perf });
  await startScene(
    services,
    systems,
    loop,
    player,
    launch && {
      cover: launch.cover,
      async begin() {
        if (persistence instanceof Persistence) persistence.pin(slot, launch.seen);
        if (launch.fresh && kit) {
          kit.survival.choose(launch.mode);
          kit.survival.oneLife = launch.oneLife;
        }
        try {
          await saves.begin();
        } catch (error) {
          launch.cover.fail(
            launch.fresh
              ? 'The new game could not start, and nothing was replaced. Is this slot open in another tab?'
              : 'This save could not be opened. Nothing in it has changed.',
          );
          throw error;
        }
        if (launch.fresh && first) {
          player.setDown(cabinFeet, cabinLie().room);
          first.arm();
          lids?.sleep();
        }
        await streamed?.settled();
      },
      listen() {
        services.audio.setMasterVolume(0);
        // A denied gesture can be retried. Gameplay always works without sound.
        services.audio.resume().catch(() => undefined);
      },
      enter() {
        services.audio.setMasterVolume(settings.values.volume / 100);
        canvas.focus({ preventScroll: true });
        clock.setPaused(false);
        bus.emit('engine:paused', { paused: false });
        services.input.requestPointerLock();
        if (launch.fresh) first?.begin();
      },
    },
  );
}

/** How the game that was chosen on the title is begun, behind its cover, and how it is entered. */
interface Beginning {
  readonly cover: Launch['cover'];
  begin(): Promise<void>;
  /** Gets the sound ready, which nobody hears before they come in. */
  listen(): void;
  enter(): void;
}

async function startScene(
  services: GameServices,
  systems: readonly GameSystem[],
  loop: GameLoop,
  player?: FirstPersonController,
  beginning?: Beginning | null,
): Promise<void> {
  const { bus, clock, persistence } = services;
  // Nothing goes on in there before somebody can see it.
  if (beginning) clock.setPaused(true);
  const dispose = () => {
    loop.stop();
    status.ready = false;
    delete window.__BTK__;
    for (const system of [...systems].reverse()) system.dispose?.();
  };
  const onHide = (event: PageTransitionEvent) => {
    if (!event.persisted) dispose();
  };
  try {
    loading(4, 'Reading your saves…');
    for (const [i, system] of systems.entries()) {
      await giveTurn();
      await system.init?.(services);
      if (system === player) persistence.register(player.saveProvider());
      beginning?.cover.progress(STEPS[4] + ((STEPS[5] - STEPS[4]) * i) / systems.length);
    }
    // Before anything is made ready to be drawn, so that it is the place they wake up in.
    await beginning?.begin();
  } catch (error) {
    dispose();
    throw error;
  }
  window.addEventListener('pagehide', onHide);
  import.meta.hot?.dispose(() => {
    window.removeEventListener('pagehide', onHide);
    dispose();
  });

  if (import.meta.env.DEV || params.has('debug')) {
    const livingSea = systems.find((system) => system instanceof LivingSea);
    const livingLand = systems.find((system) => system instanceof LivingLand);
    const cityLife = systems.find((system) => system instanceof CityLife);
    const farLife = systems.find((system) => system instanceof FarLife);
    const deepLife = systems.find((system) => system instanceof DeepLife);
    const openLife = systems.find((system) => system instanceof OpenLife);
    const raiseLife = systems.find((system) => system instanceof RaiseLife);
    const giantLife = systems.find((system) => system instanceof GiantLife);
    const dealings = systems.find((system) => system instanceof Dealings);
    const windowLife = systems.find((system) => system instanceof WindowLife);
    const fretLife = systems.find((system) => system instanceof FretLife);
    const slopeLife = systems.find((system) => system instanceof SlopeLife);
    const nightLife = systems.find((system) => system instanceof NightLife);
    const elder = systems.find((system) => system instanceof ElderLife);
    const giantsReef = systems.find((system) => system instanceof GiantsReef);
    const searcherLife = systems.find((system) => system instanceof SearcherLife);
    const mimics = systems.find((system) => system instanceof Mimics);
    const riders = systems.find((system) => system instanceof WingLife);
    const lostLife = systems.find((system) => system instanceof LostLife);
    const hitch = systems.find((system) => system instanceof Hitch);
    const bellLines = systems.find((system) => system instanceof BellLines);
    const bellows = systems.find((system) => system instanceof Bellows);
    const snapper = systems.find((system) => system instanceof Snapper);
    const photoWall = systems.find((system) => system instanceof PhotoWall);
    const leftBreath = systems.find((system) => system instanceof LeftBreath);
    const scenery = systems.find((system) => system instanceof Scenery);
    const reefs = systems.find((system) => system instanceof Reefs);
    const swum = systems.find((system) => system instanceof SwumLight);
    const striders = systems.find((system) => system instanceof Striders);
    const atlases = systems.find((system) => system instanceof Atlases);
    const horizons = systems.find((system) => system instanceof Horizons);
    const vehicles = systems.find((system) => system instanceof Vehicles);
    const chase = systems.find((system) => system instanceof ChaseView);
    const waking = systems.find((system) => system instanceof Waking);
    const first = systems.find((system) => system instanceof FirstBreath);
    const memories = systems.find((system) => system instanceof Memories);
    const night = systems.find((system) => system instanceof Night);
    const bell = systems.find((system) => system instanceof DivingBell);
    const adrift = systems.find((system) => system instanceof SinkingSystem);
    const parted = systems.find((system) => system instanceof StandingSea);
    const wornPaths = systems.find((system) => system instanceof WornPaths);
    const suits = systems.find((system) => system instanceof FirstPersonKit)?.wears;
    const handPrints = systems.find((system) => system instanceof HandPrints);
    window.__BTK__ = Object.assign(services, {
      ...(livingSea && { livingSea }),
      ...(livingLand && { livingLand }),
      ...(cityLife && { cityLife }),
      ...(farLife && { farLife }),
      ...(deepLife && { deepLife }),
      ...(openLife && { openLife }),
      ...(giantLife && { giantLife }),
      ...(raiseLife && { raiseLife }),
      ...(hitch && { hitch }),
      ...(suits && { suits }),
      ...(handPrints && { handPrints }),
      ...(dealings && { dealings }),
      ...(windowLife && { windowLife }),
      ...(fretLife && { fretLife }),
      ...(slopeLife && { slopeLife }),
      ...(nightLife && { nightLife }),
      ...(searcherLife && { searcherLife }),
      ...(elder && { elder }),
      ...(giantsReef && { giantsReef }),
      ...(mimics && { mimics }),
      ...(riders && { riders }),
      ...(lostLife && { lostLife }),
      ...(bell && { bell }),
      ...(adrift && { sinking: adrift }),
      ...(bellLines && { bellLines }),
      ...(bellows && { bellows }),
      ...(snapper && { snapper }),
      ...(photoWall && { photoWall }),
      ...(leftBreath && { leftBreath }),
      ...(scenery && { scenery }),
      ...(reefs && { reefs }),
      ...(swum && { swum }),
      ...(striders && { striders }),
      ...(atlases && { atlases }),
      ...(horizons && { horizons }),
      ...(vehicles && { vehicles }),
      ...(chase && { chase }),
      ...(waking && { waking }),
      ...(first && { first }),
      ...(memories && { memories }),
      ...(night && { night }),
      ...(parted && { standingSea: parted }),
      ...(wornPaths && { wornPaths }),
    });
    console.info('[debug] services exposed as window.__BTK__');
  }

  loading(5, 'Nearly there…');
  await services.render.warm?.();
  loop.start();
  if (beginning) {
    // Much of what there is comes to be drawn only while time goes by. A moment of it gets that
    // ready, which can take seconds, and nobody has to watch it happen.
    bus.emit('engine:paused', { paused: true });
    clock.setPaused(false);
    await frames(SEEN);
    clock.setPaused(true);
    await services.render.warmRest?.();
    status.ready = true;
    bus.emit('engine:ready', { startedAt: performance.now() });
    await enter(beginning, loop);
    return;
  }
  // The loop queues its first draw before this one-shot call.
  requestAnimationFrame(() => {
    const [cover, root] = ['loading', 'ui-root'].map((id) => document.getElementById(id));
    if (!cover) return;
    cover.toggleAttribute('data-leaving', true);
    window.setTimeout(
      () => {
        cover.remove();
      },
      root && mayMove(root) ? LOADED_MS : 0,
    );
  });
  status.ready = true;
  performance.mark('loaded: the rest');
  bus.emit('engine:ready', { startedAt: performance.now() });
}

/** Resolves after so many pictures. */
async function frames(count: number): Promise<void> {
  for (let i = 0; i < count; i++) await new Promise(requestAnimationFrame);
}

/** Waits behind the cover until somebody comes in, and draws nothing for longer than it has to. */
async function enter(beginning: Beginning, loop: GameLoop): Promise<void> {
  const { cover } = beginning;
  beginning.listen();
  const rest = window.setTimeout(() => {
    loop.stop();
  }, RESTS);
  await cover.ready();
  window.clearTimeout(rest);
  loop.start();
  beginning.enter();
  await frames(2);
  cover.leave();
}

/** Loads the game: the one that was chosen on the title, or else the one that the address asks for. */
export function start(launch: Launch | null = null): void {
  launched = launch;
  boot(launch).then(
    () => {
      launched = null;
    },
    (error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);
      status.error = message;
      console.error('[boot] failed', error);
      showBootError(
        `Beyond the Known could not start: ${message}. A desktop browser with WebGL 2 enabled is required.`,
      );
    },
  );
}
