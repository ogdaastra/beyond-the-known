/**
 * What the land looks like close to. Its colours are baked into its corners a metre or so apart, and
 * this puts the stone, the gravel and the sand on top of them, laid on by where a place is.
 */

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
      near = mix(near, texture2D(map, at.xz * 0.5).rgb, over);
      float speck = dot(near, vec3(0.44));
      shown *= mix(1.0, 0.5 + 0.62 * speck * speck, closeUp);
      raised += 0.5 * speck * closeUp;
    }
    worn = mix(worn, shown, steep);
    lift = mix(lift, raised * 0.07, steep);
  }
  #endif
  diffuseColor.rgb *= worn;
  {
    // Something thin grows over most open ground, in patches.
    float mat1 = texture2D(coastRelief, at.xz * 0.0137).b * 0.62
      + texture2D(coastRelief, at.zx * 0.047 + 0.3).b * 0.38;
    float level = smoothstep(0.62, 0.9, outward.y) * floorKind.w;
    float above = smoothstep(1.3, 3.2, at.y), below = smoothstep(1.4, 4.5, -at.y);
    float felt = smoothstep(0.50, 0.62, mat1 + 0.12 * floorKind.z) * level;
    float rust = smoothstep(0.55, 0.42, mat1) * level;
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.66, 0.74, 0.50), 0.7 * felt * above);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.92, 0.70, 0.60), 0.45 * rust * above);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.50, 0.66, 0.44), 0.8 * felt * below);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.95, 0.62, 0.86), 0.55 * rust * below);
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
  vec4 grain = wetness > 0.0 ? texture2D(coastRelief, p.xz * 0.64) : vec4(0.5);
`;
export const landUniforms = 'uniform sampler2D cliffMap, gravelMap;\nvarying vec4 floorKind;\n';
