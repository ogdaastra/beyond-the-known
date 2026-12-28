/** Seconds between two drops on the same patch, by which time the rings of the first are gone. */
const BEAT = 0.85;
/** The clock starts over after so many seconds, before the shader runs out of fine steps. */
export const DROPS_ROUND = BEAT * 2400;
/** Metres along the line of sight past which a ring is smaller than a pixel or lost in the water. */
export const DROPS_SEEN = 24;

/**
 * Raindrops landing on the surface, for an eye under it. The surface is cut into patches, and each
 * patch gets one drop a beat at most, at a place and a moment of its own. So nothing is stored or
 * sent, and a pixel only ever has to ask about the few patches that it lies in.
 *
 * `rainSeen` returns the slope that the rings add in xy, and in z how much light they gather or lose.
 */
export const dropsBelow = `
  vec4 dice(vec3 p) {
    vec4 q = fract(p.xyzx * vec4(0.1031, 0.1030, 0.0973, 0.1099));
    q += dot(q, q.wzxy + 33.33);
    return fract((q.xxyz + q.yzzw) * q.zywx);
  }
  // One drop on a patch of this size: a dent, the ring that runs out of it, and a bubble left behind.
  vec3 dropOn(vec2 p, float size, float share, float clock, float blur) {
    vec2 tile = floor(p / size);
    float beat = clock / ${BEAT.toFixed(2)} + fract(sin(dot(tile, vec2(12.9898, 78.233))) * 43758.5453);
    float turn = floor(beat);
    vec4 roll = dice(vec3(tile, turn));
    if (roll.z > share) return vec3(0.0);
    float age = beat - turn;
    // The widest ring still fits inside the patch, wherever in it the drop came down.
    vec2 off = p - (tile + 0.5 + 0.40 * (roll.xy - 0.5)) * size;
    float r = length(off);
    float front = 0.29 * size * (1.0 - exp(-3.4 * age)) / (1.0 - exp(-3.4));
    float width = 0.012 * size + 0.005 + 0.010 * age;
    // Thinner than a pixel, it is drawn as wide as one and paler for it.
    float drawn = max(width, blur);
    float gone = (1.0 - age) * (1.0 - age) * width / drawn;
    float x = (r - front) / drawn;
    // A crest, and a fainter one that follows it.
    float crest = exp(-x * x) + 0.45 * exp(-(x + 2.6) * (x + 2.6)) * step(0.0, front - 2.0 * drawn);
    float lean = -x * exp(-x * x);
    vec3 made = vec3(off / max(r, 0.001) * lean * 0.85, crest - 0.6 * exp(-(x - 1.7) * (x - 1.7)) - 0.4 * exp(-(x + 1.4) * (x + 1.4) * 1.6)) * gone;
    // The dent hangs into the water for a moment, dark with a bright rim.
    float dent = max(0.016 + 0.012 * size, blur * 0.7);
    float hit = exp(-age * 9.0);
    float d = r / dent;
    made.z += hit * (1.1 * exp(-(d - 1.5) * (d - 1.5) * 5.0) - 0.9 * exp(-d * d));
    // About every second drop takes some air down with it, which lies against the surface.
    float bead = 0.0065 / max(0.0065, blur * 0.6);
    float b = length(off - (roll.zw - 0.5) * 0.05) / max(0.0065, blur * 0.6);
    made.z += step(0.5, roll.w) * bead * smoothstep(0.03, 0.09, age) * (1.0 - smoothstep(0.35, 0.7, age))
      * (1.3 * exp(-(b - 1.0) * (b - 1.0) * 6.0) - 0.3 * exp(-b * b * 2.0));
    return made;
  }
  vec3 rainSeen(vec2 p, float path, float steep, float clock, float amount, bool fine) {
    if (path > ${DROPS_SEEN.toFixed(1)}) return vec3(0.0);
    float blur = path * 0.0011 / max(steep, 0.25);
    // Harder rain is both more drops and larger ones.
    vec3 sum = dropOn(p, 0.95, amount * 0.8, clock, blur);
    sum += 0.85 * dropOn(mat2(0.80, 0.60, -0.60, 0.80) * p + 17.3, 0.62, 0.15 + 0.75 * amount, clock, blur);
    if (fine) sum += 0.7 * dropOn(mat2(0.28, 0.96, -0.96, 0.28) * p - 41.9, 0.37, 0.15 + 0.65 * amount, clock, blur);
    return sum * smoothstep(0.0, 0.15, amount) * (1.0 - smoothstep(9.0, ${DROPS_SEEN.toFixed(1)}, path));
  }`;
