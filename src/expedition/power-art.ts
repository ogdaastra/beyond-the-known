import { svg } from './el';

/** A picture of a machine that is a gauge as well. */
export interface Drawing<State> {
  readonly node: SVGSVGElement;
  readonly show: (state: State) => void;
}

/** What a panel gets of the sun: what is left of the light after each thing on its way. */
export interface Light {
  /** Where the sun is, in radians along its way over: 0 as it rises, and half a turn as it sets. */
  readonly along: number;
  /** Shares of the light. Each is what is still there of the one before. */
  readonly sun: number;
  readonly cloud: number;
  readonly water: number;
  /** Metres of water over it. */
  readonly depth: number;
}

const WIDE = 460;
const HIGH = 330;
const paper = (...children: Node[]) =>
  svg('svg', { viewBox: `0 0 ${String(WIDE)} ${String(HIGH)}`, class: 'power-art' }, ...children);
const points = (all: readonly (readonly [number, number])[]) =>
  all.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const within = (value: number) => Math.max(0, Math.min(1, value));

// ---------------------------------------------------------------------------------- Sunlight

const COLUMNS = 8;
const ROWS = 3;
const RAYS = COLUMNS * ROWS;
/** Which ray gives up first: spread over the whole panel, and in no order that can be seen. */
const rank = (ray: number) => (ray * 7 + 3) % RAYS;

/** A place on the panel, which leans back: `u` goes along it and `v` down it, from 0 to 1. */
const onPanel = (u: number, v: number): [number, number] => [
  WIDE / 2 + (u - 0.5) * mix(292, 344, v),
  mix(214, 296, v),
];

/**
 * Every ray that sets out from the sun is meant for one cell. Some are held up by cloud and some
 * by water, and the cells that light up are the ones that a ray gets to.
 */
export function sunDrawing(): Drawing<Light> {
  const sun = svg('g', { class: 'sun' }, svg('circle', { r: 17 }), svg('circle', { r: 11 }));
  const arc = svg('path', { class: 'arc' });
  const ground = svg('path', { class: 'ground' });
  const sea = svg('path', { class: 'sea' });
  const swell = svg('path', { class: 'swell' });
  const cloud = svg('path', {
    class: 'cloud',
    d: 'M-62 14a15 15 0 0 1 4-29 25 25 0 0 1 45-13 19 19 0 0 1 32 9 17 17 0 0 1 32 9 12.500 12.500 0 0 1 0 24Z',
  });
  const rays = Array.from({ length: RAYS }, () => svg('line', { class: 'ray' }));
  const cells = Array.from({ length: RAYS }, (_, i) => {
    const column = i % COLUMNS;
    const row = Math.floor(i / COLUMNS);
    // The two leaves stand a little apart.
    const from = 0.012 + column * 0.12 + (column >= COLUMNS / 2 ? 0.024 : 0);
    const [u, v] = [from + 0.106, row / ROWS];
    const low = v + 0.28;
    return svg('polygon', {
      class: 'cell',
      points: points([
        onPanel(from, v + 0.03),
        onPanel(u, v + 0.03),
        onPanel(u, low),
        onPanel(from, low),
      ]),
    });
  });
  const leaf = (from: number, to: number) =>
    svg('polygon', {
      class: 'frame',
      points: points([
        onPanel(from, -0.02),
        onPanel(to, -0.02),
        onPanel(to, 1.02),
        onPanel(from, 1.02),
      ]),
    });
  const node = paper(
    arc,
    sea,
    swell,
    sun,
    svg('g', { class: 'rays' }, ...rays),
    cloud,
    ground,
    svg('path', { class: 'post', d: 'M224 296h12v28h-12Z' }),
    svg('path', { class: 'box', d: 'M214 303h32v15h-32Z' }),
    leaf(0, 0.488),
    leaf(0.512, 1),
    ...cells,
  );

  const show = ({ along, sun: up, cloud: past, water, depth }: Light) => {
    // Deeper water stands higher over the panel.
    const surface = depth > 0 ? 186 - 74 * (1 - Math.exp(-depth / 9)) : 202;
    const [across, over] = [178, surface - 26];
    const [x, y] = [WIDE / 2 - across * Math.cos(along), surface - over * Math.sin(along)];
    const [left, right] = [WIDE / 2 - across, WIDE / 2 + across].map(String);
    arc.setAttribute(
      'd',
      `M${left} ${String(surface)}A${String(across)} ${String(over)} 0 0 1 ${right} ${String(surface)}`,
    );
    sun.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
    sun.style.opacity = String(y < surface + 4 ? 1 : 0);
    ground.setAttribute('d', depth > 0 ? 'M20 324H440' : 'M20 202H52M408 202H440M20 324H440');
    const top = `M0 ${String(surface)}${'q14.375-7 28.750 0t28.750 0'.repeat(8)}`;
    swell.setAttribute('d', depth > 0 ? top : '');
    sea.setAttribute('d', depth > 0 ? `${top}V${String(HIGH)}H0Z` : '');
    const lost = 1 - past;
    cloud.style.opacity = String(up > 0 && lost > 0.03 ? Math.min(0.95, 0.3 + lost * 1.2) : 0);
    cloud.setAttribute(
      'transform',
      `translate(${mix(x, WIDE / 2, 0.42).toFixed(1)} ${mix(y, 214, 0.42).toFixed(1)})`,
    );
    // How many rays there still are after each of them.
    const [out, below, down] = [up, up * past, up * past * water].map((v) => v * RAYS) as [
      number,
      number,
      number,
    ];
    for (const [i, ray] of rays.entries()) {
      const at = rank(i);
      const [tx, ty] = onPanel(
        0.065 + (i % COLUMNS) * 0.12 + (i % COLUMNS >= COLUMNS / 2 ? 0.024 : 0),
        (Math.floor(i / COLUMNS) + 0.15) / ROWS,
      );
      const lit = within(down - at);
      const wet = (surface - y) / (ty - y || 1);
      // The water takes them one after the other, on the way down.
      const far =
        lit > 0
          ? 1
          : at < below
            ? mix(1, wet, within((at - down) / Math.max(1, below - down)))
            : 0.42;
      ray.setAttribute('x1', mix(x, tx, 0.06).toFixed(1));
      ray.setAttribute('y1', mix(y, ty, 0.06).toFixed(1));
      ray.setAttribute('x2', mix(x, tx, far).toFixed(1));
      ray.setAttribute('y2', mix(y, ty, far).toFixed(1));
      ray.style.opacity = String(at < out ? (lit > 0 ? 0.35 + 0.65 * lit : 0.3) : 0);
      cells[i]?.style.setProperty('--on', lit.toFixed(2));
    }
  };
  return { node, show };
}

