/**
 * What the people who were here before built with: dark stone, cut and laid in courses, and a warm
 * metal let into it. The two have nothing in common, so that anybody can tell them apart at
 * a glance. `vColor.a` says which is which (`made` in src/world/city/mason.ts).
 *
 * Goes in place of the normal map, and leaves `up`, `p`, `stone`, `rangeM` and `grain` for the rain.
 */
export const dressed = `
  #include <normal_fragment_maps>
  vec3 up = normal * mat3(viewMatrix);
  vec3 p = seaPosition;
  float stone = 1.0;
  float rangeM = length(vViewPosition);
  float closeUp = 1.0 - smoothstep(7.0, 34.0, rangeM);
  vec4 grain = vec4(0.5);
  {
    #ifdef USE_COLOR_ALPHA
      float kind = vColor.a;
    #else
      float kind = 0.6;
    #endif
    // Each face is measured along itself, in metres, so nothing on it is ever stretched.
    bool lies = abs(up.y) > 0.7;
    bool sideways = abs(up.x) > abs(up.z) * 1.04;
    vec2 q = lies ? p.xz : vec2(sideways ? p.z : p.x, p.y);
    float px = max(max(fwidth(q.x), fwidth(q.y)), 0.0005);
    vec4 broad = texture2D(coastRelief, q * 0.031);
    vec4 fine = texture2D(coastRelief, q * 0.83);
    grain = fine;
    float wall = float(!lies);
    float sea = smoothstep(0.5, -1.5, p.y);

    if (kind < 0.3) {
      // Metal. Smooth, a little darker where it has aged, and green where water sits on it.
      diffuseColor.rgb *= 0.86 + 0.3 * broad.b;
      float run = texture2D(coastRelief, vec2(q.x * 0.31, q.y * mix(0.31, 0.045, wall))).b;
      float green = smoothstep(0.44, 0.86, run) * mix(0.4, 0.6, sea);
      float bright = dot(diffuseColor.rgb, vec3(0.4));
      diffuseColor.rgb = mix(diffuseColor.rgb, bright * vec3(0.62, 1.18, 1.02), green);
      float graze = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
      totalEmissiveRadiance += diffuseColor.rgb * wetSheen * (1.0 - green) * (0.12 + 1.1 * graze * graze * graze) * (1.0 - sea);
    } else {
      // Stone. An even grain, so faint that it is only there for somebody who stands close.
      diffuseColor.rgb *= 0.94 + 0.12 * broad.b;
      if (fineRelief && closeUp > 0.0) {
        vec4 grit = texture2D(coastRelief, q * 3.7);
        diffuseColor.rgb *= 1.0 + closeUp * (0.16 * (fine.b - 0.5) + 0.2 * (grit.b - 0.5));
        vec3 rough = lies ? vec3(grit.r - 0.5, 0.0, grit.g - 0.5)
          : sideways ? vec3(0.0, grit.g - 0.5, grit.r - 0.5) : vec3(grit.r - 0.5, grit.g - 0.5, 0.0);
        normal = normalize(normal + mat3(viewMatrix) * (rough - up * dot(up, rough)) * 0.22 * closeUp);
      }
      if (kind > 0.8) {
        // Too big for one block. Courses of three heights, and no joint above another.
        float turn = q.y / 4.2;
        float third = fract(turn);
        vec2 bed = third < 0.4 ? vec2(0.0, 0.4) : third < 0.7 ? vec2(0.4, 0.3) : vec2(0.7, 0.3);
        float row = floor(turn) * 3.0 + (third < 0.4 ? 0.0 : third < 0.7 ? 1.0 : 2.0);
        float rowRoll = fract(sin(row * 12.9898) * 43758.5453);
        float wide = 2.5 + 1.3 * rowRoll;
        float along = q.x / wide + rowRoll * 7.0;
        float roll = fract(sin(row * 78.233 + floor(along) * 37.719) * 43758.5453);
        float near = fract(along);
        float down = (third - bed.x) * 4.2, over = (bed.x + bed.y - third) * 4.2;
        float gap = min(min(down, over), min(near, 1.0 - near) * wide);
        float shown = 1.0 - smoothstep(0.25, 1.1, px);
        diffuseColor.rgb *= 1.0 + shown * 0.3 * (roll - 0.5);
        // A joint is two fingers wide. Far off it gives way to a thinner and thinner tone.
        float half_ = 0.022;
        float joint = (1.0 - smoothstep(half_, half_ + max(px * 1.4, 0.012), gap)) * min(1.0, half_ * 2.2 / px);
        diffuseColor.rgb *= 1.0 - 0.62 * joint;
        // The upper edge of a block catches the light, and the lower one is where rain hangs.
        diffuseColor.rgb *= 1.0 + 0.22 * shown * (smoothstep(0.1, 0.03, over) * (1.0 - joint));
        float wept = texture2D(coastRelief, vec2(q.x * 0.37, row * 0.31)).b;
        diffuseColor.rgb *= 1.0 - 0.3 * shown * smoothstep(0.5, 0.75, wept) * smoothstep(0.0, 1.0, down) * (1.0 - sea);
      }
      // Something thin and green settles on whatever faces up under water, as deep as daylight goes.
      float settled = sea * smoothstep(-110.0, -30.0, p.y) * smoothstep(0.35, 0.95, up.y) * smoothstep(0.3, 0.62, broad.b);
      float tide = wall * smoothstep(2.4, 0.4, p.y + 1.1 * (broad.b - 0.5)) * smoothstep(-1.5, 0.2, p.y);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.78, 1.06, 0.62), 0.75 * settled);
      diffuseColor.rgb *= 1.0 - 0.45 * tide;
    }
  }
`;
