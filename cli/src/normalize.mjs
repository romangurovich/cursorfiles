// Content normalization shared by the CLI, the build and the browser checker.
// Pure code with no Node or browser APIs, so every side hashes identical bytes.
//
// Rules (keep in sync with docs/HASHING.md):
//   1. Drop a leading UTF-8 byte order mark (EF BB BF).
//   2. Turn every CRLF (0D 0A) into LF (0A).
// Nothing else changes: whitespace, trailing newlines and encoding stay as they are.

/**
 * @param {Uint8Array} bytes
 * @returns {Uint8Array}
 */
export function normalizeBytes(bytes) {
  let start = 0;
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    start = 3;
  }
  const out = new Uint8Array(bytes.length - start);
  let j = 0;
  for (let i = start; i < bytes.length; i++) {
    if (bytes[i] === 0x0d && bytes[i + 1] === 0x0a) continue;
    out[j++] = bytes[i];
  }
  return out.subarray(0, j);
}

export const SHA256_PATTERN = /^[0-9a-f]{64}$/;