// ------------------------------------------------------------------- What runs day and night

const TICKS = 48;
/** A ring of marks round something that turns, lit as far as it is worked. */
function marks(x: number, y: number, radius: number) {
  const all = Array.from({ length: TICKS }, (_, i) => {
    const turn = (i / TICKS) * Math.PI * 2 - Math.PI / 2;
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    return svg('line', {
      class: 'mark',
      ...{ x1: x + c * radius, y1: y + s * radius },
      ...{ x2: x + c * (radius + 9), y2: y + s * (radius + 9) },
    });
  });
  return {
    all,
    show: (share: number) => {
      for (const [i, mark] of all.entries())
        mark.style.setProperty('--on', within(share * TICKS - i).toFixed(2));
    },
  };
}

/** Its blades from the front, turning as they do outside, and the flow that turns them. */
export function wheelDrawing(): Drawing<number> {
  const [x, y] = [WIDE / 2, 146];
  const ring = marks(x, y, 124);
  const blade = (turn: number) =>
    svg(
      'g',
      { transform: `rotate(${String(turn)})` },
      svg('path', {
        class: 'blade',
        d: 'M-7-14C-22-46-25-82-17-112Q0-120 13-111C17-80 14-44 7-14Z',
      }),
      svg('path', { class: 'shine', d: 'M-7-14C-22-46-25-82-17-112L-7-115C-13-82-9-44-2-14Z' }),
      svg('path', {
        class: 'tip',
        d: 'M-18.500-104-17-112Q0-120 13-111L13.500-103Q-2-110-18.500-104Z',
      }),
    );
  const streams = [
    [34, 58],
    [78, -40],
    [118, 26],
    [168, -30],
    [212, 44],
    [258, -52],
  ].map(([at = 0, bend = 0], i) => {
    const line = svg('path', {
      class: 'stream',
      d: `M-20 ${String(at)}C120 ${String(at + bend * 0.5)} 200 ${String(at - bend * 0.5)} 480 ${String(at)}`,
    });
    line.style.setProperty('--late', `${String(i * -0.83)}s`);
    return line;
  });
  const node = paper(
    ...streams,
    svg('path', { class: 'ground', d: 'M20 324H440' }),
    svg('path', { class: 'post', d: 'M223 160h14l5 164h-24Z' }),
    svg('path', { class: 'box', d: 'M213 280h34v22h-34Z' }),
    ...ring.all,
    svg(
      'g',
      { transform: `translate(${String(x)} ${String(y)})` },
      svg('g', { class: 'rotor' }, blade(0), blade(120), blade(240)),
      svg('circle', { class: 'tip', r: 19 }),
      svg('circle', { class: 'nose', r: 9 }),
    ),
  );
  return { node, show: ring.show };
}

