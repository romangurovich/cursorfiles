#!/usr/bin/env node
// Print the normalized SHA-256 of each file, the value advisories use to identify it.
// Usage: npm run hash -- path/to/SKILL.md [more files]
import { hashFile } from '../cli/src/hash.mjs';

const files = process.argv.slice(2);
if (files.length === 0) {
  console.error('Usage: npm run hash -- <file> [file ...]');
  process.exit(2);
}
for (const f of files) console.log(`${await hashFile(f)}  ${f}`);
