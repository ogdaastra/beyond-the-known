import type { Cut, Source } from './source';

/**
 * Gramophone records that the Internet Archive has had copied. Whoever plays on them is long dead,
 * and so is whoever wrote what they play. `folder` is the server and the folder, and only the
 * beginning of each file has to be downloaded.
 */
const record = (folder: string, name: string, author: string, cut: Cut): Source => ({
  page: `https://archive.org/details/${folder.split('/').pop() ?? ''}`,
  file: `https://${folder}/${encodeURIComponent(name)}.flac`,
  author,
  licence: 'Public domain',
  // Every tick of the needle is mended, which leaves the soft rustle under them.
  cuts: [{ ...cut, ticks: true }],
});

export const records: readonly Source[] = [
  record(
    'dn601309.us.archive.org/0/items/78_berceuse_herman-sandby-robert-gayler-godard_gbia0197122a',
    'Berceuse - HERMAN SANDBY - Robert Gayler',
    'Herman Sandby and Robert Gayler, 1915',
    // Up here there was nothing but the needle.
    { name: 'cello', at: [[1, 92]], above: 90, below: 3800, hiss: [1.5, 4.5], fade: [0.6, 4] },
  ),
  record(
    'ia601502.us.archive.org/17/items/78_12th-street-rag_rega-dance-orchestra-joe-green-euday-l-bowman_gbia0454222b',
    '12TH STREET RAG - REGA DANCE ORCHESTRA - Joe Green',
    'Rega Dance Orchestra, 1920',
    { name: 'rag', at: [[2.6, 101.3]], above: 90, below: 5200, hiss: [2.6, 5.2], fade: [0.4, 0.8] },
  ),
  record(
    'ia600800.us.archive.org/1/items/78_a-peruvian-triste-b-pan-american-waltz_carlos-valderrama_gbia0001886a',
    '(a) Peruvian Triste (b) Pan-American Waltz - Carlos Valderrama-restored',
    'Carlos Valderrama, 1920',
    { name: 'piano', at: [[0, 120.8]], above: 50, below: 5200, fade: [0.15, 3] },
  ),
  record(
    'dn601309.us.archive.org/0/items/78_danube-waves_boudini-brothers-ivanovici_gbia0395179b',
    'Danube Waves - Boudini Brothers - Ivanovici',
    'Boudini Brothers, 1922',
    { name: 'accordion', at: [[0.9, 100.9]], above: 90, below: 5200, fade: [0.4, 1.2] },
  ),
  record(
    'dn601309.us.archive.org/0/items/78_serenade_the-fleming-trio-fr-schubert-liszt_gbia0192164a',
    'Serenade - THE FLEMING TRIO - Fr. Schubert',
    'The Fleming Trio, 1918',
    { name: 'trio', at: [[1.6, 119]], above: 90, below: 5200, hiss: [1.6, 4.6], fade: [0.6, 2] },
  ),
];