/** The drum over its vent, cut open, with the heat standing as high in it as it gets. */
export function heatDrawing(): Drawing<number> {
  const [top, foot] = [122, 278];
  const heat = svg('rect', { class: 'heat', x: 158, width: 144, y: top, height: foot - top });
  const waves = [184, 207, 230, 253, 276].map((x, i) => {
    const wave = svg('path', {
      class: 'wave',
      d: `M${String(x)} 74q-9-12 0-24t0-24t0-24`,
    });
    wave.style.setProperty('--late', `${String(i * -1.3)}s`);
    return wave;
  });
  const bubbles = [
    [176, 5],
    [204, 7],
    [232, 5.5],
    [258, 7.5],
    [284, 4.5],
  ].map(([x = 0, r = 0], i) => {
    const bubble = svg('circle', { class: 'bubble', cx: x, cy: foot - 6, r });
    bubble.style.setProperty('--late', `${String(i * -1.7)}s`);
    return bubble;
  });
  const node = paper(
    ...waves,
    svg('path', {
      class: 'rock',
      d: 'M0 330V298L62 293 104 300 132 283H206L218 306H242L256 283H328L362 299 410 291 460 298V330Z',
    }),
    svg('path', { class: 'heat', d: 'M204 283H258L244 308H216Z' }),
    svg('path', { class: 'crust', d: 'M104 298 132 285H200L214 307M246 307 260 285H328L360 297' }),
    ...[0, 1, 2, 3, 4, 5, 6].map((i) =>
      svg('rect', { class: 'fin', x: 175 + i * 17, y: 78, width: 8, height: 34, rx: 2 }),
    ),
    svg('path', { class: 'tip', d: 'M166 108H294L306 122H154Z' }),
    svg('path', { class: 'shell', d: 'M146 122H314L326 284H134Z' }),
    svg('path', { class: 'hollow', d: 'M158 130H302V278H158Z' }),
    heat,
    ...bubbles,
    ...[0, 1, 2, 3, 4].map((i) =>
      svg('path', {
        class: 'rib',
        d: `M${String(145 - i * 2.4)} ${String(140 + i * 30)}h13M${String(302)} ${String(140 + i * 30)}h${String(13 + i * 2.4)}`,
      }),
    ),
  );
  return {
    node,
    show: (share) => {
      const high = (foot - top - 8) * within(share);
      heat.setAttribute('y', String(foot - high));
      heat.setAttribute('height', String(high));
    },
  };
}

