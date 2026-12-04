#!/usr/bin/env node
// Usage: node scripts/validate.mjs [advisories-dir]
import { readFile } from 'node:fs/promises';
import { validateDirectory } from '../src/lib/advisory.mjs';

const dir = process.argv[2] ?? 'advisories';
const config = JSON.parse(await readFile(new URL('../site.config.json', import.meta.url), 'utf8'));
const { count, problems } = await validateDirectory(dir, { disclosureDays: config.disclosureDays });

if (problems.length > 0) {
  for (const p of problems) console.error(`${p.file}: ${p.message}`);
  console.error(`\n${problems.length} problem(s) in ${count} advisory file(s).`);
  process.exit(1);
}
console.log(`${count} advisory file(s) valid.`);
