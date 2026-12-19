// Emit input for the offline pipeline. No application imports or runtime registration.
const stone = '#56616a',
  edge = '#b6b9aa',
  joint = '#233040',
  lip = '#b78962',
  shade = '#3d4956';
type Point = [number, number];
function cut(outline: Point[], depth: number, tint = stone, centre = 0, side = false) {
  return { outline, depth, tint, centre, side };
}
type Part = ReturnType<typeof cut>;
function band(width: number, bottom: number, top: number, depth: number, tint: string, x = 0) {
  const a = x - width / 2,
    b = x + width / 2;
  return cut(
    [
      [a, bottom],
      [b, bottom],
      [b, top],
      [a, top],
    ],
    depth,
    tint,
  );
}

// Flush inlays on both faces. The relief fits inside the piece's bounding box.
function relief(outline: Point[], depth: number, tint: string) {
  return [-1, 1].map((sign) => cut(outline, 0.04, tint, sign * (depth / 2 + 0.02)));
}
function pillar(height: number, near: boolean): Part[] {
  const h = height;
  const crown: Point[] = [
    [-0.42, 0.5],
    [0.42, 0.5],
    [0.42, h - 0.63],
    [0.19, h - 0.31],
    [0.11, h - 0.31],
    [0.11, h - 1.34],
    [-0.04, h - 1.49],
    [-0.04, h],
    [-0.24, h],
    [-0.42, h - 0.22],
  ];
  if (!near) return [band(1, 0, 0.5, 1, shade), cut(crown, 0.78)];
  return [
    cut(
      [
        [-0.5, 0],
        [0.5, 0],
        [0.5, 0.22],
        [0.42, 0.36],
        [-0.42, 0.36],
        [-0.5, 0.28],
      ],
      1,
      shade,
    ),
    band(0.74, 0.36, 0.44, 0.68, joint),
    band(0.86, 0.44, 0.5, 0.86, lip),
    cut(crown, 0.78),
    ...relief(
      [
        [-0.34, 0.5],
        [-0.24, 0.5],
        [-0.24, h - 0.55],
        [-0.34, h - 0.69],
      ],
      0.78,
      edge,
    ),
    ...relief(
      [
        [0.03, 0.5],
        [0.09, 0.5],
        [0.09, h - 1.62],
        [0.03, h - 1.68],
      ],
      0.78,
      joint,
    ),
    ...relief(
      [
        [0.17, h - 1.16],
        [0.36, h - 0.97],
        [0.36, h - 0.86],
        [0.17, h - 1.05],
      ],
      0.78,
      lip,
    ),
  ];
}

function slab(depth: number, near: boolean): Part[] {
  if (!near)
    return [
      cut(
        [
          [-1.7, 0],
          [1.7, 0],
          [2, 0.26],
          [2, 0.5],
          [-2, 0.5],
          [-2, 0.26],
        ],
        depth,
      ),
    ];
  return [
    cut(
      [
        [-1.7, 0],
        [1.7, 0],
        [1.92, 0.2],
        [-1.92, 0.2],
      ],
      depth - 0.16,
      shade,
    ),
    band(3.6, 0.2, 0.26, depth - 0.28, joint),
    band(3.84, 0.26, 0.3, depth - 0.12, lip),
    cut(
      [
        [-1.9, 0.3],
        [1.9, 0.3],
        [2, 0.4],
        [2, 0.5],
        [-2, 0.5],
        [-2, 0.4],
      ],
      depth,
    ),
  ];
}

