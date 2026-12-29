/**
 * What the land looks like close to. Its colours are baked into its corners a metre or so apart, and
 * this puts the stone, the gravel and the sand on top of them, laid on by where a place is.
 */

import { cut } from '../core/cut';
import { wornAt } from '../core/worn';

const { cos, hypot, sin } = Math;
const glsl = (...v: readonly number[]) => `vec3(${v.map((n) => n.toFixed(5)).join(', ')})`;
/** Straight out of the upright cuts, and down out of the ones across them. */
const UPRIGHT = glsl(sin(cut.turn), 0, -cos(cut.turn));
const ACROSS = glsl(cut.lean / hypot(1, cut.lean), -1 / hypot(1, cut.lean), 0);

/** Goes in place of the colour map. Leaves `lift`, how far each speck stands out, for the light. */
export const landColour = `
  vec3 outward = normalize(vNormal) * mat3(viewMatrix);
  vec3 at = seaPosition;
  float rangeM = length(vViewPosition);
  float closeUp = 1.0 - smoothstep(9.0, 46.0, rangeM);
  // Walls and roofs are bare rock. What faces up holds whatever falls on it.
  float steep = 1.0 - smoothstep(0.58, 0.8, outward.y);
  float lift = 0.0;
  vec3 worn = vec3(1.0);
  #ifdef USE_MAP
  if (steep < 1.0) {
    vec2 lie = mat2(0.88, 0.47, -0.47, 0.88) * at.xz;
    vec3 wide = texture2D(map, lie.yx * 0.063).rgb;
    vec3 fine = texture2D(map, lie * 0.31).rgb;
    if (fineRelief && floorKind.x > 0.02)
      fine = mix(fine, texture2D(gravelMap, lie * 0.47).rgb, floorKind.x);
    float body = dot(fine, vec3(0.42));
    float drawn = body * body * mix(0.92, 0.34 + 0.72 * dot(wide, vec3(0.42)), 0.75);
    worn = vec3(mix(1.0, drawn, 0.86)) * mix(vec3(1.0), fine * 1.2, 0.35);
    lift = body * mix(0.014, 0.034, floorKind.x);
    if (closeUp > 0.0 && floorKind.y > 0.02) {
      // Wind lays dry sand and ash in ripples, broken up where it eddies.
      vec4 dune = texture2D(coastRelief, lie * vec2(0.05, 0.11));
      float wave = 15.0 * lie.y + 2.6 * sin(lie.x * 1.3 + lie.y * 0.6) + 9.0 * dune.b;
      float crest = sin(wave + 0.6 * sin(wave));
      float laid = floorKind.y * closeUp * smoothstep(0.2, 0.7, dune.b)
        * (1.0 - smoothstep(0.35, 2.2, fwidth(wave)));
      worn *= 1.0 + laid * (0.1 * crest - 0.03);
      lift += laid * 0.018 * crest;
    }
  }
  if (steep > 0.0) {
    vec3 facing = abs(outward);
    float bed = at.y + 0.05 * at.x - 0.07 * at.z;
    float along = smoothstep(0.36, 0.64, facing.x / max(facing.x + facing.z, 0.001));
    vec2 east = vec2(at.z, bed), north = vec2(at.x + 3.7, bed);
    float over = smoothstep(0.36, 0.62, -outward.y);
    vec3 broad = mix(texture2D(cliffMap, north * 0.083).rgb, texture2D(cliffMap, east * 0.083).rgb, along);
    if (over > 0.0) broad = mix(broad, texture2D(map, at.xz * 0.12).rgb * 0.9, over);
    float body = dot(broad, vec3(0.44));
    float raised = body;
    vec3 shown = broad * 1.34 * mix(0.74, 1.1, smoothstep(0.55, 1.05, body));
    if (fineRelief && closeUp > 0.0) {
      // The same stone again, smaller, for somebody with their nose to it.
      vec3 near = mix(texture2D(cliffMap, north * 0.29 + 0.37).rgb, texture2D(cliffMap, east * 0.29 + 0.37).rgb, along);
      if (over > 0.0) near = mix(near, texture2D(map, at.xz * 0.5).rgb, over);
      float speck = dot(near, vec3(0.44));
      shown *= mix(1.0, 0.5 + 0.62 * speck * speck, closeUp);
      raised += 0.5 * speck * closeUp;
    }
    worn = mix(worn, shown, steep);
    lift = mix(lift, raised * 0.07, steep);
  }
  #endif
  // Whole stretches of the land differ in what they are made of.
  vec4 cover = texture2D(coverMap, (at.xz - coverFrame.xy) * coverFrame.zw);
  float dry = smoothstep(1.2, 3.0, at.y);
  float level = smoothstep(0.62, 0.9, outward.y) * floorKind.w;
  float mottle = texture2D(coastRelief, at.zx * 0.047 + at.y * 0.031).b;
  float specks = dry > 0.0 ? texture2D(coastRelief, at.zx * 0.29 + at.y * 0.17).b : 0.5;
  {
    float tone = cover.a * 3.0 + 1.1 * (mottle - 0.5);
    vec3 hue = mix(vec3(0.84, 0.85, 1.02), vec3(1.04, 1.0, 0.95), clamp(tone, 0.0, 1.0));
    hue = mix(hue, vec3(1.12, 0.96, 0.70), clamp(tone - 1.0, 0.0, 1.0));
    hue = mix(hue, vec3(1.16, 0.76, 0.66), clamp(tone - 2.0, 0.0, 1.0));
    worn *= mix(vec3(1.0), hue, mix(0.45, 0.85, dry));
  }
  if (steep > 0.0) {
    // Beds lie one on another, each its own thickness and colour, and meet at a hard line. The line
    // follows the stone, because the photograph of it says where it breaks.
    float bed = at.y + 0.05 * at.x - 0.07 * at.z + 0.5 * (mottle - 0.5) + 0.35 * lift / 0.07;
    float count = bed * 0.42 + 0.9 * sin(bed * 0.23) + 0.32 * sin(bed * 0.71 + 1.3);
    float blur = clamp(fwidth(count) * 1.5, 0.03, 0.5);
    float into = fract(count);
    // The same number for each bed as in tools/terrain/shapes.ts, where the hard ones stand out.
    vec2 pair = vec2(floor(count), floor(count) - 1.0);
    vec2 pick = fract(pair * (pair * 0.1031 + 0.7549));
    float which = mix(pick.y, pick.x, smoothstep(0.0, blur, into));
    vec3 band = mix(vec3(0.72, 0.50, 0.48), vec3(1.08, 0.78, 0.62), smoothstep(0.25, 0.35, which));
    band = mix(band, vec3(1.30, 1.14, 0.90), smoothstep(0.68, 0.78, which));
    // Rain gets into the joint between two beds, and it stays dark. The lip over it is worn pale.
    float close = 1.0 - smoothstep(0.2, 0.5, blur);
    band *= 1.0 - 0.45 * smoothstep(0.13, 0.03, into) * close;
    band *= 1.0 + 0.16 * smoothstep(0.88, 0.97, into) * close;
    float run = dot(abs(outward.xz), vec2(at.z, at.x));
    float streak = texture2D(coastRelief, vec2(run * 0.11, at.y * 0.009)).b;
    band = mix(band, vec3(0.66, 0.56, 0.56), 0.4 * smoothstep(0.42, 0.34, streak));
    worn *= mix(vec3(1.0), band, 0.85 * steep);
    // The corners hold a soft shade under every ledge, metres wide. The sun and the joints draw the
    // shape of a wall in daylight, so most of that shade is taken out again.
    float shade = dot(vColor.rgb, vec3(0.3, 0.59, 0.11));
    worn *= mix(1.0, clamp(pow(shade / 0.2, -0.75), 0.8, 3.0), steep * dry);
  }
  // Where rock is cut and not broken it is one smooth dark face, with nothing standing out on it.
  // Only the cuts themselves count, and not the broken rock that shares a corner with them.
  float cut = 0.0;
  vec3 facet = outward;
  if (floorKind.x * floorKind.y > 0.26) {
    facet = normalize(cross(dFdx(at), dFdy(at)));
    if (dot(facet, outward) < 0.0) facet = -facet;
    float upright = dot(facet, ${UPRIGHT});
    float across = dot(facet, ${ACROSS});
    cut = smoothstep(0.935, 0.965, max(abs(upright), across));
    // All of it lies in the plane of the cut, also where the mesh does not quite.
    facet = across > abs(upright) ? ${ACROSS} : sign(upright) * ${UPRIGHT};
  }
  if (cut > 0.0) {
    worn = mix(worn, vec3(0.86 + 0.28 * mottle), cut);
    lift *= 1.0 - cut;
  }
  diffuseColor.rgb *= worn;
  if (dry > 0.0) {
    // Lichen, wherever there is stone that the sun reaches.
    float stony = (1.0 - cut) * max(floorKind.x, 0.7 * steep) * smoothstep(-0.35, 0.3, outward.y) * dry
      * (1.0 - smoothstep(60.0, 140.0, rangeM));
    float disc = smoothstep(0.60, 0.66, 0.55 * specks + 0.45 * mottle);
    vec3 kindOf = mix(vec3(0.80, 0.42, 0.13), vec3(0.52, 0.62, 0.50), smoothstep(0.46, 0.56, mottle));
    diffuseColor.rgb = mix(diffuseColor.rgb, kindOf * (0.5 + 0.9 * specks), 0.62 * disc * stony);
  }
  // What the ground is made of shows through whatever lies on it, so one gives way to the other
  // stone by stone and never along a line.
  float mat1 = mottle;
  float bury = clamp(lift * 34.0, 0.0, 1.0);
  if (outward.y > 0.62) {
    mat1 = texture2D(coastRelief, at.xz * 0.0137).b * 0.62 + mottle * 0.38;
    float below = smoothstep(1.4, 4.5, -at.y);
    // Damp ground is green: low down, and where it lies flat. What drains is bare and red.
    float damp = (1.0 - smoothstep(3.0, 13.0, at.y)) * smoothstep(0.90, 0.99, outward.y);
    float felt = smoothstep(0.30, 0.95, mat1 + 0.12 * floorKind.z + 0.22 * damp + 0.35 * (0.5 - bury)) * level;
    float rust = smoothstep(0.72, 0.22, mat1 + 0.18 * damp + 0.25 * (bury - 0.5)) * level;
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.66, 0.76, 0.52), 0.8 * felt * dry);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.92, 0.72, 0.62), 0.5 * rust * dry);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.50, 0.66, 0.44), 0.8 * felt * below);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.95, 0.66, 0.84), 0.5 * rust * below);
  }
  // The rest of it needs air.
  if (dry > 0.0 && outward.y > 0.5) {
    // A dark living crust holds loose ground together. It starts down between the grains.
    float held = smoothstep(0.42, 0.78, 0.6 * mat1 + 0.4 * mottle + 0.5 * (0.45 - bury))
      * smoothstep(0.62, 0.9, outward.y) * dry * (1.0 - 0.8 * floorKind.z);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.66, 0.54, 0.56), 0.7 * held);
    // Under a stand of plants the ground has taken on their colour, so that it still shows as one
    // from much further off than any of them is drawn.
    if (cover.rgb != vec3(0.0)) {
      float open = level * dry * smoothstep(0.1, 0.3, vColor.g);
      float stand = 0.5 + 0.5 * sin(at.x * 0.23 + 2.2 * sin(at.z * 0.13 + 1.0) + 0.1 * at.z);
      float away = smoothstep(16.0, 60.0, rangeM);
      float body = 0.55 + 0.9 * specks;
      float grass = cover.r * smoothstep(0.30, 0.52, 0.5 * cover.r + 0.6 * specks) * (1.0 - smoothstep(0.6, 0.85, floorKind.z));
      vec3 straw = mix(vec3(0.60, 0.50, 0.32), vec3(0.58, 0.28, 0.27), stand);
      diffuseColor.rgb = mix(diffuseColor.rgb, straw * body, grass * open * mix(0.42, 0.72, away));
      float cool = cover.g * smoothstep(0.30, 0.52, 0.5 * cover.g + 0.6 * specks) * (1.0 - smoothstep(0.6, 0.85, floorKind.z));
      vec3 mist = mix(vec3(0.36, 0.47, 0.41), vec3(0.42, 0.37, 0.50), stand);
      diffuseColor.rgb = mix(diffuseColor.rgb, mist * body, cool * open * mix(0.42, 0.72, away));
      float crop = cover.b * smoothstep(0.42, 0.56, specks) * max(floorKind.x, 0.25);
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.60, 0.17, 0.14), vec3(0.74, 0.42, 0.14), stand) * body,
        crop * dry * smoothstep(0.5, 0.8, outward.y) * mix(0.3, 0.7, away));
    }
    // Where the same way was walked again and again, nothing holds on to it. In a cave under it the
    // map says the same, but there is no sky.
    float trod = ${wornAt('at.xz', 'rangeM')};
    if (trod > 0.0) {
      trod = smoothstep(0.17, 0.66, trod + 0.26 * (specks - 0.5) + 0.42 * (mottle - 0.5) + 0.14 * (bury - 0.5))
        * smoothstep(0.15, 0.4, vColor.a) * dry;
      // Earth is pressed smooth and pale. Rock is only rubbed clean.
      float hard = 1.0 - 0.55 * floorKind.x * (1.0 - floorKind.y);
      float tone = dot(vColor.rgb, vec3(0.3, 0.59, 0.11));
      vec3 earth = mix(vColor.rgb, tone * vec3(1.16, 1.0, 0.82), 0.7) * (2.3 + 0.6 * specks);
      // Along its edge, where what grew there was trodden in, it is dark.
      diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 - 0.7 * trod * (1.0 - trod)), earth, trod * trod * hard);
      lift = lift * (1.0 - 0.7 * trod) - 0.035 * trod * hard;
    }
  }
`;

