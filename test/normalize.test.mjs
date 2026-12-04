import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hashBytes } from '../cli/src/hash.mjs';
import { normalizeBytes } from '../cli/src/normalize.mjs';

const bytes = (s) => new TextEncoder().encode(s);

test('drops a leading byte order mark only', () => {
  assert.deepEqual(normalizeBytes(new Uint8Array([0xef, 0xbb, 0xbf, 0x61])), bytes('a'));
  assert.deepEqual(normalizeBytes(new Uint8Array([0x61, 0xef, 0xbb, 0xbf])), new Uint8Array([0x61, 0xef, 0xbb, 0xbf]));
});

test('turns CRLF into LF and keeps lone CR and trailing whitespace', () => {
  assert.deepEqual(normalizeBytes(bytes('a\r\nb\r\n')), bytes('a\nb\n'));
  assert.deepEqual(normalizeBytes(bytes('a\rb  \n')), bytes('a\rb  \n'));
});

test('copies with different line endings and a BOM hash the same', () => {
  const unix = hashBytes(bytes('line one\nline two\n'));
  const windows = hashBytes(new Uint8Array([0xef, 0xbb, 0xbf, ...bytes('line one\r\nline two\r\n')]));
  assert.equal(unix, windows);
  assert.notEqual(unix, hashBytes(bytes('line one\nline two')));
});

test('hash is lowercase hex SHA-256 of the normalized bytes', () => {
  // SHA-256("abc")
  assert.equal(hashBytes(bytes('abc')), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});
