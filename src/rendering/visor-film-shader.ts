/** Noise without a texture, and the film of water that runs down any glass. */
export const grains = `
  float hash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
  vec4 hash4(vec2 p) {
    vec4 q = fract(p.xyxy * vec4(0.1031, 0.1030, 0.0973, 0.1099));
    q += dot(q, q.wzxy + 33.33);
    return fract((q.xxyz + q.yzzw) * q.zywx);
  }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash4(i).x, hash4(i + vec2(1.0, 0.0)).x, f.x),
      mix(hash4(i + vec2(0.0, 1.0)).x, hash4(i + vec2(1.0, 1.0)).x, f.x), f.y);
  }
  // A film that drains from the top and tears where it is thin, at p on a glass that is 2 high. How far
  // it bends the light, how bright it is and how much of it is there. It hangs in a rope at its hem.
  vec4 sheetAt(vec2 p, float sheet, float seconds, out float rope) {
    float t = seconds * 1.5;
    float hem = mix(-1.5, 1.9, sheet) + 0.5 * (noise(vec2(p.x * 3.1, 3.0)) - 0.5) + 0.22 * (noise(vec2(p.x * 9.0, t * 0.3)) - 0.5);
    rope = 0.0;
    if (hem <= p.y) return vec4(0.0);
    vec2 q = vec2(p.x * 2.6 + 0.5 * noise(vec2(p.x * 2.0, p.y + t)), p.y * 0.7 + t);
    float e = 0.06;
    float a = noise(q) + 0.4 * noise(q * vec2(2.7, 1.9) + 5.0);
    float b = noise(q + vec2(e, 0.0)) + 0.4 * noise((q + vec2(e, 0.0)) * vec2(2.7, 1.9) + 5.0);
    float c = noise(q + vec2(0.0, e)) + 0.4 * noise((q + vec2(0.0, e)) * vec2(2.7, 1.9) + 5.0);
    vec2 slope = vec2(b - a, c - a) / e;
    float film = smoothstep(0.0, 0.09, hem - p.y);
    rope = film * (1.0 - smoothstep(0.02, 0.2, hem - p.y));
    vec2 bend = slope * vec2(0.016, 0.010) * (0.5 + 0.5 * sheet) + vec2(0.0, 0.05 * rope);
    return vec4(bend, 1.0 + 0.10 * slope.y + 0.12 * rope, film * smoothstep(0.0, 0.12, sheet));
  }`;

/**
 * Water on a glass that is held close to the eyes. Every drop is a small lens and shows the world
 * upside down, a film of water only shakes it, and a glove leaves streaks. `uv` goes from -1 to 1.
 * All colours are those of the screen, because that is what is behind the glass.
 */
