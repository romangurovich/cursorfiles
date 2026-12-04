import { readFile } from 'node:fs/promises';
import { discoverHome, discoverRepo } from './discover.mjs';
import { hashFile } from './hash.mjs';

export const DEFAULT_INDEX = 'https://cursorfiles.com/api/v1/index.json';
export const SEVERITY_ORDER = ['low', 'medium', 'high', 'critical'];

/**
 * Load the advisory index from a URL or a local file.
 * The whole list is downloaded and matched locally, so no file hashes leave the machine.
 * @param {string} source
 */
export async function loadIndex(source = DEFAULT_INDEX) {
  let text;
  if (/^https?:\/\//.test(source)) {
    const res = await fetch(source, { headers: { accept: 'application/json' } });
    if (!res.ok) throw new Error(`Could not download the advisory index from ${source} (HTTP ${res.status})`);
    text = await res.text();
  } else {
    text = await readFile(source, 'utf8');
  }
  const index = JSON.parse(text);
  if (index?.format !== 1 || !Array.isArray(index.advisories)) {
    throw new Error(`${source} is not a cursorfiles advisory index`);
  }
  return index;
}

/**
 * @param {{ dir?: string, home?: boolean, homeDir?: string, index: any }} options
 */
export async function audit({ dir, home = false, homeDir, index }) {
  const files = [];
  if (dir) files.push(...(await discoverRepo(dir)));
  if (home) files.push(...(await discoverHome(homeDir)));

  const live = index.advisories.filter((a) => !a.withdrawn);
  const byHash = new Map();
  for (const a of live) {
    for (const h of a.sha256) {
      if (!byHash.has(h)) byHash.set(h, []);
      byHash.get(h).push(a);
    }
  }

  const results = [];
  for (const f of files) {
    if (f.tooLarge) {
      results.push({ file: f.display, sha256: null, skipped: 'larger than 1 MB', advisories: [] });
      continue;
    }
    const sha256 = await hashFile(f.path);
    results.push({ file: f.display, sha256, advisories: byHash.get(sha256) ?? [] });
  }
  return { results, example: index.example === true, generated: index.generated };
}

/** Highest severity among a file's advisories. */
export function topSeverity(advisories) {
  return advisories.reduce((best, a) => (SEVERITY_ORDER.indexOf(a.severity) > SEVERITY_ORDER.indexOf(best) ? a.severity : best), 'low');
}
