import {
  DoubleSide,
  Group,
  Matrix4,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  type Color,
  type PerspectiveCamera,
  type Texture,
  type Vector3,
  type Scene,
  type WebGLRenderer,
} from 'three';
import type { QualityPreset, WaterSurface } from '../contracts';
import { SEAWARD, type Waves, type Well } from '../core';
import { DROPS_ROUND, DROPS_SEEN, dropsBelow } from './drops-below';
import { createSeaLight } from './sea-light';
import { seaOptics } from './sea-optics';
import { createSeaView } from './sea-view';
import { seaGrid, seaWaves, SNAP } from './sea-waves';
import { createWellWall, type WellLook } from './well-wall';

type Draw = ReturnType<typeof createSeaView>['draw'];
/** The size of the picture, then how to draw a reflection and how to copy what is there so far. */
type WaterPicture =
  Parameters<Draw> extends [
    unknown,
    unknown,
    unknown,
    unknown,
    unknown,
    unknown,
    unknown,
    ...infer Rest,
  ]
    ? Rest
    : never;

/** The level of the open sea. Waves only stand on that, and not on a lake. */
const OPEN_SEA = 0;
/** Over this share of a full storm, as in any rain, the surface is too broken to show the land in it. */
export const BROKEN = 0.06;

/** How steeply up a line of sight under still water has to go to get out of it, in radians. */
const WAY_OUT = Math.acos(1 / 1.333);

/** Of all the ripples, 1 in 1000 is steeper than this share of what they could add up to. */
export const GLINTS = 0.6;

/** The steepest that one sheet of ripples gets anywhere. */
function steepest({ image }: Texture): number {
  const { data } = image as { data?: Uint8Array | Uint8ClampedArray };
  let most = data ? 0 : Math.SQRT1_2;
  for (let i = 0; data && i < data.length; i += 4)
    most = Math.max(most, Math.hypot((data[i] ?? 0) / 255 - 0.5, (data[i + 1] ?? 0) / 255 - 0.5));
  return most;
}

