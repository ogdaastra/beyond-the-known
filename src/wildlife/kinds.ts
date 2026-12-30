import type { Hide } from './skin';

/**
 * Every kind of animal used to have a shader of its own. They are among the longest in the game, and
 * all of that but the way it moves and a line or two of its pattern is the same for each. The
 * driver works for about a second on each while the game loads. So kinds share a shader now, which
 * holds what is particular to each of them and is told which one it is drawing.
 */

/** Most kinds in one shader. */
const MOST = 16;

/** A function, a value or anything else that is declared outside of functions. */
interface Part {
  readonly name: string;
  readonly text: string;
}

const bare = (code: string) => code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');

/** Take a piece of shader apart into what it declares. */
export function parts(code: string): Part[] {
  const text = bare(code);
  const found: Part[] = [];
  let deep = 0;
  let from = 0;
  for (let i = 0; i < text.length; i++) {
    const at = text[i];
    if (at === '{' || at === '(') deep++;
    else if (at === '}' || at === ')') deep--;
    if (deep || !(at === ';' || at === '}')) continue;
    const one = text.slice(from, i + 1).trim();
    from = i + 1;
    if (one === ';') continue;
    // Several values in one line are taken one by one, because others may have only some of them.
    const [, type, names = ''] = /^(float|int|vec\d)\s+([\w\s]+,[\w\s,]+);$/.exec(one) ?? [];
    for (const each of type ? names.split(',').map((name) => `${type} ${name.trim()};`) : [one])
      found.push({ name: /^[\w\s]*?(\w+)\s*(?:[(=,;[])/.exec(each)?.[1] ?? '', text: each });
  }
  return found;
}

const swap = (code: string, names: ReadonlyMap<string, string>) =>
  names.size ? code.replace(/\b[a-zA-Z_]\w*\b/g, (word) => names.get(word) ?? word) : code;

/** All that a kind gives to a shader that it shares. */
interface Kind {
  readonly name: string;
  readonly head: readonly Part[];
  readonly normal: string;
  readonly position: string;
  readonly tone: string;
  readonly shine: string;
  /** What it tells the compiler, which goes for all of the shader. */
  readonly orders: string;
}

/** The numbers that a kind passes on from its vertices share one place, which has room for four. */
const ROOM = ['x', 'y', 'z', 'w'];
const SIZE: Readonly<Record<string, number>> = { float: 1, vec2: 2, vec3: 3, vec4: 4 };

/** What a kind would put into a shared shader, or null for one that needs a shader to itself. */
export function share({ name, frame, uniforms }: Hide): Kind | null {
  const { head, normal, position, shared = '', shine = '', tone = '', relief } = frame;
  if (relief || uniforms || /^\s*#/m.test(head + normal + position + shared + shine)) return null;
  const own = new Map<string, string>();
  let taken = 0;
  const rest: Part[] = [];
  for (const part of parts(head)) {
    const [, how, type = '', names = ''] =
      /^(attribute|varying|uniform)\s+(\w+)\s+([^;]*);$/.exec(part.text) ?? [];
    if (!how) {
      rest.push(part);
      continue;
    }
    const each = names.split(',').map((one) => one.trim());
    if (how === 'attribute') {
      // More of them would have to be looked up for all the others too.
      if (type !== 'vec3' || each.some((one) => one !== 'live' && one !== 'move')) return null;
      continue;
    }
    const size = SIZE[type];
    if (how === 'uniform' || !size) return null;
    for (const one of each) {
      if (taken + size > ROOM.length) return null;
      own.set(one, `skinOwn.${ROOM.slice(taken, (taken += size)).join('')}`);
    }
  }
  const orders = (tone.match(/^\s*#.*$/gm) ?? []).join('\n').trim();
  const colour = bare(tone.replace(/^\s*#.*$/gm, ''));
  // The fragment part may only name what comes from the vertices.
  const passed = parts(shared).every(({ text }) =>
    /^varying\s+\w+\s+([^;]*);$/
      .exec(text)?.[1]
      ?.split(',')
      .every((one) => own.has(one.trim())),
  );
  if (!passed) return null;
  // The two stand in blocks of their own, so nothing goes from one to the other.
  for (const [, made = ''] of colour.matchAll(/\b(?:float|int|bool|[iu]?vec\d|mat\d)\s+(\w+)/g))
    if (new RegExp(`\\b${made}\\b`).test(shine)) return null;
  return {
    name,
    head: rest,
    ...{ normal: swap(bare(normal), own), position: swap(bare(position), own) },
    ...{ tone: swap(colour, own), orders, shine: swap(bare(shine), own) },
  };
}

/** Kinds whose shaders are one and the same. */
export class Company {
  private readonly kinds: Kind[] = [];
  /** Set once the shader has been built. It can take in no more kinds then. */
  private code: ReturnType<Company['write']> | null = null;

  constructor(readonly name: string) {}

  /** Its number in this company, or -1 if there is no more room. */
  take(kind: Kind): number {
    const known = this.kinds.findIndex(({ name }) => name === kind.name);
    if (known >= 0) return known;
    return this.code || this.kinds.length >= MOST ? -1 : this.kinds.push(kind) - 1;
  }

  get shader() {
    return (this.code ??= this.write());
  }

  private write() {
    const heads: string[] = [];
    const known = new Map<string, string>();
    const moves: string[] = [];
    const tones: string[] = [];
    const shines: string[] = [];
    this.kinds.forEach((kind, i) => {
      // Many share the same helpers. What only has the same name gets another.
      const names = new Map<string, string>();
      for (const { name, text } of kind.head)
        if ((known.get(name) ?? text) !== text) names.set(name, `${name}${String(i)}`);
      for (const { name, text } of kind.head) {
        const mine = names.get(name) ?? name;
        const now = swap(text, names);
        if (known.get(mine) === now) continue;
        known.set(mine, now);
        heads.push(now);
      }
      moves.push(/* glsl */ `void skinMove${String(i)}(inout vec3 objectNormal, inout vec3 transformed) {
        ${swap(kind.normal, names)}
        vec3 skinFacing = objectNormal;
        ${swap(kind.position, names)}
        objectNormal = skinFacing;
      }`);
      if (kind.tone.trim()) tones.push(`if (skinKind == ${String(i)}) {${kind.tone}\n}`);
      if (kind.shine.trim()) shines.push(`if (skinKind == ${String(i)}) {${kind.shine}\n}`);
    });
    return {
      head: [
        'attribute vec3 live, move;',
        'uniform int skinKind;',
        'varying vec4 skinOwn;',
        ...heads,
        ...moves,
      ].join('\n'),
      move: `switch (skinKind) {
        ${this.kinds.map((_, i) => `case ${String(i)}: skinMove${String(i)}(objectNormal, skinMoved); break;`).join('\n')}
      }`,
      tone: `\n${this.kinds[0]?.orders ?? ''}\n${tones.join(' else ')}`,
      shine: shines.join(' else '),
    };
  }
}

const companies = new Map<string, Company[]>();

/** Finds a kind its place among those that it can share a shader with. */
export function join(kind: Kind, like: string): { company: Company; index: number } {
  const set = kind.orders ? `${like}-${kind.orders.replace(/\W+/g, '-')}` : like;
  let all = companies.get(set);
  if (!all) companies.set(set, (all = []));
  for (const company of all) {
    const index = company.take(kind);
    if (index >= 0) return { company, index };
  }
  const company = new Company(`${set}-${String(all.length)}`);
  all.push(company);
  return { company, index: company.take(kind) };
}