/** Turns the surface by how far each speck of it stands out. */
export const landNormal = `
  #include <normal_fragment_maps>
  vec3 up = normal * mat3(viewMatrix);
  vec3 p = seaPosition;
  float stone = steep;
  if (closeUp > 0.0) {
    vec2 rise = vec2(dFdx(lift), dFdy(lift)) * closeUp;
    vec3 across = dFdx(-vViewPosition), down = dFdy(-vViewPosition);
    vec3 r1 = cross(down, normal), r2 = cross(normal, across);
    float area = dot(across, r1) * faceDirection;
    vec3 turn = sign(area) * (rise.x * r1 + rise.y * r2);
    normal = normalize(abs(area) * normal - turn);
  }
  if (cut > 0.0) {
    normal = normalize(mix(normal, mat3(viewMatrix) * facet, cut));
    // It shines a little towards the sky behind it, as glass does.
    float graze = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
    totalEmissiveRadiance += cut * dry * wetSheen * vec3(0.9, 0.62, 0.56) * (0.015 + 0.3 * pow(graze, 5.0));
  }
  vec4 grain = wetness > 0.0 ? texture2D(coastRelief, p.xz * 0.64) : vec4(0.5);
`;
export const landUniforms =
  'uniform sampler2D cliffMap, gravelMap, coverMap, wornMap;\nuniform vec4 coverFrame;\nvarying vec4 floorKind;\n';
