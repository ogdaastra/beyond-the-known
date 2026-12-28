import type { Material } from 'three';

type Shader = Parameters<Material['onBeforeCompile']>[0];

/**
 * What the walls and furniture of a home are made of, drawn over light that is baked already. Each
 * point says it in `skin`: the kind (see `made` in joinery.ts), its place in metres along and
 * across the part, and how it shines. There are no lamps here. What is smooth shows the ring of
 * light overhead and the glow round the edge of the ceiling, dimmed together with the room.
 */
export function finish(shader: Shader): void {
  shader.vertexShader =
    'attribute vec4 skin; varying vec4 vSkin; varying vec3 vOut, vAt;\n' +
    shader.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      {
        vec4 place = vec4(transformed, 1.0);
        vec3 out_ = normal;
        #ifdef USE_INSTANCING
          place = instanceMatrix * place;
          out_ = mat3(instanceMatrix) * out_;
        #endif
        vAt = (modelMatrix * place).xyz;
        vOut = mat3(modelMatrix) * out_;
        vSkin = skin;
      }`,
    );
  shader.fragmentShader =
    `varying vec4 vSkin; varying vec3 vOut, vAt;
    ${NOISE}` +
    shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      ${SKIN}`,
    );
}

const NOISE = `
  float lot(vec2 p) {
    p = fract(p * vec2(0.1031, 0.1030));
    p += dot(p, p.yx + 33.33);
    return fract((p.x + p.y) * p.x);
  }
  float lumps(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(lot(i), lot(i + vec2(1.0, 0.0)), f.x),
      mix(lot(i + vec2(0.0, 1.0)), lot(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  // 1 where so many of these to a metre can still be told apart, and 0 where they would flicker.
  float seen(vec2 metres, float count) {
    vec2 w = fwidth(metres) * count;
    return 1.0 - smoothstep(0.18, 0.55, max(w.x, w.y));
  }
  float seen(float metres, float count) {
    return 1.0 - smoothstep(0.18, 0.55, fwidth(metres) * count);
  }
  // The rings of the rug, from the rim to the middle, beside the colour that it has on the whole.
  vec3 bands(float r) {
    float w = fwidth(r) * 0.7 + 0.001;
    vec3 c = vec3(0.076, 0.400, 1.578);
    c = mix(vec3(0.855, 0.423, 0.389), c, smoothstep(1.3150 - w, 1.3150 + w, r));
    c = mix(vec3(1.823, 4.238, 7.397), c, smoothstep(1.1700 - w, 1.1700 + w, r));
    c = mix(vec3(0.855, 0.423, 0.389), c, smoothstep(1.1450 - w, 1.1450 + w, r));
    c = mix(vec3(1.549, 2.230, 1.885), c, smoothstep(1.1150 - w, 1.1150 + w, r));
    c = mix(vec3(0.076, 0.400, 1.578), c, smoothstep(0.9000 - w, 0.9000 + w, r));
    c = mix(vec3(1.549, 2.230, 1.885), c, smoothstep(0.8720 - w, 0.8720 + w, r));
    c = mix(vec3(1.051, 0.602, 0.653), c, smoothstep(0.8400 - w, 0.8400 + w, r));
    c = mix(vec3(1.823, 4.238, 7.397), c, smoothstep(0.6000 - w, 0.6000 + w, r));
    c = mix(vec3(0.076, 0.400, 1.578), c, smoothstep(0.5750 - w, 0.5750 + w, r));
    c = mix(vec3(1.823, 4.238, 7.397), c, smoothstep(0.5000 - w, 0.5000 + w, r));
    c = mix(vec3(0.855, 0.423, 0.389), c, smoothstep(0.4750 - w, 0.4750 + w, r));
    c = mix(vec3(1.549, 2.230, 1.885), c, smoothstep(0.2400 - w, 0.2400 + w, r));
    c = mix(vec3(0.076, 0.400, 1.578), c, smoothstep(0.2000 - w, 0.2000 + w, r));
    return c;
  }`;

