const table = Uint32Array.from({ length: 256 }, (_, i) => {
  let sum = i << 24;
  for (let bit = 0; bit < 8; bit++) sum = sum & 0x80000000 ? (sum << 1) ^ 0x04c11db7 : sum << 1;
  return sum;
});
function checksum(bytes: Uint8Array): number {
  let sum = 0;
  for (const byte of bytes) sum = (sum << 8) ^ (table[(sum >>> 24) ^ byte] ?? 0);
  return sum >>> 0;
}

/** Packets on one page. A page has room for 255 pieces of 255 bytes, and a packet is 1275 at most. */
const PAGE = 50;
const [FIRST, LAST] = [2, 4];

function page(packets: readonly Uint8Array[], kind: number, end: number, number: number) {
  // Each packet is as many full pieces as it takes, and one that is not full.
  const pieces = packets.flatMap(({ length }) => [
    ...Array<number>(Math.floor(length / 255)).fill(255),
    length % 255,
  ]);
  const head = 27 + pieces.length;
  const size = packets.reduce((sum, { length }) => sum + length, head);
  const bytes = new Uint8Array(size);
  const view = new DataView(bytes.buffer);
  bytes.set(new TextEncoder().encode('OggS'));
  bytes[5] = kind;
  view.setBigUint64(6, BigInt(end), true);
  view.setUint32(14, 1, true);
  view.setUint32(18, number, true);
  bytes[26] = pieces.length;
  bytes.set(pieces, 27);
  let at = head;
  for (const packet of packets) {
    bytes.set(packet, at);
    at += packet.length;
  }
  view.setUint32(22, checksum(bytes), true);
  return bytes;
}

export interface Packet {
  readonly bytes: Uint8Array;
  /** Frames in it, at the 48000 a second that Opus always counts with. */
  readonly frames: number;
}

/** Puts the packets of an Opus encoder into a file that any browser can read. */
export function oggOf(head: Uint8Array, packets: readonly Packet[], frames: number): Blob {
  const text = new TextEncoder();
  // Who made it, and no remarks.
  const tags = new Uint8Array(16 + 3);
  tags.set(text.encode('OpusTags'));
  new DataView(tags.buffer).setUint32(8, 3, true);
  tags.set(text.encode('btk'), 12);
  // The encoder needs a run-up, which is cut off again when it is played.
  const runUp = new DataView(head.buffer, head.byteOffset).getUint16(10, true);
  const pages = [page([head], FIRST, 0, 0), page([tags], 0, 0, 1)];
  let end = 0;
  for (let i = 0; i < packets.length; i += PAGE) {
    const some = packets.slice(i, i + PAGE);
    end += some.reduce((sum, packet) => sum + packet.frames, 0);
    const last = i + PAGE >= packets.length;
    const bytes = some.map((packet) => packet.bytes);
    const until = last ? Math.min(end, runUp + frames) : end;
    pages.push(page(bytes, last ? LAST : 0, until, pages.length));
  }
  return new Blob(pages, { type: 'audio/ogg' });
}