/** The drop in its cage of leaves, and the light that goes across from one to the others. */
export function dropDrawing(): Drawing<number> {
  const [x, y] = [WIDE / 2, 158];
  const reach = [-66, -33, 0, 33, 66];
  const beams = reach.flatMap((turn) =>
    [-9, 0, 9].map((aside) => {
      const a = ((turn * 1.35 + aside) * Math.PI) / 180;
      const far = 78 + Math.abs(turn) * 0.45;
      return svg('line', {
        class: 'beam',
        ...{ x1: x + Math.sin(a) * 40, y1: y - Math.cos(a) * 46 },
        ...{ x2: x + Math.sin(a) * far, y2: y - Math.cos(a) * far },
      });
    }),
  );
  const leaves = reach.map((turn) =>
    svg(
      'g',
      { transform: `rotate(${String(turn)} ${String(x)} 286)` },
      svg('path', { class: 'leaf', d: 'M230 286C196 238 190 120 230 30 270 120 264 238 230 286Z' }),
      ...[0, 1, 2, 3, 4].map((i) => {
        const [low, high] = [226 - i * 34, 200 - i * 34];
        const half = (at: number) => 24 * Math.sin((Math.PI * (286 - at)) / 256) ** 0.7;
        return svg('polygon', {
          class: 'cell',
          points: points([
            [x - half(high), high],
            [x + half(high), high],
            [x + half(low), low],
            [x - half(low), low],
          ]),
        });
      }),
    ),
  );
  const cells = leaves.flatMap((leaf) => [...leaf.querySelectorAll<SVGElement>('.cell')]);
  const node = paper(
    svg('path', { class: 'ground', d: 'M20 324H440' }),
    ...[leaves[0], leaves[4], leaves[1], leaves[3], leaves[2]].flatMap((leaf) => leaf ?? []),
    ...beams,
    svg('path', {
      class: 'drop',
      d: 'M230 98C250 130 262 148 262 168A32 32 0 0 1 198 168C198 148 210 130 230 98Z',
    }),
    svg('path', {
      class: 'spark',
      d: 'M226 122C214 142 208 156 209 168A21 21 0 0 0 216 183C213 162 216 146 226 122Z',
    }),
    svg('path', { class: 'post', d: 'M222 262h16v62h-16Z' }),
    svg('path', { class: 'nose', d: 'M204 256H256L246 280H214Z' }),
    svg('path', { class: 'box', d: 'M214 296h32v16h-32Z' }),
  );
  return {
    node,
    show: (share) => {
      for (const [i, cell] of cells.entries())
        cell.style.setProperty('--on', within(share * 5 - (i % 5)).toFixed(2));
    },
  };
}

// ---------------------------------------------------------------------------------- Storage

/** How full the cells are, and how quickly it comes and goes, from 0 to 1. */
export interface Store {
  readonly full: number;
  readonly made: number;
  readonly used: number;
}

/** The rack as it stands in the room, with every cell as full as the home is. */
export function rackDrawing(): Drawing<Store> {
  const [top, foot] = [96, 262];
  const fills: SVGRectElement[] = [];
  const racks = [0, 1, 2, 3].map((i) => {
    const x = 116 + i * 59;
    const fill = svg('rect', { class: 'fill', x: x + 13, width: 25, y: top, height: foot - top });
    fills.push(fill);
    return svg(
      'g',
      {},
      svg('path', { class: 'grip', d: `M${String(x + 13)} 66v-15h25v15` }),
      svg('rect', { class: 'cap', x: x + 14, y: 62, width: 23, height: 12, rx: 2 }),
      svg('rect', { class: 'shell', x, y: 72, width: 51, height: 208, rx: 8 }),
      svg('rect', {
        class: 'hollow',
        ...{ x: x + 11, y: top - 2, width: 29, height: foot - top + 4, rx: 4 },
      }),
      fill,
      ...[1, 2, 3, 4, 5].map((n) =>
        svg('line', {
          class: 'step',
          ...{ x1: x + 11, x2: x + 40 },
          ...{ y1: mix(foot, top, n / 6), y2: mix(foot, top, n / 6) },
        }),
      ),
    );
  });
  const comes = svg('path', {
    class: 'lead in',
    d: 'M0 178H70Q84 178 84 192V278Q84 292 98 292H108',
  });
  const goes = svg('path', {
    class: 'lead out',
    d: 'M352 292H362Q376 292 376 278V192Q376 178 390 178H460',
  });
  const node = paper(
    comes,
    goes,
    ...racks,
    svg('rect', { class: 'frame', x: 102, y: 278, width: 256, height: 28, rx: 6 }),
    svg('path', { class: 'ground', d: 'M20 312H440' }),
  );
  /** Seconds that a dash takes to its next place. Charge that does not move has none. */
  const flow = (lead: SVGPathElement, share: number) => {
    lead.toggleAttribute('data-runs', share > 0);
    const pace = `${mix(2.6, 0.45, Math.sqrt(within(share))).toFixed(1)}s`;
    if (lead.style.getPropertyValue('--pace') !== pace) lead.style.setProperty('--pace', pace);
  };
  return {
    node,
    show: ({ full, made, used }) => {
      const high = (foot - top) * within(full);
      for (const fill of fills) {
        fill.setAttribute('y', (foot - high).toFixed(1));
        fill.setAttribute('height', high.toFixed(1));
      }
      flow(comes, made);
      flow(goes, used);
    },
  };
}
