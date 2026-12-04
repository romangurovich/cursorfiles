import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { normalizeBytes } from './normalize.mjs';

/**
 * SHA-256 of a file's normalized contents, as lowercase hex.
 * @param {Uint8Array} bytes
 */
export function hashBytes(bytes) {
  return createHash('sha256').update(normalizeBytes(bytes)).digest('hex');
}

/** @param {string} path */
export async function hashFile(path) {
  return hashBytes(await readFile(path));
}
