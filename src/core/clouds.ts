/**
 * Soft clouds in the round, from 0 to 1, as a function of a shader. Finds, vents and whatever shines
 * by itself all have the same ones.
 *
 * They lie between the eight corners of a cube, and next to one another those differ in one number
 * each. So all eight are rolled at once, which a driver builds in two thirds of the time.
 */
export const cloudsAs = (name: string): string => /* glsl */ `
  float ${name}(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    vec3 a = fract(i * 0.3183099 + vec3(0.71, 0.113, 0.419)) * 17.0;
    vec3 b = fract((i + 1.0) * 0.3183099 + vec3(0.71, 0.113, 0.419)) * 17.0;
    vec4 x = vec4(a.x, b.x, a.x, b.x), y = vec4(a.yy, b.yy);
    vec4 near = fract(x * y * a.z * (x + y + a.z)), far = fract(x * y * b.z * (x + y + b.z));
    vec4 rows = mix(vec4(near.xz, far.xz), vec4(near.yw, far.yw), f.x);
    vec2 sides = mix(rows.xz, rows.yw, f.y);
    return mix(sides.x, sides.y, f.z);
  }
`;