/** Authored rectangles share one plane and one material. Opaque terrain masks the banks. */
export function createWater(
  scene: Scene,
  sky: {
    airFogScale: { value: number };
    horizon: Color;
    zenith: Color;
    sunlight: Color;
    sunDirection: Vector3;
    disc: { value: number };
    /** What stands round the sun once something has gone in front of it. */
    crown?: { value: number };
  },
  light = createSeaLight(),
) {
  let reducedMotion = false;
  const root = new Group();
  root.name = 'water-surfaces';
  const geometry = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const { seaDetail: detail, seaTime: time } = light.uniforms;
  const rippleMap = { value: null as Texture | null };
  const ripples = { value: false };
  /** The steepest place in the map of ripples. */
  let ripple = 0;
  /** How much rougher than a calm morning, and how hard it rains on it. */
  const chop = { value: 0 };
  const pelt = { value: 0 };
  /** Seconds of rain so far, for the drops seen from below. */
  const dropClock = { value: 0 };
  /** Turns a point into a dry room round the middle of it, whose walls are at 1. */
  const dryFrame = { value: new Matrix4() };
  const dry = { value: 0 };
  const view = createSeaView();
  let waves: Waves | undefined;
  /** Takes the place of the flat surfaces for as long as there are waves. */
  let rough: Mesh | undefined;
  light.weave();
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    forceSinglePass: true,
    toneMapped: false,
    uniforms: {
      detail,
      rippleMap,
      ripples,
      chop,
      pelt,
      dropClock,
      dryFrame,
      dry,
      time,
      ...light.uniforms,
      ...view.uniforms,
      sunlight: { value: sky.sunlight },
      sunDirection: { value: sky.sunDirection },
      horizon: { value: sky.horizon },
      zenith: { value: sky.zenith },
      disc: sky.disc,
      crown: sky.crown ?? { value: 0 },
      airFogScale: sky.airFogScale,
    },
    vertexShader: `
      varying vec3 point;
      varying float ahead;
      varying vec4 wave; // How it slopes, how much it breaks, and how high it stands.
      ${seaWaves}
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        wave = vec4(0.0);
        if (seaRough > 0.0) {
          vec4 here = seaWave(world.xz, distance(world.xz, cameraPosition.xz));
          world.y += here.x;
          wave = here.yzwx;
        }
        point = world.xyz;
        vec4 seen = viewMatrix * world;
        ahead = -seen.z;
        gl_Position = projectionMatrix * seen;
      }`,
    fragmentShader: `
      varying vec3 point;
      varying float ahead;
      varying vec4 wave;
      uniform vec3 horizon, zenith;
      uniform bool detail, ripples;
      uniform vec4 seaWell;
      uniform sampler2D rippleMap, seaBehind, seaBehindDepth, seaMirror;
      uniform mat4 seaMirrorFrame, seaFrame;
      uniform float time, airFogScale, seaEyeDepth, chop, pelt, dropClock, seaPasses, disc, crown, dry, seaRough;
      uniform mat4 dryFrame;
      uniform vec2 seaLens, seaPixels;
      ${seaOptics}
      ${dropsBelow}
      uniform vec3 sunlight, sunDirection;
      vec2 sheet(vec2 at) { return texture2D(rippleMap, at).rg - 0.5; }
      // Ripples of four sizes sliding across each other, longest first.
      vec2 slopeAt(vec2 p, float path) {
        vec2 slope = vec2(0.0);
        if (detail && ripples) {
          slope = 0.72 * sheet(p * 0.0137 + time * vec2(0.0037, 0.0049))
            + 0.92 * sheet(p.yx * 0.041 + time * vec2(-0.0086, 0.0071)).yx
            + 0.74 * sheet(p * 0.127 + time * vec2(0.020, -0.017))
            + 0.55 * (1.0 - smoothstep(16.0, 60.0, path)) * sheet(p.yx * 0.39 + time * vec2(-0.047, -0.058)).yx;
          slope *= 0.21 * (1.0 + 1.9 * chop);
          if (pelt > 0.0 && gl_FrontFacing) slope += pelt * 0.24 * (1.0 - smoothstep(5.0, 26.0, path))
            * sheet(p * 1.3 + floor(time * 9.0) * vec2(0.37, 0.71));
        } else if (ripples) {
          // One stationary world-space sample. Stretch the crests along
          // the bank and let the mip chain filter grazing views.
          vec2 current = mat2(0.91, 0.41, -0.41, 0.91) * p;
          slope = sheet(current * vec2(0.038, 0.14)) * vec2(0.21, 0.46) * (1.0 + chop)
            * (1.0 - smoothstep(28.0, 95.0, path));
        }
        // Far off, the ripples are smaller than a pixel and mostly hide behind each other.
        return slope * mix(1.0, 0.34, smoothstep(30.0, 320.0, path));
      }
      vec3 shown(vec3 linear) { return linearToOutputTexel(vec4(max(linear, 0.0), 1.0)).rgb; }
      vec3 skyAt(vec3 ray) {
        float t = 1.0 - smoothstep(0.087156, 0.939693, ray.y);
        return mix(horizon, zenith, 1.0 - t * t * t);
      }
      // How far along the eye ray the world behind the surface is, or -1 for open sky.
      float farAt(vec2 at, float path) {
        float raw = textureLod(seaBehindDepth, at, 0.0).r;
        if (raw >= 0.999999) return -1.0;
        float z = seaLens.x * seaLens.y / (seaLens.y - (seaLens.y - seaLens.x) * raw);
        return z / ahead * path;
      }
      vec2 onScreen(vec3 at) {
        vec4 clip = seaFrame * vec4(at, 1.0);
        return clip.xy / clip.w * 0.5 + 0.5;
      }
      void main() {
        // None of it comes in through the floor of a cabin that is standing in it.
        // Clear rather than discarded, which would slow down all the water there is.
        if (dry > 0.0 && all(lessThan(abs((dryFrame * vec4(point, 1.0)).xyz), vec3(1.0)))) {
          gl_FragColor = vec4(0.0);
          return;
        }
        // Where the sea stands open it has a wall, which shows all that there is to see from inside.
        float outOfWell = 1.0;
        if (seaWell.z > 0.0) {
          vec2 q = point.xz - seaWell.xy;
          outOfWell = dot(q, q) / seaWell.z - seaWell.w;
          vec2 e = cameraPosition.xz - seaWell.xy;
          if (outOfWell < 0.0 || (cameraPosition.y < 0.0 && dot(e, e) / seaWell.z - seaWell.w < cameraPosition.y)) {
            gl_FragColor = vec4(0.0);
            return;
          }
        }
        vec3 offset = cameraPosition - point;
        float path = length(offset);
        vec3 view = offset / max(path, 0.001);
        vec2 slope = slopeAt(point.xz, path) - wave.xy;
        vec3 normal = normalize(vec3(slope.x, 1.0, slope.y));
        vec2 here = gl_FragCoord.xy * seaPixels;
        if (gl_FrontFacing) {
          float facing = max(0.03, dot(view, normal));
          float edge = pow(1.0 - facing, 5.0);
          float mirrored = 0.02 + 0.98 * edge / (1.0 + 2.2 * chop);
          // The long view converges to the same air horizon as terrain and sky.
          // Even the clearest weather reaches full haze at 510 m, inside
          // the 600 m low far plane. Keep the nearby bed visible.
          float haze = smoothstep(65.0, 255.0, path * airFogScale);
          vec3 bounce = reflect(-view, normal);
          bounce.y = max(0.02, bounce.y);
          vec3 above = shown(skyAt(normalize(bounce)));
          if (seaPasses > 1.5) {
            // Where the surface were flat, this is the same line of sight as from the far side.
            vec4 clip = seaMirrorFrame * vec4(point + bounce * 26.0, 1.0);
            vec2 at = clip.xy / clip.w * 0.5 + 0.5;
            float held = smoothstep(0.0, 0.03, min(min(at.x, 1.0 - at.x), min(at.y, 1.0 - at.y)));
            above = mix(above, texture2D(seaMirror, at).rgb, held * (1.0 - smoothstep(0.01, ${BROKEN.toFixed(2)}, seaRough)));
          }
          float hour = seaSun;
          vec3 body = seaOpenHue(6.0 + 5.0 * smoothstep(1.0, 40.0, path)) * 0.9 * hour;
          vec3 through = body;
          float shore = 0.0, thin = 1.0;
          if (seaPasses > 0.5) {
            float far = farAt(here, path);
            float column = far < 0.0 ? 40.0 : far - path;
            vec3 bent = normalize(vec3(-view.x, -view.y, -view.z) - 0.42 * vec3(slope.x, 0.0, slope.y));
            vec2 at = onScreen(point + bent * min(column, 7.0));
            // Nothing is known past the edge of the picture, so the bend dies away towards it.
            vec2 inside = smoothstep(0.0, 0.07, min(here, 1.0 - here));
            at = clamp(mix(here, at, inside.x * inside.y), 0.001, 0.999);
            float bentFar = farAt(at, path);
            // Something in front of the water is not behind it.
            if (bentFar > 0.0 && bentFar < path + 0.02) { at = here; bentFar = far; }
            // A bed that lies far down the line of sight is lost in the water before it is reached,
            // and not in the haze of the air above it.
            if (bentFar > 0.0)
              through = mix(texture2D(seaBehind, at).rgb, body, smoothstep(14.0, 62.0, bentFar - path));
            if (far > 0.0) {
              float deep = view.y * (far - path);
              thin = smoothstep(0.0, 0.05, deep);
              if (detail && ripples && deep < 1.0) {
                // The water runs up the beach in thin lines, and leaves a broken edge.
                float mottle = texture2D(rippleMap, point.xz * 0.21 + time * vec2(0.004, -0.006)).b;
                // Threads of froth, closer together where more of it has gathered.
                vec4 froth = texture2D(rippleMap, point.xz * 0.47 + 0.22 * mottle - time * vec2(0.006, 0.004));
                float lace = froth.a * smoothstep(0.24, 0.72, mottle) + 0.3 * smoothstep(0.2, 0.9, froth.b);
                // It ends in a wavering line of its own, short of where the flat surface cuts into
                // the ground. That cut has corners, and is never quite in the same place.
                thin = smoothstep(0.0, 0.05, deep - 0.012 - 0.05 * mottle);
                float swash = 0.07 + 0.05 * sin(time * 0.55 + mottle * 9.0);
                float line = fract(deep * 1.7 + time * 0.085 + mottle * 0.9);
                line = smoothstep(0.0, 0.06, line) * (1.0 - smoothstep(0.06, 0.30, line));
                shore = 0.7 * (1.0 - smoothstep(swash * 0.4, swash + 0.06, deep)) * lace;
                shore += 0.5 * line * (1.0 - smoothstep(0.12, 0.8, deep)) * lace;
                shore *= (1.0 - smoothstep(26.0, 80.0, path)) * (1.0 + 0.5 * chop);
              }
            }
          }
          // Light comes through the thin water at the top of a wave, and most of it through its front.
          float thinned = smoothstep(0.35, 2.2, wave.w) * (0.35 + 0.65 * smoothstep(0.0, 0.5, dot(-wave.xy, view.xz)));
          through += seaOpenHue(0.6) * hour * 0.55 * thinned;
          vec3 surface = mix(through, above, mirrored);
          float sun = clamp(dot(reflect(-view, normal), sunDirection), 0.0, 1.0);
          float glint = 0.20 * pow(sun, 96.0);
          if (detail) glint += 1.5 * pow(sun, 900.0) + 2.4 * pow(sun, 4200.0);
          else if (ripples) glint += 0.93 * pow(sun, 620.0);
          glint *= disc;
          surface += shown(sunlight * glint * (1.0 - haze)) * min(1.0, glint * 12.0);
          float foam = min(1.0, shore);
          vec3 white = horizon * 1.12 + 0.02;
          if (chop > 0.05 && ripples) {
            vec2 blown = mat2(0.80, 0.60, -0.60, 0.80) * point.xz;
            float torn = texture2D(rippleMap, blown * vec2(0.19, 0.43) + time * 0.011).b;
            float rolls = smoothstep(0.08, 0.4, seaRough);
            if (rolls < 1.0) {
              // Torn crests, strung out along the wind.
              float crest = texture2D(rippleMap, blown * vec2(0.021, 0.075) + vec2(0.0, time * 0.02)).b;
              foam = max(foam, (1.0 - rolls) * chop * smoothstep(0.60, 0.74, crest) * smoothstep(0.42, 0.66, torn)
                * smoothstep(3.0, 9.0, path) * (1.0 - 0.7 * haze));
            }
            if (rolls > 0.0) {
              // Among waves it is drawn out in lanes with the wind, and the hollows between are bare.
              float lumps = texture2D(rippleMap, point.xz * 0.11 - time * vec2(0.011, 0.014)).b;
              vec4 froth = texture2D(rippleMap, point.xz * 0.29 + 0.18 * lumps - time * vec2(0.010, 0.013));
              float lace = 0.75 * froth.a + 0.5 * smoothstep(0.35, 0.9, froth.b);
              float backs = smoothstep(-0.9, 1.2, wave.w);
              float lane = texture2D(rippleMap, blown * vec2(0.085, 0.013) + vec2(0.0, time * 0.004)).b;
              lane = smoothstep(0.50, 0.78, lane + 0.16 * (backs - 0.5) + 0.12 * (torn - 0.5));
              float spread = rolls * chop * lane * (0.25 + 0.75 * backs) * lace;
              // White water where a crest tips over: all of it in front, and threads of it behind.
              float tips = wave.z * (0.5 + 0.7 * lumps + 0.35 * torn);
              float front = smoothstep(-0.30, 0.12, dot(-wave.xy, vec2(${SEAWARD.map((v) => v.toFixed(3)).join()})));
              spread = max(spread, smoothstep(0.35, 0.85, tips * (0.6 + 0.4 * front)) * (0.72 + 0.4 * froth.b));
              spread = max(spread, smoothstep(0.03, 0.45, tips) * lace);
              foam = max(foam, min(1.0, spread) * (1.0 - 0.6 * haze));
              // Less of the sky gets down into the hollows, and foam in a storm is no colour at all.
              surface *= mix(1.0, 0.66 + 0.42 * smoothstep(-1.7, 1.3, wave.w), rolls);
              vec3 bare = vec3(dot(white, vec3(0.2126, 0.7152, 0.0722))) * (1.45 + 0.5 * froth.b);
              white = mix(white, bare, 0.7 * rolls);
            }
          }
          surface = mix(surface, shown(white), mix(0.78, 0.84, smoothstep(0.08, 0.4, seaRough)) * foam);
          surface = mix(surface, shown(horizon), haze);
          // Stop transmitting the bottom before distant terrain ends.
          float cover = max(smoothstep(12.0, 55.0, path), max(mirrored, max(foam, min(1.0, glint))));
          gl_FragColor = vec4(surface, seaPasses > 0.5 ? thin : mix(0.2, 1.0, max(cover, haze)));
        } else {
          // From below. Everything above the water is squeezed into one round window overhead,
          // and past its edge the surface is a mirror for the sea itself.
          vec3 ray = -view;
          vec3 drops = vec3(0.0);
          if (pelt > 0.02) {
            drops = rainSeen(point.xz, path, abs(view.y), dropClock, pelt, detail);
            slope += drops.xy;
            normal = normalize(vec3(slope.x, 1.0, slope.y));
          }
          vec3 out_ = refract(ray, -normal, 1.333);
          float open = 0.0;
          vec3 above = vec3(0.0);
          if (dot(out_, out_) > 0.0) {
            float cosine = clamp(dot(out_, normal), 0.0, 1.0);
            open = 1.0 - (0.02 + 0.98 * pow(1.0 - cosine, 5.0));
            out_.y = max(0.0, out_.y);
            vec3 light = skyAt(out_) * 1.16;
            float sun = clamp(dot(out_, sunDirection), 0.0, 1.0);
            light += sunlight * disc * (0.5 * pow(sun, 14.0) + 1.4 * pow(sun, 220.0) + 4.0 * pow(sun, 1800.0));
            if (crown > 0.0) {
              // A ring of pearl with a hole in it, pulled about by every wave.
              float off = length(out_ - sunDirection);
              light += vec3(0.86, 0.92, 1.0) * crown * smoothstep(0.018, 0.034, off)
                * (1.5 * exp(-off * 34.0) + 0.16 * exp(-off * 8.0));
            }
            above = shown(light);
          }
          vec3 mirror = reflect(ray, -normal);
          mirror.y = min(-0.02, mirror.y);
          float glancing = 1.0 - smoothstep(0.0, 0.5, -mirror.y);
          vec3 under = seaVeil(mirror, 24.0, max(0.0, seaEyeDepth - 3.0)) * (0.92 + 0.25 * glancing);
          vec3 lit = mix(under, above, open);
          lit *= clamp(1.0 + 0.7 * drops.z, 0.4, 1.9);
          vec3 seen = seaSee(lit, ray, path, seaEyeDepth);
          float alpha = 1.0;
          if (seaPasses > 0.5) {
            // Past the edge of the window there is nothing of it, so nothing to look up.
            if (open > 0.0) {
              vec2 at = clamp(onScreen(point + normalize(ray - 0.5 * vec3(slope.x, 0.0, slope.y)) * 5.0), 0.001, 0.999);
              float far = farAt(at, path);
              // Land and anything floating, seen through the window.
              if (far > path) seen = mix(seen, textureLod(seaBehind, at, 0.0).rgb, open);
            }
          } else alpha = 1.0 - 0.42 * open;
          gl_FragColor = vec4(seen, alpha);
        }
      }`,
  });
  const wall = createWellWall({
    ...material.uniforms,
  });
  const open = (renderer: WebGLRenderer) => {
    view.reach();
    view.watch(renderer);
  };
  wall.mesh.onBeforeRender = open;
  wall.mesh.onAfterRender = view.unwatch;
  let well: Well | undefined;
  /** Whether an eye is where the sea has drawn back from. */
  const inWell = ({ x, y, z }: Vector3) => !!well?.open && well.holds([x, y, z]);
  return {
    light,
    root,
    inWell,
    /** Whether the sea stands open anywhere. */
    get standing() {
      return !!well?.open;
    },
    /** Part the sea here from now on, whenever there is a well in it. */
    part(next: Well, look: WellLook) {
      well = next;
      wall.look = look;
    },
    get level() {
      return view.level;
    },
    /** Get ready what the surface shows of the world, just before the world itself. */
    look(
      renderer: WebGLRenderer,
      camera: PerspectiveCamera,
      submerged: boolean,
      ...picture: WaterPicture
    ) {
      view.draw(
        renderer,
        scene,
        camera,
        root,
        submerged,
        (waves?.height ?? 0) > BROKEN || !!well?.open,
        submerged ? this.window(light.uniforms.seaEyeDepth.value, GLINTS) : 0,
        ...picture,
      );
    },
    setRippleMap(map: Texture) {
      rippleMap.value = map;
      ripple = steepest(map);
      ripples.value = true;
    },
    /** Keep the surface out of a cabin. Null when nobody is in one. */
    setDryRoom(frame: Matrix4 | null) {
      dry.value = frame ? 1 : 0;
      if (frame) dryFrame.value.copy(frame);
    },
    /** Levels from 0 to 1. A light breeze is what the calm surface already shows. */
    setWeather(wind: number, rain: number) {
      chop.value = Math.max(0, (wind - 0.25) / 0.75);
      pelt.value = rain;
    },
    advance(dt: number) {
      if (!reducedMotion && detail.value && root.children.length) time.value += dt;
      // As slow as the rain in the air for whoever asked for less motion.
      const passed = reducedMotion ? dt * 0.35 : dt;
      if (pelt.value > 0) dropClock.value = (dropClock.value + passed) % DROPS_ROUND;
    },
    setReducedMotion(value: boolean) {
      reducedMotion = value;
    },
    /** From now on these stand on the open sea. */
    raise(next: Waves) {
      waves = next;
    },
    /** Take over where the waves are, before anything is drawn. The surface keeps to the camera. */
    ride({ x, z }: Vector3) {
      light.part(well ?? null);
      view.enclosed = !!well?.open;
      wall.stand(well);
      if (!waves) return;
      light.follow(waves);
      const on =
        waves.height > 0 &&
        root.children.some(
          (part) => !(part === wall.mesh || part === wall.drops) && part.position.y === OPEN_SEA,
        );
      material.depthWrite = on;
      if (on && !rough) {
        rough = new Mesh(seaGrid(), material);
        rough.frustumCulled = false;
        rough.onBeforeRender = open;
        rough.onAfterRender = view.unwatch;
        root.add(rough);
      }
      if (!rough) return;
      rough.position.set(Math.round(x / SNAP) * SNAP, OPEN_SEA, Math.round(z / SNAP) * SNAP);
      for (const part of root.children)
        if (part !== wall.mesh && part !== wall.drops)
          part.visible = part === rough ? on : !on || part.position.y !== OPEN_SEA;
    },
    /**
     * How steeply up an eye this deep has to look, as a tangent, before anything over the surface
     * shows through it. Less steep than that the shader below makes a mirror of it, whatever the
     * ripples in `slopeAt` do. 0 if anything might show. With a `share` of how steep they get at
     * the very most, it may still show in a glint here and there.
     */
    window(depth: number, share = 1): number {
      if (depth < 1 || dry.value > 0 || (waves?.height ?? 0) > 0 || well?.open) return 0;
      const slope = share * 0.21 * (1 + 1.9 * chop.value) * (0.72 + 0.92 + 0.74 + 0.55) * ripple;
      let least = WAY_OUT - Math.atan(slope);
      // The rings of raindrops are steeper, but only show from close by.
      if (pelt.value > 0) least = Math.min(least, Math.asin(Math.min(1, depth / DROPS_SEEN)));
      return 0.9 * Math.tan(Math.max(0, least));
    },
    /** Metres by which waves have lifted the surface here. */
    lifted({ x, z }: Vector3): number {
      return (waves?.at(x, z).rise ?? 0) + (well?.level(x, z) ?? 0);
    },
    replace(surfaces: readonly WaterSurface[]) {
      light.replace(surfaces);
      view.replace(surfaces);
      root.clear();
      rough?.geometry.dispose();
      rough = undefined;
      for (const { min, max, surfaceY } of surfaces) {
        const plane = new Mesh(geometry, material);
        plane.scale.set(max[0] - min[0], 1, max[1] - min[1]);
        plane.position.set((max[0] + min[0]) / 2, surfaceY, (max[1] + min[1]) / 2);
        plane.onBeforeRender = open;
        plane.onAfterRender = view.unwatch;
        root.add(plane);
      }
      root.add(wall.mesh, wall.drops);
      if (surfaces.length) scene.add(root);
      else root.removeFromParent();
    },
    setQuality(preset: QualityPreset) {
      detail.value = preset !== 'low';
    },
    dispose() {
      root.removeFromParent();
      root.clear();
      geometry.dispose();
      rough?.geometry.dispose();
      wall.dispose();
      material.dispose();
      view.dispose();
    },
  };
}
