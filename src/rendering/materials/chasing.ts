import type { Filigree } from './filigree';

const bronze = 0xb86334,
  gold = 0xffc77b,
  enamel = 0x338d88,
  shadow = 0x091827,
  ivory = 0xd6efce,
  glass = 0xffdfaa;
const turn = Math.PI * 2;

export type Form = 'read' | 'listen' | 'witness';

/** Two polished faces. The narrow inner threads and central stone belong to
 * the reactive inlay, all the concentric bearings and ribs to the carving. */
export function chaseCarving(form: Form, frame: Filigree, light: Filigree) {
  const cy = form === 'listen' ? 1.13 : form === 'read' ? 0.62 : 1.2;
  for (const face of [-1, 1]) {
    const z = (d: number) => face * d;
    const radius = form === 'read' ? 0.123 : form === 'listen' ? 0.225 : 0.286;
    // Fluted cup, interrupted lip, then a small polished lens.
    frame.stud(0, cy, z(0.168), radius * 0.86, shadow, face);
    frame.arc(0, cy, z(0.196), radius, 0.032, bronze);
    frame.arc(0, cy, z(0.226), radius, 0.009, gold);
    frame.arc(0, cy, z(0.224), radius * 0.76, 0.018, enamel);
    for (let i = 0; i < 12; i++) {
      const t = (turn * i) / 12;
      const point = (r: number, d: number): [number, number, number] => [
        radius * r * Math.cos(t),
        cy + radius * r * Math.sin(t),
        z(d),
      ];
      frame.sweep([point(0.66, 0.236), point(0.89, 0.219)], 0.009, gold, 0.44);
      if (i % 3 !== 0) frame.arc(0, cy, z(0.218), radius * 1.09, 0.01, ivory, t - 0.2, t + 0.2);
    }
    const crest = 0.179 + 0.46 * radius;
    frame.arc(0, cy, z(crest), radius * 0.49, 0.017, gold);
    frame.stud(0, cy, z(crest), radius * 0.45, enamel, face);
    light.stud(0, cy, z(crest + radius * 0.21), radius * 0.23, glass, face);
    // A dark recessed plinth, an inlaid border and offset flutes down to stone.
    for (const sign of [-1, 1]) {
      const x = (v: number) => v * sign;
      for (let j = 0; j < 8; j++) {
        const u = 0.042 + j * 0.044,
          top = 0.31 - 0.21 * Math.pow(u / 0.37, 2);
        frame.sweep(
          [
            [x(u), top, z(0.27)],
            [x(u * 1.18), -0.07, z(0.28)],
          ],
          0.018,
          j % 3 === 0 ? enamel : shadow,
          0.56,
        );
        frame.sweep(
          [
            [x(u), top, z(0.285)],
            [x(u * 1.16), 0, z(0.289)],
          ],
          0.005,
          gold,
          0.35,
        );
      }
      frame.sweep(
        [
          [0, 0.309, z(0.28)],
          [x(0.19), 0.256, z(0.28)],
          [x(0.39), 0.089, z(0.28)],
        ],
        0.014,
        bronze,
      );
      if (form === 'listen') {
        // Tuned leaves fan away from the bearing like the lamellae of a shell.
        for (let i = 0; i < 13; i++) {
          const v = i / 12,
            t = (v - 0.5) * 1.84;
          const u = 0.49 + 0.16 * Math.cos(t) + 0.044 * Math.sin(i * 1.59);
          const endY = 1.15 + 0.59 * Math.sin(t);
          frame.sweep(
            [
              [x(0.21 * Math.cos(t)), cy + 0.21 * Math.sin(t), z(0.185)],
              [x(u * 0.65), cy + 0.38 * Math.sin(t), z(0.11)],
              [x(u), endY, z(0.147)],
            ],
            0.018,
            i % 3 === 0 ? ivory : bronze,
            0.29,
          );
          frame.stud(x(u), endY, z(0.149), 0.022, i % 3 === 0 ? gold : enamel, face);
        }
        for (const i of [0, 1]) {
          const h = 1.57 + i * 0.44,
            u = 0.12 + i * 0.22;
          frame.sweep(
            [
              [x(u * 0.79), 0.46, z(0.124)],
              [x(u + 0.325), 1.115, z(0.146)],
              [x(u + 0.178), h - 0.095, z(0.146)],
            ],
            0.016,
            shadow,
          );
          for (let j = 0; j < 9; j++) {
            const s = (j + 0.5) / 9;
            const px = u + 0.329 - 0.146 * s,
              py = 1.12 + (h - 1.22) * s;
            frame.sweep(
              [
                [x(px - 0.037), py, z(0.151)],
                [x(px + 0.03), py + 0.012, z(0.155)],
              ],
              0.009,
              j % 3 === 0 ? gold : enamel,
              0.6,
            );
          }
        }
      } else if (form === 'read') {
        const top = sign > 0 ? 1.61 : 1.86;
        // Successive fine leaves, with the dark spaces between the old strokes
        // carrying a branching pattern on both approach faces.
        for (let j = 0; j < 4; j++) {
          const d = j * 0.022;
          frame.sweep(
            [
              [x(0.105 + d), 0.72, z(0.156)],
              [x(0.105 + d), top - d * 1.3, z(0.155)],
              [x(0.505 - d), top - 0.113 - d, z(0.158)],
              [x(0.51 - d), 0.62, z(0.158)],
            ],
            0.008,
            j % 2 === 0 ? enamel : bronze,
          );
        }
        for (let j = 0; j < 6; j++) {
          const y = 0.776 + j * 0.145;
          const u = 0.15 + 0.14 + ((j + sign + 3) % 3) * 0.08;
          frame.stud(x(u), y, z(0.173), 0.026, gold, face);
          for (let k = 0; k < 3; k++) {
            const v = 0.18 + k * 0.067;
            frame.sweep(
              [
                [x(v), y + 0.016, z(0.157)],
                [x(v + 0.046), y + 0.069, z(0.16)],
                [x(v + 0.12), y + 0.069, z(0.156)],
              ],
              0.006,
              ivory,
              0.32,
            );
          }
        }
      } else {
        // Open, layered vanes leave two tall windows of daylight.
        for (let i = 0; i < 6; i++) {
          const u = 0.158 + i * 0.053;
          frame.sweep(
            [
              [x(u * 0.44), 0.54, z(0.147)],
              [x(0.28 + u), 1.18, z(0.185)],
              [x(u * 0.53), 1.66 + 0.053 * i, z(0.158)],
            ],
            0.015,
            i % 2 ? bronze : shadow,
            0.58,
          );
        }
        for (const dir of [-1, 1]) {
          for (let j = 0; j < 12; j++) {
            const f = (j + 0.5) / 12,
              y = 1.18 + f * (dir === 1 ? 0.811 : -0.672);
            const u = 0.744 - f * (dir === 1 ? 0.606 : 0.509);
            frame.sweep(
              [
                [x(u), y, z(0.173)],
                [x(u - 0.122 * (1 - f)), y - dir * 0.031, z(0.195)],
              ],
              0.012,
              j % 4 ? enamel : gold,
              0.3,
            );
          }
        }
      }
    }
  }
}