const SKIN = `
  if (vSkin.x > 0.5) {
    int kind = int(vSkin.x + 0.5);
    vec2 uv = vSkin.yz;
    float gloss = vSkin.w;
    vec3 n = normalize(vOut);
    vec3 eye = normalize(cameraPosition - vAt);
    // How it rises and falls along uv, and what that does to its colour.
    vec2 slope = vec2(0.0);
    float tone = 1.0;
    float fuzz = 0.0;
    vec3 along = dFdx(vAt), up = dFdy(vAt);
    vec2 du = dFdx(uv), dv = dFdy(uv);
    float det = du.x * dv.y - du.y * dv.x;
    vec3 t = vec3(0.0), b = vec3(0.0);
    if (abs(det) > 1e-12) {
      t = normalize((along * dv.y - up * du.y) * sign(det) + 1e-9);
      b = normalize((up * du.x - along * dv.x) * sign(det) + 1e-9);
    }
    if (kind == 1) {
      // Paint, a little uneven, as a roller leaves it.
      float near = seen(uv, 90.0);
      slope = near * 0.035 * (vec2(lumps(uv * 90.0 + 7.0), lumps(uv * 90.0 + 31.0)) - 0.5);
      tone = 0.985 + 0.03 * lumps(uv * 2.3);
    } else if (kind == 2) {
      float near = seen(uv.y, 700.0);
      float line = lumps(vec2(uv.x * 9.0, uv.y * 700.0)) - 0.5;
      slope.y = 0.16 * line * near;
      tone = 1.0 + 0.09 * line * near;
    } else if (kind == 3 || kind == 7) {
      vec2 at = uv;
      float board = 0.0;
      if (kind == 7) {
        // Boards of a hand's width, laid like the deck of a boat, with a dark seam between them.
        float across = uv.y / 0.105;
        board = floor(across);
        float edge = abs(fract(across) - 0.5) * 0.105;
        float soft = fwidth(uv.y) + 1e-5;
        float gap = smoothstep(0.0500 - soft * 0.7, 0.0500 + soft * 0.7, edge);
        float butt = abs(fract((uv.x + lot(vec2(board, 3.0)) * 2.4) / 2.4) - 0.5) * 2.4;
        float softly = fwidth(uv.x) + 1e-5;
        gap = max(gap, smoothstep(1.1985 - softly * 0.7, 1.1985 + softly * 0.7, butt));
        float which = lot(vec2(board, floor((uv.x + lot(vec2(board, 3.0)) * 2.4) / 2.4)));
        tone *= mix(0.84 + 0.3 * which, 0.16, gap * 0.9);
        slope.y += (1.0 - gap) * 0.25 * smoothstep(0.045, 0.05, edge) * sign(fract(across) - 0.5) * seen(uv.y, 110.0);
        gloss *= 1.0 - 0.8 * gap;
        at += which * 17.0;
      }
      // Long years of growth, wavering, and short dark pores in them.
      float wave = lumps(vec2(at.x * 1.6, at.y * 9.0)) * 1.2 + lumps(vec2(at.x * 5.0, at.y * 31.0)) * 0.3;
      float years = 0.5 + 0.5 * sin((at.y * 95.0 + wave * 7.0));
      years = mix(0.5, years, seen(uv, 18.0));
      float pores = lumps(vec2(at.x * 26.0, at.y * 640.0));
      pores = smoothstep(0.62, 0.95, pores) * seen(uv.y, 640.0);
      float broad = lumps(vec2(at.x * 0.9, at.y * 14.0));
      tone *= 0.80 + 0.17 * years + 0.24 * broad - 0.24 * pores;
      diffuseColor.rgb *= mix(vec3(1.05, 0.98, 0.9), vec3(0.98, 1.0, 1.04), broad);
      slope.y += 0.05 * (years - 0.5) - 0.12 * pores;
      gloss *= 1.0 - 0.5 * pores;
    } else if (kind == 4) {
      // Over and under: warp and weft, 900 to a metre.
      vec2 p = uv * 420.0;
      float near = seen(uv, 420.0);
      vec2 cell = floor(p), f = fract(p) - 0.5;
      float over = mod(cell.x + cell.y, 2.0);
      float bow = over > 0.5 ? f.x : f.y;
      float side = over > 0.5 ? f.y : f.x;
      tone = mix(1.0, (1.08 - 1.5 * side * side - 0.7 * bow * bow) * (0.93 + 0.14 * lot(cell)), near * 0.75);
      slope = near * 0.5 * (over > 0.5 ? vec2(-bow * 0.6, -side) : vec2(-side, -bow * 0.6));
      tone *= 0.93 + 0.14 * lumps(uv * 7.0);
      fuzz = 0.35;
    } else if (kind == 5 || kind == 8) {
      // Loops of thick wool in rows.
      vec2 p = uv * vec2(90.0, 120.0);
      float near = seen(uv, 120.0);
      p.x += 0.5 * mod(floor(p.y), 2.0);
      vec2 cell = floor(p), f = fract(p) - 0.5;
      float r = dot(f, f);
      tone = mix(1.0, (1.18 - 2.1 * r) * (0.86 + 0.28 * lot(cell)), near);
      slope = near * -1.5 * f;
      tone *= 0.9 + 0.2 * lumps(uv * 5.0);
      fuzz = 0.5;
      if (kind == 8) diffuseColor.rgb *= bands(length(uv) + near * 0.004 * (lot(cell) - 0.5));
    } else if (kind == 6) {
      float near = seen(uv, 260.0);
      float pebble = lumps(uv * 260.0);
      slope = near * 0.35 * (vec2(lumps(uv * 260.0 + 5.0), lumps(uv * 260.0 + 19.0)) - 0.5);
      tone = mix(1.0, 0.9 + 0.2 * pebble, near) * (0.95 + 0.1 * lumps(uv * 6.0));
    }
    vec3 m = normalize(n - t * slope.x - b * slope.y);
    // Most of the light is from above, and some of it from one side.
    const vec3 from = vec3(0.30, 0.86, 0.41);
    tone *= clamp(1.0 + 0.9 * (dot(m, from) - dot(n, from)), 0.3, 1.8);
    vec3 own = diffuseColor.rgb;
    diffuseColor.rgb *= tone;

    float graze = pow(1.0 - clamp(dot(m, eye), 0.0, 1.0), 4.0);
    diffuseColor.rgb += own * fuzz * graze * 0.8;
    if (gloss > 0.0) {
      vec3 back = reflect(-eye, m);
      float rough = 1.0 - gloss;
      float soft = 0.05 + 0.4 * rough * rough;
      // The room as a smooth thing shows it: dark below, pale walls, and light round the top.
      float wall = smoothstep(-0.35 - soft, 0.25 + soft, back.y);
      vec3 show = mix(vec3(0.10, 0.075, 0.06), vec3(0.42, 0.38, 0.32), wall);
      float ring;
      if (kind == 7) {
        // On the floor the lamp lies where it really would.
        vec2 far = uv + vec2(dot(back, t), dot(back, b)) * (2.56 / max(back.y, 0.08));
        ring = exp(-pow((length(far) - 1.2) / (0.09 + 0.75 * rough), 2.0)) / (1.0 + 2.2 * rough);
        ring *= smoothstep(0.08, 0.25, back.y);
      } else {
        ring = exp(-pow((back.y - 0.80) / (0.05 + 0.5 * rough), 2.0)) / (1.0 + 2.0 * rough);
      }
      float cove = exp(-pow((back.y - 0.38) / (0.035 + 0.35 * rough), 2.0)) / (1.0 + 2.5 * rough);
      show += vec3(1.0, 0.84, 0.62) * (3.4 * ring + 1.5 * cove);
      bool metal = kind == 2;
      float share = metal ? 0.75 : mix(0.03, 0.05, gloss) + 0.5 * graze * gloss * gloss;
      vec3 hue = metal ? min(own * 2.6, vec3(1.0)) : vec3(1.0);
      // Where little light falls, little can be seen in it either.
      float lit = clamp(dot(vColor.rgb, vec3(1.6)) + 0.15, 0.25, 1.0);
      if (metal) diffuseColor.rgb *= 0.45;
      diffuseColor.rgb += show * hue * share * diffuse * lit * (metal ? 0.6 : 1.0);
    }
  }`;