function arch(width: number, h: number, opening: number, spring: number, near: boolean): Part[] {
  const a = width / 2,
    b = opening / 2;
  // The offset apex is retained at distance. There is no sill across the opening.
  const outline: Point[] = [
    [-a, 0],
    [-b, 0],
    [-b, spring],
    [-0.24, h - 0.58],
    [0.14, h - 0.58],
    [b, spring + 0.25],
    [b, 0],
    [a, 0],
    [a, h - 0.48],
    [a - 0.55, h],
    [-a + 0.24, h],
    [-a, h - 0.22],
  ];
  if (!near) return [cut(outline, 1)];
  const parts = [cut(outline, 0.84)];
  for (const sign of [-1, 1]) {
    const x = sign * (a - 0.06),
      y = sign * (b + 0.06);
    parts.push(
      ...relief(
        [
          [x, 0],
          [y, 0],
          [y, 0.36],
          [x, 0.58],
        ],
        0.84,
        shade,
      ),
    );
    parts.push(
      ...relief(
        [
          [x, 0.65],
          [y, 0.43],
          [y, 0.5],
          [x, 0.72],
        ],
        0.84,
        lip,
      ),
    );
    parts.push(
      ...relief(
        [
          [y, 0.68],
          [y + sign * 0.1, 0.73],
          [y + sign * 0.1, spring + 0.02],
          [y, spring - 0.08],
        ],
        0.84,
        edge,
      ),
    );
    // A deep spine frames the opening obliquely and sets the 1 m overall depth.
    parts.push(
      ...[-1, 1].map((z) =>
        cut(
          [
            [x, 0.92],
            [x - sign * 0.12, 0.8],
            [x - sign * 0.12, h - 0.8],
            [x, h - 0.96],
          ],
          0.08,
          shade,
          z * 0.46,
        ),
      ),
    );
  }
  parts.push(
    ...relief(
      [
        [-b, spring + 0.12],
        [-0.24, h - 0.46],
        [0.14, h - 0.46],
        [b, spring + 0.37],
        [b, spring + 0.46],
        [0.14, h - 0.37],
        [-0.24, h - 0.37],
        [-b, spring + 0.21],
      ],
      0.84,
      lip,
    ),
  );
  parts.push(
    ...relief(
      [
        [-0.18, h - 0.3],
        [-0.04, h - 0.3],
        [-0.04, h],
        [-0.18, h],
      ],
      0.84,
      joint,
    ),
  );
  return parts;
}

function doorway(near: boolean): Part[] {
  // Deep shoulders and a narrow skylight above the lintel distinguish the human-scale frame.
  const outline: Point[] = [
    [-1.5, 0],
    [-0.75, 0],
    [-0.75, 2.25],
    [-0.47, 2.53],
    [0.55, 2.53],
    [0.75, 2.33],
    [0.75, 0],
    [1.5, 0],
    [1.5, 2.88],
    [0.96, 3.28],
    [0.15, 3.28],
    [0.15, 2.86],
    [-0.14, 2.86],
    [-0.14, 3.5],
    [-1.25, 3.5],
    [-1.5, 3.2],
  ];
  if (!near) return [cut(outline, 1, shade)];
  const parts = [cut(outline, 0.84, shade)];
  for (const sign of [-1, 1]) {
    const x = sign * 1.42,
      y = sign * 0.87;
    for (const z of [-0.46, 0.46]) {
      parts.push(
        cut(
          [
            [x, 0],
            [y, 0],
            [y, 1.93],
            [x, 2.46],
          ],
          0.08,
          stone,
          z,
        ),
      );
      parts.push(
        cut(
          [
            [x, 2.53],
            [y, 2],
            [y, 2.09],
            [x, 2.62],
          ],
          0.08,
          lip,
          z,
        ),
      );
    }
  }
  parts.push(
    ...relief(
      [
        [-0.75, 2.38],
        [-0.47, 2.66],
        [0.55, 2.66],
        [0.75, 2.46],
        [0.75, 2.57],
        [0.55, 2.77],
        [-0.47, 2.77],
        [-0.75, 2.49],
      ],
      0.84,
      edge,
    ),
  );
  return parts;
}

function stairs(near: boolean): Part[] {
  const profile: Point[] = [
    [-2, 0],
    [2, 0],
  ];
  const nosings: Part[] = [];
  for (let i = 10; i > 0; i--) {
    const y = i * 0.2,
      x = (i - 1) * 0.4 - 2;
    profile.push([x + 0.4, y], [x, y]);
    if (near) {
      // Inset the top of each riser so a stone edge can meet it without z-fighting.
      profile[profile.length - 1] = [x + 0.045, y];
      profile.push([x + 0.045, y - 0.04], [x, y - 0.04]);
      nosings.push(
        cut(
          [
            [x, y - 0.04],
            [x + 0.045, y - 0.04],
            [x + 0.045, y],
            [x, y],
          ],
          2,
          i === 10 ? lip : edge,
          0,
          true,
        ),
      );
    }
  }
  return [cut(profile, 2, stone, 0, true), ...nosings];
}

const pieces = [
  ['pillar-split', (near: boolean) => pillar(4, near)],
  ['pillar-spire', (near: boolean) => pillar(6, near)],
  ['slab-deck', (near: boolean) => slab(4, near)],
  ['slab-bridge', (near: boolean) => slab(2, near)],
  ['arch-bay', (near: boolean) => arch(4, 4, 2.5, 2.5, near)],
  ['arch-span', (near: boolean) => arch(8, 6, 6, 3.5, near)],
  ['doorway', doorway],
  ['stairs', stairs],
] as const;

export const kit = pieces.flatMap(([name, make]) =>
  [0, 1].map((lod) => ({ name: name + '-lod' + String(lod), parts: make(lod === 0) })),
);
if (process.argv[1]?.endsWith('/kit.ts')) console.info(JSON.stringify(kit));
