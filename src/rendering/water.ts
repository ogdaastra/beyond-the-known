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
import { DROPS_ROUND, dropsBelow } from './drops-below';
import { createSeaLight } from './sea-light';
import { seaOptics } from './sea-optics';
import { createSeaView } from './sea-view';

type Draw = ReturnType<typeof createSeaView>['draw'];
/** The size of the picture, then how to draw a reflection and how to copy what is there so far. */
type WaterPicture =
  Parameters<Draw> extends [unknown, unknown, unknown, unknown, unknown, ...infer Rest]
    ? Rest
    : never;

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
  /** How much rougher than a calm morning, and how hard it rains on it. */
  const chop = { value: 0 };
  const pelt = { value: 0 };
  /** Seconds of rain so far, for the drops seen from below. */
  const dropClock = { value: 0 };
  /** Turns a point into a dry room round the middle of it, whose walls are at 1. */
  const dryFrame = { value: new Matrix4() };
  const dry = { value: 0 };
  const view = createSeaView();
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
      airFogScale: sky.airFogScale,
    },
    vertexShader: `
      varying vec3 point;
      varying float ahead;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        point = world.xyz;
        vec4 seen = viewMatrix * world;
        ahead = -seen.z;
        gl_Position = projectionMatrix * seen;
      }`,
    fragmentShader: `
      varying vec3 point;
      varying float ahead;
      uniform vec3 horizon, zenith;
      uniform bool detail, ripples;
      uniform sampler2D rippleMap, seaBehind, seaBehindDepth, seaMirror;
      uniform mat4 seaMirrorFrame, seaFrame;
      uniform float time, airFogScale, seaEyeDepth, chop, pelt, dropClock, seaPasses, disc, dry;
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
        float raw = texture2D(seaBehindDepth, at).r;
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
        vec3 offset = cameraPosition - point;
        float path = length(offset);
        vec3 view = offset / max(path, 0.001);
        vec2 slope = slopeAt(point.xz, path);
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
            above = mix(above, texture2D(seaMirror, at).rgb, held);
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
          vec3 surface = mix(through, above, mirrored);
          float sun = clamp(dot(reflect(-view, normal), sunDirection), 0.0, 1.0);
          float glint = 0.20 * pow(sun, 96.0);
          if (detail) glint += 1.5 * pow(sun, 900.0) + 2.4 * pow(sun, 4200.0);
          else if (ripples) glint += 0.93 * pow(sun, 620.0);
          glint *= disc;
          surface += shown(sunlight * glint * (1.0 - haze)) * min(1.0, glint * 12.0);
          float foam = min(1.0, shore);
          if (chop > 0.05 && ripples) {
            // Torn crests, strung out along the wind.
            vec2 blown = mat2(0.80, 0.60, -0.60, 0.80) * point.xz;
            float crest = texture2D(rippleMap, blown * vec2(0.021, 0.075) + vec2(0.0, time * 0.02)).b;
            float torn = texture2D(rippleMap, blown * vec2(0.19, 0.43) + time * 0.011).b;
            foam = max(foam, chop * smoothstep(0.60, 0.74, crest) * smoothstep(0.42, 0.66, torn)
              * smoothstep(3.0, 9.0, path) * (1.0 - 0.7 * haze));
          }
          surface = mix(surface, shown(horizon * 1.12 + 0.02), 0.78 * foam);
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
            vec2 at = clamp(onScreen(point + normalize(ray - 0.5 * vec3(slope.x, 0.0, slope.y)) * 5.0), 0.001, 0.999);
            float far = farAt(at, path);
            // Land and anything floating, seen through the window.
            if (far > path) seen = mix(seen, texture2D(seaBehind, at).rgb, open);
          } else alpha = 1.0 - 0.42 * open;
          gl_FragColor = vec4(seen, alpha);
        }
      }`,
  });
  return {
    light,
    root,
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
      view.draw(renderer, scene, camera, root, submerged, ...picture);
    },
    setRippleMap(map: Texture) {
      rippleMap.value = map;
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
    replace(surfaces: readonly WaterSurface[]) {
      light.replace(surfaces);
      view.replace(surfaces);
      root.clear();
      for (const { min, max, surfaceY } of surfaces) {
        const plane = new Mesh(geometry, material);
        plane.scale.set(max[0] - min[0], 1, max[1] - min[1]);
        plane.position.set((max[0] + min[0]) / 2, surfaceY, (max[1] + min[1]) / 2);
        plane.onBeforeRender = (renderer) => {
          view.reach();
          view.watch(renderer);
        };
        plane.onAfterRender = view.unwatch;
        root.add(plane);
      }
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
      material.dispose();
      view.dispose();
    },
  };
}
