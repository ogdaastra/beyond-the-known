// Two bearings for swimmers entering from the basin. The west face
// has a split, level crown. The thinner eastern face tapers all the
// way to the tip, with a shorter spur on its outside shoulder.
export function entranceRelief(x: number, z: number) {
  if (z > -146 || z < -192 || x < -96 || x > -38) return 0;
  function face(u: number, v: number, w: number, d: number, top: number, flat: number) {
    const t = Math.min(1, Math.max(0, (Math.hypot(u / w, v / d) - flat) / (1 - flat)));
    return top * (1 - t * t * (3 - 2 * t));
  }
  const west = z + 160;
  const east = z + 178;
  return (
    Math.max(
      face(x + 82 - 0.32 * west, west, 7, 12, 25, 0.37),
      face(x + 74 - 0.32 * west, west + 2, 4.5, 9, 23, 0.26),
    ) +
    Math.max(
      face(x + 46 + 0.25 * east, east, 7, 13, 37, 0.04),
      face(x + 41 + 0.25 * east, east - 4, 3, 8, 19, 0.08),
    )
  );
}
