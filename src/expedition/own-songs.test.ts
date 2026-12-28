import { expect, it } from 'vitest';
import type { Song, SongEnd, SongSpeaker, SongStore } from '../contracts';
import { OwnSongs, titleOf } from './own-songs';
import { length, told } from './tape-page';
import { TAPE_NAMES, TAPES } from './tapes';

/** Keeps them for as long as the test goes on. */
class MemorySongs implements SongStore {
  private readonly held = new Map<string, readonly [Song, Blob]>();
  list(): Promise<Song[]> {
    return Promise.resolve([...this.held.values()].map(([song]) => song));
  }
  sound(id: string): Promise<Blob | undefined> {
    return Promise.resolve(this.held.get(id)?.[1]);
  }
  add(song: Song, sound: Blob): Promise<void> {
    this.held.set(song.id, [song, sound]);
    return Promise.resolve();
  }
  remove(id: string): Promise<void> {
    this.held.delete(id);
    return Promise.resolve();
  }
}

/** A machine that plays nothing, and can be told how a song came to its end. */
function machine() {
  const played: string[] = [];
  let over: ((how: SongEnd) => void) | null = null;
  const end = (how: SongEnd) => {
    const last = over;
    over = null;
    last?.(how);
  };
  const speaker: SongSpeaker = {
    measure: (file) => Promise.resolve(file.size ? { seconds: 60, level: 0.5 } : null),
    play: (song, _sound, _at, done) => {
      end('stopped');
      played.push(song.name);
      over = done;
    },
    stop: () => {
      end('stopped');
    },
  };
  return { speaker, played, end };
}
const file = (name: string, text = name) => new File([text], name, { type: 'audio/mpeg' });
const here = () => [0, 0, 0] as const;
const settled = () => new Promise((resolve) => setTimeout(resolve));

it('names a song after its file', () => {
  expect(titleOf('03 - Blue_Monday.mp3')).toBe('Blue Monday');
  expect(titleOf('03. Blue Monday.flac')).toBe('Blue Monday');
  expect(titleOf('99 Luftballons.m4a')).toBe('99 Luftballons');
  expect(titleOf('1979.mp3')).toBe('1979');
  expect(titleOf('.mp3')).toBe('.mp3');
});

it('keeps what it can play for the next time, and says what it cannot', async () => {
  const store = new MemorySongs();
  const songs = new OwnSongs(store, machine().speaker);
  const text = new File(['x'], 'list.txt', { type: 'text/plain' });
  const brought = await songs.add([file('a.mp3'), text, file('broken.mp3', ''), file('a.mp3')]);
  expect(brought.refused).toEqual(['list.txt', 'broken.mp3']);
  expect(told(brought)).toBe("Added 2 songs. This browser can't play 2 songs of these.");
  // The same file twice is one song.
  expect(songs.songs.map(({ name }) => name)).toEqual(['a']);

  const later = new OwnSongs(store, machine().speaker);
  await later.load();
  expect(later.songs).toEqual(songs.songs);
  await later.remove(later.songs[0] as Song);
  expect(await store.list()).toEqual([]);
});

it('stops adding when there is no room left', async () => {
  const store = new MemorySongs();
  store.add = () => Promise.reject(new Error('QuotaExceededError'));
  const songs = new OwnSongs(store, machine().speaker);
  const brought = await songs.add([file('a.mp3')]);
  expect(brought).toEqual({ added: [], refused: [], full: true });
  expect(songs.songs).toEqual([]);
});

it('goes on to the next song and round again, until somebody stops it', async () => {
  const { speaker, played, end } = machine();
  const songs = new OwnSongs(new MemorySongs(), speaker);
  await songs.add([file('a.mp3'), file('b.mp3')]);
  await songs.play(songs.songs[0] as Song, here);
  for (let i = 0; i < 2; i++) {
    end('ended');
    await settled();
  }
  expect(played).toEqual(['a', 'b', 'a']);
  // A tape was put on in its place.
  end('stopped');
  await settled();
  expect(songs.playing).toBeNull();
  expect(played).toHaveLength(3);

  // One that will not play is not tried for ever.
  await songs.play(songs.songs[1] as Song, here);
  end('failed');
  await settled();
  expect(songs.playing).toBeNull();
  expect(songs.failed?.name).toBe('b');
  expect(played).toHaveLength(4);
});

it('plays only the last of two that were asked for at once', async () => {
  const { speaker, played } = machine();
  const songs = new OwnSongs(new MemorySongs(), speaker);
  await songs.add([file('a.mp3'), file('b.mp3')]);
  const [a, b] = songs.songs as [Song, Song];
  await Promise.all([songs.play(a, here), songs.play(b, here)]);
  expect(played).toEqual(['b']);
  const late = songs.play(a, here);
  songs.stop();
  await late;
  expect(played).toEqual(['b']);
  expect(songs.playing).toBeNull();
});

it('has a name for every tape, and a length as on a sleeve', () => {
  expect(TAPE_NAMES).toHaveLength(TAPES.length);
  expect(length(98.7)).toBe('1:39');
  expect(length(119.7)).toBe('2:00');
});
