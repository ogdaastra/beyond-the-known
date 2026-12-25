import { RoomsVoice, type Rooms, type WebAudio } from './audio';
import {
  SYSTEM_ORDER,
  audioCueId,
  discoveryId,
  puzzleId,
  type GameServices,
  type GameSystem,
  type Presence,
  type Vec3,
} from './contracts';
import {
  chimneys,
  draught,
  levels,
  mouth,
  sandfalls,
  within,
  type LevelId,
} from './world/sounding/plan';

const { abs, hypot, max, min } = Math;
const HERE = 'the_sounding';
/** Metres above and below the line between two rooms over which one becomes the other. */
const BLEND = 13;

/** How much of each room there is round this point. They add up to 1. */
export function shares([, y]: Vec3): Record<LevelId, number> {
  const now: Record<LevelId, number> = { fall: 0, wood: 0, kilns: 0, still: 0 };
  let left = 1;
  for (const { id, foot } of levels) {
    const above = min(1, max(0, (y - foot + BLEND) / (2 * BLEND)));
    now[id] = left * above;
    left -= now[id];
  }
  now.still += left;
  return now;
}

/** What each of them says of itself, once, to somebody who reads what they cannot hear. */
const words: Record<LevelId, string> = {
  fall: 'Sand hisses down out of the dark.',
  wood: 'High overhead, great stalks creak.',
  kilns: 'The rock mutters, and ticks with heat.',
  still: 'Nothing here makes a sound.',
};
/** Sounds with nobody behind them, and the least and most seconds between two of them. */
const chances: Record<LevelId, { cues: readonly string[]; rest: readonly [number, number] }> = {
  fall: { cues: ['sounding_slide'], rest: [16, 34] },
  wood: { cues: ['sounding_creak', 'sounding_creak', 'sounding_pops'], rest: [8, 20] },
  kilns: { cues: ['sounding_crack'], rest: [7, 19] },
  still: { cues: ['sounding_settle'], rest: [48, 110] },
};

/** Finds that are listened to, and what is heard in each of them. */
const heard: ReadonlyMap<string, string> = new Map([
  ['sounding_listening_horn', 'sounding_horn'],
  ['sounding_ear', 'sounding_ear'],
]);

/** What the rooms under the trench sound like to somebody in them. Only main uses it. */
export function soundingVoice(
  audio: WebAudio,
  { render, clock, bus, discovery, content }: GameServices,
  /** At the controls of something, with a hull between them and the water. */
  aboard: () => boolean,
): GameSystem[] {
  const still: Vec3 = [0, 0, 0];
  const eye = (): Vec3 => render.camera.position.toArray();
  const lead = (now: Record<LevelId, number>) =>
    levels.reduce((most, { id }) => (now[id] > now[most] ? id : most), levels[0].id);

  const rooms = new RoomsVoice((): Rooms => {
    const at = eye();
    const [x, y, z] = at;
    const quiet = {
      level: 0,
      sand: 0,
      fall: still,
      draw: 0,
      mouth: still,
      leaves: 0,
      heat: 0,
      room: null,
      words: null,
    };
    if (clock.paused || !within(at)) return quiet;
    const now = shares(at);
    let sand = 0.16;
    let fall = still;
    for (const { at: from, r } of sandfalls) {
      const [dx, dz] = [from[0] - x, from[2] - z];
      const away = hypot(dx, dz);
      const near = 1 / (1 + max(0, away - r) / 7) ** 1.3;
      if (near < sand) continue;
      sand = near;
      // It pours down from overhead. Close by it is on every side.
      const one = max(r, away);
      fall = [dx / one, 0.35 * min(1, away / r), dz / one];
    }
    const drawn = 1 / (1 + max(0, hypot(x - mouth.x, y + 345, z - mouth.z) - 12) / 16) ** 1.5;
    let hot = 0.22;
    for (const [cx, cz, r] of chimneys)
      hot = max(hot, 1 / (1 + max(0, hypot(x - cx, z - cz) - r) / 11));
    const room = lead(now);
    return {
      level: aboard() ? 0.5 : 1,
      sand: sand * now.fall,
      fall,
      draw: draught(clock.elapsed) * drawn,
      mouth: [mouth.x - x, -345 - y, mouth.z - z],
      leaves: now.wood,
      heat: hot * now.kilns,
      room,
      words: words[room],
    };
  });
  audio.attach(rooms);

  // The music is written for a room at a time. Down on the last floor there is one low note, until
  // somebody has answered what calls there.
  const answered = () => discovery.isRecorded(discoveryId('sounding_answer_bars'));
  audio.divide((places, at): readonly Presence[] => {
    const here = places.find(({ region }) => region === HERE);
    if (!here) return places;
    const now = shares(at);
    const full = answered();
    return [
      ...places.filter((each) => each !== here),
      ...levels.map(({ id, home }) => ({
        region: home as Presence['region'],
        weight: id === 'still' && full ? 0 : here.weight * now[id],
      })),
      {
        region: 'sounding_answered' as Presence['region'],
        weight: full ? here.weight * now.still : 0,
      },
    ];
  });

  let lookIn = 0;
  let next = 9;
  const off: (() => void)[] = [];
  return [
    {
      id: 'rooms-voice',
      order: SYSTEM_ORDER.audio + 5,
      init() {
        // What is heard at either of these is to be heard by itself.
        off.push(
          bus.on('puzzle:state-changed', ({ puzzle, state }) => {
            if (puzzle === puzzleId('puz_sounding_answer') && state === 'solved') audio.duck(32, 0);
          }),
          // Whoever is answered from close by is to hear that by itself too.
          bus.on('audio:cue', ({ cue }) => {
            if (cue === audioCueId('sounding_answer')) audio.duck(15, 0);
          }),
          bus.on('story:moment-experienced', ({ discovery: id }) => {
            const cue = heard.get(id);
            if (!cue) return;
            audio.duck(9, 0);
            bus.emit('audio:cue', {
              cue: audioCueId(cue),
              position: content.discovery(id)?.location?.position ?? null,
            });
          }),
        );
      },
      update(dt) {
        lookIn -= dt;
        if (lookIn <= 0) {
          lookIn = 0.15;
          rooms.update();
        }
        const at = eye();
        if (clock.paused || !within(at)) return;
        next -= dt;
        if (next > 0) return;
        const { cues, rest } = chances[lead(shares(at))];
        const [least, most] = rest;
        next = least + Math.random() * (most - least);
        const cue = cues[Math.floor(Math.random() * cues.length)];
        const turn = Math.random() * 2 * Math.PI;
        const far = 14 + 16 * Math.random();
        if (cue)
          bus.emit('audio:cue', {
            cue: audioCueId(cue),
            position: [
              at[0] + far * Math.sin(turn),
              at[1] + 9 * abs(Math.random() - 0.2),
              at[2] + far * Math.cos(turn),
            ],
          });
      },
      dispose() {
        for (const each of off.splice(0)) each();
      },
    },
  ];
}
