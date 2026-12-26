import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseContent, type ContentFile } from '../../src/core';
import { listFiles, repoRoot } from '../validators/fs-utils';

const US_SPELLING_RULES: readonly { pattern: RegExp; hint: string }[] = [
  { pattern: /\btoward\b/i, hint: 'use British English "towards"' },
  { pattern: /\bmeters?\b/i, hint: 'use British English "metre(s)"' },
  { pattern: /\bkilometers?\b/i, hint: 'use British English "kilometre(s)"' },
  { pattern: /\bcolors?\b|\bcolored\b/i, hint: 'use British English "colour(ed)"' },
  { pattern: /\bcenters?\b/i, hint: 'use British English "centre(s)"' },
  { pattern: /\btravelers?\b/i, hint: 'use British English "traveller(s)"' },
  { pattern: /\bstabiliz(?:e|ed|ing)\b/i, hint: 'use British English "stabilis-"' },
  { pattern: /\bharmoniz(?:e|ed|ing)\b/i, hint: 'use British English "harmonis-"' },
  { pattern: /\brecontextualiz(?:e|ed|ing)\b/i, hint: 'use British English "recontextualis-"' },
];

function loadMainBundle() {
  const files: ContentFile[] = listFiles('content', (p) => p.endsWith('.json')).map((path) => ({
    path,
    data: JSON.parse(readFileSync(join(repoRoot, path), 'utf8')) as unknown,
  }));
  return parseContent(files, 'main').bundle;
}

/** What the kit was called before, and what it is called now. */
const RETIRED_NAMES = Object.entries({
  'PDAs?': 'the jotter',
  '[Ff]abricators?': 'a bodger',
  '[Hh]abitats?': 'a home, and the brickie that builds it',
  'Atlas(es)?': 'the Navvy',
  'M(antis|ANTIS)(es)?': 'the Manta',
  '[Bb]lueprints?': 'working it out, or worked out',
  '[Rr]ebreathers?': 'the chalk lung',
  '[Pp]ower cells?': 'a dry cell',
  '[Cc]opper wire': 'fuse wire',
  // `kit.habitats` and `.fabricator-menu` are for the code.
}).map(([name, hint]) => ({ pattern: new RegExp(`(?<![-.\\w])(${name})(?![-\\w])`), hint }));
const COMMENTS = /\/\*[\s\S]*?\*\/|(?<=^|\s)\/\/.*$/gm;
/** What only somebody with the code reads. */
const FAILURES = /new Error\([^)]*\)/g;
const QUOTED = /'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`/g;
/** `veh_atlas`, `habitat-door` and `blueprint:recovered` are for the code. Anything else is words. */
const isWords = (text: string) => /\s/.test(text) || /^[A-Z]/.test(text);

describe('player-facing journal text conventions', () => {
  it('uses British English across all player-facing discovery and insight texts', () => {
    const bundle = loadMainBundle();
    const texts: { id: string; field: string; text: string }[] = [];

    for (const d of bundle.discoveries) {
      texts.push({ id: d.id, field: 'title', text: d.title });
      texts.push({ id: d.id, field: 'observation', text: d.observation });
    }
    for (const ins of bundle.insights) {
      texts.push({ id: ins.id, field: 'title', text: ins.title });
      texts.push({ id: ins.id, field: 'statement', text: ins.statement });
      for (const recon of ins.recontextualizes) {
        texts.push({
          id: `${ins.id}->${recon.discovery}`,
          field: 'annotation',
          text: recon.annotation,
        });
      }
    }

    for (const entry of texts) {
      for (const rule of US_SPELLING_RULES) {
        expect(rule.pattern.test(entry.text), `${entry.id}.${entry.field}: ${rule.hint}`).toBe(
          false,
        );
      }
    }
  });

  it('keeps discovery observations concise, punctuated and free of meta-game jargon', () => {
    const bundle = loadMainBundle();
    for (const d of bundle.discoveries) {
      expect(
        d.observation.trim().endsWith('.'),
        `${d.id} observation should end with a full stop`,
      ).toBe(true);
      expect(
        d.observation.length,
        `${d.id} observation stays scannable in the journal`,
      ).toBeLessThanOrEqual(340);
      expect(
        /\b(puzzle|quest|xp|npc|unlock|tutorial)\b/i.test(d.observation),
        `${d.id} avoids meta-game jargon`,
      ).toBe(false);
    }
  });

  it('keeps discovery observations neutral and free of conclusions or exposition', () => {
    const CONCLUSIVE_RULES: readonly { pattern: RegExp; hint: string }[] = [
      { pattern: /\bproves?\b/i, hint: 'avoid concluding "proves"; describe observable evidence' },
      { pattern: /\bmeans?\s+that\b/i, hint: 'avoid stating what evidence means in observations' },
      { pattern: /\bmust\s+have\s+been\b/i, hint: 'avoid speculative conclusions' },
      {
        pattern: /\b(built|designed|engineered|made)\s+to\b/i,
        hint: 'avoid stating purpose in observations',
      },
      { pattern: /\bin\s+order\s+to\b/i, hint: 'avoid explaining intent in observations' },
      { pattern: /\b(clearly|obviously|undoubtedly)\b/i, hint: 'avoid editorial adverbs' },
      { pattern: /\bancient\s+builders?\b/i, hint: 'do not name builders in raw observations' },
    ];
    const bundle = loadMainBundle();
    for (const d of bundle.discoveries) {
      for (const rule of CONCLUSIVE_RULES) {
        expect(rule.pattern.test(d.observation), `${d.id}: ${rule.hint}`).toBe(false);
      }
    }
  });

  it('calls the kit by its own names everywhere', () => {
    const texts: { path: string; text: string }[] = [];
    for (const path of listFiles('content', (p) => p.endsWith('.json')))
      JSON.parse(readFileSync(join(repoRoot, path), 'utf8'), (_key, value: unknown) => {
        if (typeof value === 'string') texts.push({ path, text: value });
        return value;
      });
    for (const path of listFiles('src', (p) => p.endsWith('.ts') && !p.endsWith('.test.ts'))) {
      const code = readFileSync(join(repoRoot, path), 'utf8')
        .replace(COMMENTS, '')
        .replace(FAILURES, '');
      for (const [quoted] of code.matchAll(QUOTED)) texts.push({ path, text: quoted.slice(1, -1) });
    }
    const wrong = texts
      .filter(({ text }) => isWords(text))
      .flatMap(({ path, text }) =>
        RETIRED_NAMES.filter(({ pattern }) => pattern.test(text)).map(
          ({ hint }) => `${path}: "${text}" should say ${hint}`,
        ),
      );
    expect(wrong).toEqual([]);
  });
});