export const film = {
  vertexShader: `
    varying vec2 at;
    varying vec4 seen;
    void main() {
      at = uv;
      seen = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      gl_Position = seen;
    }`,
  fragmentShader: `
    uniform float bends, fog, sheet, wet, smear, near, seconds, aspect, breath;
    uniform vec3 tint;
    uniform sampler2D behind, wiped;
    varying vec2 at;
    varying vec4 seen;

    ${grains}

    // A drop: where on it this is, from its middle to its edge, and how much of it there is.
    vec3 bead(vec2 off, float size) {
      vec2 on = off / max(size, 1e-4);
      return vec3(on, smoothstep(1.0, 0.82, length(on)));
    }
    // Drops that sit where they are.
    vec3 sitting(vec2 p, float cell, float many, float seed) {
      vec2 q = p / cell;
      vec2 i = floor(q);
      vec4 h = hash4(i + seed);
      // Less round than a ball, each in its own way.
      vec2 off = fract(q) - 0.5 - (h.xy - 0.5) * 0.5;
      off *= mat2(1.0, 0.35 * (h.z - 0.5), 0.35 * (h.w - 0.5), 0.92);
      float there = smoothstep(h.w - 0.07, h.w + 0.07, many);
      return bead(off, (0.09 + 0.25 * h.z * h.z) * there);
    }
    // One drop in every column that has one. It sticks, lets go, and sticks again on its way down,
    // and leaves smaller ones behind. In w is the clean track that it makes.
    vec4 running(vec2 p, float columns, float many, float seed) {
      float x = p.x * columns;
      float column = floor(x);
      vec4 h = hash4(vec2(column, seed));
      if (h.x > many) return vec4(0.0);
      float turn = seconds * (0.10 + 0.13 * h.y) + h.z;
      float age = fract(turn);
      float fall = age + 0.045 * sin(age * 31.0 + h.w * 9.0) + 0.012 * sin(age * 83.0);
      float head = 1.25 - 2.7 * fall;
      float wander = 0.2 * sin(p.y * 5.3 + h.w * 40.0) + 0.05 * sin(p.y * 17.0 + h.x * 90.0);
      float aside = (fract(x) - 0.5 - wander) / columns;
      float above = p.y - head;
      float size = (0.2 + 0.1 * h.w) / columns;
      // Heavy at the foot, and drawn out over it.
      vec2 off = vec2(aside * (1.0 + 0.9 * smoothstep(0.0, 3.0 * size, above)), above * (above > 0.0 ? 0.42 : 1.0));
      vec3 drop = bead(off, size);
      float track = smoothstep(size, 0.6 * size, abs(aside)) * smoothstep(0.0, 0.03, above);
      track *= 1.0 - smoothstep(0.4, 1.5, above);
      float gap = 0.075 + 0.05 * h.y;
      vec4 g = hash4(vec2(floor(p.y / gap), column + seed));
      vec2 left = vec2(aside + (g.x - 0.5) * 0.4 * size, (fract(p.y / gap) - 0.5) * gap);
      vec3 small = bead(left, size * (0.18 + 0.4 * g.y) * step(0.35, g.z) * track);
      return drop.z > small.z ? vec4(drop, track) : vec4(small, track);
    }

    void main() {
      vec2 p = vec2(at.x * aspect, at.y);
      vec2 here = seen.xy / seen.w * 0.5 + 0.5;
      float r = length(at * vec2(0.95, 1.0));
      vec2 half_ = at * 0.5 + 0.5;
      float rub = texture2D(wiped, half_).r;
      rub += 0.3 * rub * (1.0 - rub) * (noise(p * vec2(3.0, 34.0)) - 0.5) * 4.0;
      float dry = smoothstep(0.35, 0.6, rub);
      // The glove pushes some of it along to the edge.
      float edge = 4.0 * rub * (1.0 - min(rub, 1.0));

      vec2 bend = vec2(0.0);
      float lod = 0.0, cover = 0.0, light = 1.0, glint = 0.0, body = 0.0;

      if (sheet > 0.003 && dry < 0.99) {
        float rope;
        vec4 film = sheetAt(p, sheet, seconds, rope);
        if (film.w > 0.0) {
          cover = film.w * (1.0 - dry);
          bend = film.xy;
          lod = 1.2 + rope;
          light = film.z;
        }
      }
      if (smear > 0.003 && rub > 0.02) {
        // A thin film with the streaks of the glove in it, that is gone in a moment.
        float streak = noise(vec2(p.x * 1.3, p.y * 30.0 + 2.0 * sin(p.x * 2.0)));
        float left = smear * smoothstep(0.1, 0.5, rub) * (0.35 + 0.65 * streak);
        bend = mix(bend, vec2(0.003, 0.02) * (streak - 0.5), left);
        lod = mix(lod, 2.2, left);
        cover = max(cover, 0.85 * left);
        light = mix(light, 1.05, left);
      }

      // Where the glove has been there are no drops to look for.
      if (wet > 0.003 && (dry < 0.99 || edge > 0.02)) {
        // Few in the middle, so that the way ahead is never lost behind them.
        float many = wet * mix(0.34, 1.0, smoothstep(0.15, 1.0, r)) * (1.0 - dry);
        vec4 one = running(p, 5.2, many * 0.75, 3.0);
        vec4 two = running(p + 0.37, 9.5, many * 0.6, 41.0);
        float clean = 1.0 - max(one.w, two.w);
        vec3 small = sitting(p, 0.062, clean * many * 0.8, 11.0);
        vec3 large = sitting(p + 0.31, 0.17, clean * many * 0.62 + 0.5 * edge * wet, 57.0);
        vec3 drop = one.z > two.z ? one.xyz : two.xyz;
        if (large.z > drop.z) drop = large;
        if (small.z > drop.z) drop = small;
        body = drop.z * step(0.02, many + edge * wet);
        float out_ = length(drop.xy);
        // Its edge bends the light the most.
        vec2 lens = -drop.xy * (0.10 + 0.16 * out_ * out_) * vec2(1.0 / aspect, 1.0);
        bend = mix(bend, lens, body);
        lod = mix(lod, 2.6, body);
        // Darker towards its top edge, where it shows the ground, and with the sky in its foot.
        float shade = 1.0 - 0.5 * smoothstep(0.55, 1.0, out_) * (0.6 + 0.4 * drop.y);
        light = mix(light, shade * (1.06 - 0.10 * drop.y), body);
        glint = body * (1.0 - smoothstep(0.08, 0.26, length(drop.xy - vec2(-0.34, 0.44))));
        cover = max(cover, body);
      }

      vec3 colour;
      if (bends > 0.5) {
        vec2 look = clamp(here + bend, 0.002, 0.998);
        colour = textureLod(behind, look, lod).rgb * light;
      } else {
        colour = tint * mix(0.45, 1.05, smoothstep(0.08, -0.08, bend.y)) * light;
        // Without a picture to bend, a film of water is next to nothing.
        cover *= mix(0.12, 0.45, body);
      }
      colour += tint * 0.55 * glint;

      if (fog > 0.003) {
        float grain = noise(p * 23.0) * 0.55 + noise(p * 75.0) * 0.45;
        float patchy = noise(p * 1.5 + 7.0);
        // It clears from the middle outwards, and comes back from the mouth up.
        float rim = smoothstep(1.2 - 1.45 * fog, 1.75 - 1.2 * fog, r + 0.35 * patchy);
        float mouth = breath * smoothstep(1.1, 0.0, length((at - vec2(0.0, -1.15)) * vec2(0.8, 1.0)));
        float mist = clamp(max(rim, 0.32 * fog) + 0.35 * mouth * fog, 0.0, 1.0);
        mist *= (1.0 - dry) * (0.72 + 0.4 * grain);
        mist *= min(1.0, fog * 2.0) * mix(0.42, 0.8, smoothstep(0.1, 1.0, r));
        float all = 1.0 - (1.0 - cover) * (1.0 - mist);
        colour = mix(colour, tint, mist / max(all, 0.001));
        cover = all;
      }
      // Off the face, the pane itself can be seen by what it reflects.
      float away = 1.0 - near;
      if (away > 0.01) {
        float band = smoothstep(0.55, 0.0, abs(p.x * 0.6 + p.y - 0.5 + 0.5 * away));
        float shine = away * (0.05 + 0.10 * band) * (1.0 - cover);
        colour = mix(colour, tint * 1.1, shine / max(0.001, shine + cover));
        cover = max(cover, shine);
      }
      if (cover < 0.004) discard;
      gl_FragColor = vec4(colour, cover);
    }`,
} as const;
