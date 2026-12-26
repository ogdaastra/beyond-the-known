import { grains } from './visor-film-shader';

/**
 * Water in a small room, seen by somebody who stands in it. Every pixel follows its own line of
 * sight from the eye: through air, through water, or out of one into the other, as far as the wall
 * or whatever is held in front of it. So one line across the glass parts the two, wherever it is.
 *
 * Lengths are metres. Places are measured from the eye, with the axes of the world. All colours are
 * those of the screen, because that is what has been drawn already.
 */
export const roomWater = {
  vertexShader: `
    uniform mat3 turn;
    uniform vec2 wide;
    varying vec2 at;
    varying vec3 ray;
    void main() {
      at = position.xy * 0.5 + 0.5;
      // As long as it is deep: along it, a distance is one from the eye's own plane.
      ray = turn * vec3(position.xy * wide, -1.0);
      gl_Position = vec4(position.xy, 0.0, 1.0);
    }`,
  fragmentShader: `
    uniform sampler2D sharp, soft, distances;
    uniform mat3 turn, inRoom;
    uniform vec3 eyeInRoom, halves;
    uniform vec2 wide, lens, drain;
    uniform float over, rush, murk, wetness, sheet, puddles, seconds, moves;
    varying vec2 at;
    varying vec3 ray;

    ${grains}

    // Where a place in front of the eye is in the picture.
    vec3 onScreen(vec3 p) {
      vec3 q = p * turn;
      return vec3(q.xy / (wide * max(0.02, -q.z)) * 0.5 + 0.5, -q.z);
    }
    // How far along a line it is to the walls.
    float wallAt(vec3 from, vec3 way) {
      vec3 far = (sign(way) - from) / (sign(way) * max(abs(way), 1e-5));
      return max(0.02, min(far.x, min(far.y, far.z)));
    }
    vec2 floorPlan(vec3 p) { return ((eyeInRoom + inRoom * p) * halves).xz; }

    // Height of the water at a place, over where it would lie if nothing disturbed it.
    float waveAt(vec2 q) {
      if (moves < 0.5) return 0.0;
      float stir = 0.25 + 0.75 * abs(rush);
      float wave = 0.016 * sin(q.x * 2.3 + seconds * 4.1) + 0.011 * sin(q.y * 4.7 - seconds * 5.3 + q.x);
      // Smaller ones run across each other. Sines, because this is asked for many times a pixel.
      vec2 r = q + 0.05 * vec2(sin(q.y * 9.0 + seconds * 2.3), sin(q.x * 11.0 - seconds * 1.9));
      wave += 0.0060 * sin(dot(r, vec2(14.0, 9.0)) + seconds * 6.1) + 0.0050 * sin(dot(r, vec2(-11.0, 19.0)) - seconds * 7.3);
      wave += 0.0024 * sin(dot(r, vec2(37.0, -23.0)) + seconds * 9.7) + 0.0019 * sin(dot(r, vec2(29.0, 47.0)) - seconds * 11.9);
      // It turns down into the drain, more of it the harder it runs.
      vec2 off = q - drain;
      return stir * wave - 0.2 * max(0.0, rush) * exp(-dot(off, off) * 16.0);
    }
    vec3 normalAt(vec2 q) {
      float e = 0.02, here = waveAt(q);
      return normalize(vec3(here - waveAt(q + vec2(e, 0.0)), e, here - waveAt(q + vec2(0.0, e))));
    }

    // How far that is from flat, across the picture and up it.
    vec2 tilt(vec3 normal) { return (normal * turn).xy - vec2(turn[0].y, turn[1].y); }

    // The picture, out of focus. A few looks at it, so that its coarser copies do not show their grid.
    vec3 blurred(vec2 p, float lod) {
      vec2 r = exp2(lod) * 0.9 / vec2(textureSize(soft, 0));
      vec3 sum = textureLod(soft, clamp(p, 0.002, 0.998), lod).rgb * 2.0;
      sum += textureLod(soft, clamp(p + r * vec2(0.9, 0.4), 0.002, 0.998), lod).rgb;
      sum += textureLod(soft, clamp(p + r * vec2(-0.4, 0.9), 0.002, 0.998), lod).rgb;
      sum += textureLod(soft, clamp(p + r * vec2(-0.9, -0.4), 0.002, 0.998), lod).rgb;
      sum += textureLod(soft, clamp(p + r * vec2(0.4, -0.9), 0.002, 0.998), lod).rgb;
      return sum / 6.0;
    }

    // Air that was dragged under, in a shell round the eye: rings with a bright side.
    float bubbles(vec3 way, float reach, float cell, float many, float seed) {
      float flat_ = length(way.xz);
      vec2 p = vec2(atan(way.x, -way.z), way.y / max(flat_, 0.2)) * reach / cell;
      // Up they go, and the water that they are in goes down.
      p.y += (over - seconds * (0.34 + 0.12 * seed)) / cell;
      p.x += 0.35 * sin(p.y * 0.8 + seed * 3.0 + seconds * 1.7);
      vec4 h = hash4(floor(p) + seed * 17.0);
      vec2 off = fract(p) - 0.5 - (h.xy - 0.5) * 0.55;
      float size = 0.05 + 0.17 * h.z * h.z;
      float r = length(off * vec2(1.0, 1.15)) / size;
      float ring = smoothstep(1.0, 0.85, r) * (0.18 + 0.82 * smoothstep(0.55, 0.95, r));
      float glint = smoothstep(0.35, 0.0, length(off / size - vec2(-0.3, 0.42)));
      return step(h.w, many) * smoothstep(1.4, 0.6, flat_ < 0.2 ? 2.0 : 1.0) * (0.55 * ring + glint);
    }

    void main() {
      vec4 drawn = texture2D(sharp, at);
      float long_ = length(ray);
      vec3 way = ray / long_;
      float wall = wallAt(eyeInRoom, inRoom * ray);
      float raw = texture2D(distances, at).r;
      float held = raw < 0.999999 ? lens.x * lens.y / (lens.y - (lens.y - lens.x) * raw) : 1e3;
      float end = min(wall, held);
      vec3 last = ray * end;

      // What light there is, from the picture itself, and what this water makes of it.
      vec3 glow = mix(textureLod(soft, vec2(0.5), 12.0).rgb, textureLod(soft, at, 6.0).rgb, 0.45);
      vec3 body = vec3(0.30, 0.74, 0.76) * glow * 1.12 + vec3(0.0, 0.018, 0.022);

      vec3 froth = vec3(0.93, 1.0, 1.01) * (dot(glow, vec3(0.35, 0.45, 0.2)) * 1.35 + 0.06);

      // The glass right in front of the eyes, and how far up it the water stands.
      vec3 pane = ray * 0.07;
      vec2 paneAt = floorPlan(pane);
      float line = -over + waveAt(paneAt) - pane.y;
      // It creeps up a pane a little, which makes a lens of its edge.
      float lip = line / 0.07;
      bool under = line > 0.0;

      vec3 colour = drawn.rgb;
      float crossing = 1e3;
      if (under ? ray.y > 0.0005 : ray.y < -0.0005) {
        crossing = -over / ray.y;
        crossing = (-over + waveAt(floorPlan(ray * clamp(crossing, 0.07, end)))) / ray.y;
        crossing = max(crossing, 0.07);
      }
      bool crosses = crossing < end;
      vec3 meets = ray * crossing;
      vec2 plan = floorPlan(crosses ? meets : last);
      float through = (under ? min(crossing, end) - 0.07 : max(0.0, end - crossing)) * long_;

      if (!under && crosses) {
        // From above: bent and blurred below, a mirror at a slant, foam where it is beaten up.
        vec3 normal = normalAt(plan);
        float deep = through * -way.y;
        // The last of it breaks up into puddles that shrink towards the drain.
        float skin = puddles * (0.55 * noise(plan * 3.1) + 0.45 * noise(plan * 8.0 + 4.0));
        float there = smoothstep(0.0, 0.012, deep - skin * 0.05);
        vec2 bend = tilt(normal);
        float strength = min(1.0, through * 2.4);
        float lod = 0.6 + 2.6 * (1.0 - exp(-through * 2.6)) + 0.8 * abs(rush);
        vec3 below = blurred(at + bend * 0.10 * strength / max(crossing, 0.5), lod);
        vec3 keeps = exp(-vec3(2.9, 1.05, 0.95) * through * murk * 1.25);
        below = mix(body, below * mix(vec3(0.80), vec3(0.78, 0.98, 1.0), strength), keeps);
        vec3 up = reflect(way, normal);
        up.y = abs(up.y);
        vec3 seen = onScreen(meets + up * wallAt(eyeInRoom + inRoom * meets, inRoom * up));
        vec2 rim = smoothstep(vec2(0.0), vec2(0.12), seen.xy) * smoothstep(vec2(1.0), vec2(0.88), seen.xy);
        vec3 back = mix(glow * 1.25, blurred(seen.xy, 1.6), rim.x * rim.y * step(0.05, seen.z));
        float slant = pow(1.0 - clamp(-dot(way, normal), 0.0, 1.0), 5.0);
        vec3 water = mix(below, back, 0.05 + 0.10 * (1.0 - strength) + 0.75 * slant);
        // The lamp in the ceiling, broken up by every ripple.
        water += glow * 0.45 * smoothstep(0.93, 0.995, up.y) * smoothstep(0.02, 0.1, length(normal.xz));
        // Foam gathers at the walls, round whatever stands in it, and in the eddy.
        vec3 inside = eyeInRoom + inRoom * meets;
        float shore = min((1.0 - abs(inside.x)) * halves.x, (1.0 - abs(inside.z)) * halves.z);
        shore = min(shore, held < wall ? (held - crossing) * long_ * 1.4 : 1.0);
        vec2 off = plan - drain;
        float eddy = exp(-dot(off, off) * 5.0) * max(0.0, rush);
        float turned = atan(off.y, off.x) * 1.6 + 5.0 * length(off) + seconds * 5.0;
        // Thin threads of it between the holes that bubbles leave, and never a solid patch.
        vec2 drawnOut = plan + normal.xz * 0.12;
        float holes = abs(noise(drawnOut * 17.0 + seconds * 0.6) - 0.5) + 0.6 * abs(noise(drawnOut * 39.0 - seconds * 0.5) - 0.5);
        float lace = smoothstep(0.20, 0.0, holes);
        float where = smoothstep(0.42, 0.78, noise(plan * 3.3 + seconds * vec2(0.6, -0.5)));
        float foam = 0.9 * smoothstep(0.09, 0.0, shore) + eddy * (0.4 + 0.6 * smoothstep(-0.2, 1.0, sin(turned))) + 0.55 * where * abs(rush);
        foam = moves * min(1.0, foam) * (0.25 + 0.75 * lace) * (0.3 + 0.7 * abs(rush));
        water = mix(water, froth, 0.62 * foam);
        colour = mix(drawn.rgb, water, there);
      } else if (under) {
        vec2 sway = moves * vec2(
          noise(way.xy * 5.0 + vec2(way.z * 4.0, seconds * 1.3)) - 0.5,
          noise(way.yz * 5.0 + vec2(way.x * 4.0 + 9.0, -seconds * 1.1)) - 0.5);
        float lod = 1.1 + 2.7 * (1.0 - exp(-through * 1.9)) + 0.5 * abs(rush);
        vec3 far;
        if (crosses) {
          // From below: a bright window straight up, and round it a mirror of the murk.
          vec3 normal = normalAt(plan);
          vec2 bend = tilt(normal);
          float steep = clamp(dot(way, normal), 0.0, 1.0);
          float window = smoothstep(0.60, 0.74, steep);
          vec3 above = blurred(at + bend * 0.22 + sway * 0.02, 2.2) * 1.12 + 0.03;
          vec3 down = reflect(way, -normal);
          down.y = -abs(down.y);
          vec3 seen = onScreen(meets + down * wallAt(eyeInRoom + inRoom * meets, inRoom * down));
          vec2 rim = smoothstep(vec2(0.0), vec2(0.1), seen.xy) * smoothstep(vec2(1.0), vec2(0.9), seen.xy);
          vec3 mirror = mix(body, blurred(seen.xy, 3.4) * vec3(0.55, 0.92, 0.95), 0.6 * rim.x * rim.y * step(0.05, seen.z));
          far = mix(mirror, above, window);
          // Silver where it is rough, and froth hanging from it.
          float hangs = noise(plan * 21.0 - seconds) * 0.6 + noise(plan * 47.0 + seconds) * 0.4;
          far += glow * 0.55 * pow(clamp(length(normal.xz) * 2.2, 0.0, 1.0), 2.0);
          far = mix(far, froth, 0.5 * abs(rush) * smoothstep(0.55, 0.8, hangs));
        } else far = blurred(at + sway * 0.035 * min(1.0, through), lod);
        // Hung with silt that the pump stirs up, thicker in some places than in others.
        float silt = 0.75 + 0.5 * noise(way.xz * 3.0 + vec2(way.y * 3.0, seconds * 0.35));
        vec3 keeps = exp(-vec3(1.9, 0.72, 0.66) * through * silt * murk * (1.0 + 0.5 * abs(rush)));
        vec3 wet = mix(body * (0.86 + 0.28 * silt), far, keeps);
        if (moves > 0.5) {
          float many = 0.10 + 0.5 * abs(rush);
          float air = 0.0;
          if (through > 0.3) air += bubbles(way, 0.3, 0.035, many * 0.35, 1.0);
          if (through > 0.55) air += 0.8 * bubbles(way, 0.55, 0.04, many * 0.6, 2.0);
          if (through > 0.95) air += 0.6 * bubbles(way, 0.95, 0.05, many, 3.0);
          wet += glow * 0.75 * air;
        }
        // As the last of it leaves the outer door, it is the sea again.
        colour = mix(drawn.rgb, wet, smoothstep(0.0, 0.35, murk));
      }
      if (!under) {
        // What it has just let go of still runs with it, in threads that thin out from the top.
        if (!crosses && moves > 0.5 && wetness > 0.004) {
          vec3 inside = eyeInRoom + inRoom * last;
          float left = last.y + over;
          bool upright = held < wall || abs(inside.y) < 0.985;
          vec2 q = floorPlan(last);
          // Round the middle of the room, because a dome lets it run down to all sides.
          float along = held < wall ? 0.9 * atan(q.x, q.y) : abs(inside.x) > 0.985 ? q.y : q.x;
          // The doors have opened on a dry room by the time that this would show on them.
          float film = wetness * exp(-max(0.0, left) * mix(2.4, 0.7, smoothstep(0.0, 0.5, abs(rush))));
          if (upright && film > 0.01) {
            float threads = noise(vec2(along * 26.0 + 0.6 * noise(vec2(along * 9.0, last.y * 5.0)), last.y * 1.6 + seconds * 2.6));
            float finer = noise(vec2(along * 71.0, last.y * 2.7 + seconds * 3.7));
            float run = smoothstep(0.98 - 0.62 * film, 1.1 - 0.35 * film, 0.62 * threads + 0.5 * finer);
            vec3 wetted = textureLod(soft, at + vec2(threads - 0.5, 0.35 * finer) * 0.022 / max(end, 0.4), 1.0).rgb;
            colour = mix(colour, wetted * (0.9 - 0.10 * film), 0.55 * film);
            colour += glow * (held < wall ? 0.22 : 0.42) * run * film;
          }
        }
        // Drops off the ceiling and off their own arms.
        if (moves > 0.5 && wetness > 0.02) {
          for (float k = 0.0; k < 2.0; k++) {
            float reach = 0.45 + 0.4 * k;
            vec2 p = vec2(atan(way.x, -way.z) * reach / 0.06, way.y / max(length(way.xz), 0.25) * reach);
            float column = floor(p.x);
            vec4 h = hash4(vec2(column, 5.0 + k));
            float fall = fract(p.y * 0.55 + seconds * (1.5 + 0.5 * h.x) + h.y);
            float drop = smoothstep(0.05, 0.0, fall) * smoothstep(0.045, 0.01, abs(fract(p.x) - 0.5 - 0.5 * (h.z - 0.5)));
            float cut = crosses ? crossing : end;
            if (reach < cut * long_) colour += froth * 0.5 * drop * step(h.w, 0.55 * wetness);
          }
        }
        // The film that runs down the glass once it has come free.
        if (sheet > 0.003) {
          vec2 p = vec2((at.x * 2.0 - 1.0) * wide.x / wide.y, at.y * 2.0 - 1.0);
          float rope;
          vec4 film = sheetAt(p, sheet, seconds, rope);
          if (film.w > 0.003) {
            vec3 behind = blurred(at + film.xy, 0.5 + 1.2 * sheet + rope) * film.z;
            // It cannot be drawn twice, so what is under the film is as it was before the water.
            colour = mix(colour, mix(behind, colour * film.z, crosses ? 0.75 : 0.1), film.w);
          }
        }
      }
      // The edge itself: dark where it curves away, with a thread of light on top of it.
      float shown = smoothstep(0.0, 0.25, murk);
      float edge = shown * smoothstep(0.075, 0.0, abs(lip + 0.02));
      if (edge > 0.0) {
        vec3 bent = blurred(vec2(at.x, at.y - 0.09 * sign(lip + 0.02) * edge), 1.8);
        colour = mix(colour, bent * vec3(0.52, 0.74, 0.78), 0.85 * edge);
        colour += glow * (0.55 * smoothstep(0.016, 0.0, abs(lip + 0.045)) + 0.25 * smoothstep(0.02, 0.0, abs(lip - 0.03))) * shown;
      }
      // The alpha still says what is held.
      gl_FragColor = vec4(colour, drawn.a);
    }`,
} as const;
