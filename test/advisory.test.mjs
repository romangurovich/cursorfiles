import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { validateAdvisory, validateDirectory } from '../src/lib/advisory.mjs';

const FIXTURES = new URL('./fixtures/advisories/2026/', import.meta.url);
const load = async (name) => JSON.parse(await readFile(new URL(name, FIXTURES), 'utf8'));
const clone = (x) => structuredClone(x);
const HASH = 'a'.repeat(64);

test('example advisories are valid', async () => {
  assert.deepEqual(validateAdvisory(await load('CFA-2026-0001.json')), []);
  assert.deepEqual(validateAdvisory(await load('CFA-2026-0002.json')), []);
});

test('rejects a malformed id and hash', async () => {
  const a = clone(await load('CFA-2026-0001.json'));
  a.id = 'CFA-26-1';
  a.affected[0].database_specific.sha256 = ['ABC'];
  const errors = validateAdvisory(a);
  assert.ok(errors.some((e) => e.startsWith('id must')));
  assert.ok(errors.some((e) => e.includes('64 lowercase hex')));
});

test('evidence must point at an affected hash', async () => {
  const a = clone(await load('CFA-2026-0001.json'));
  a.database_specific.evidence[0].sha256 = HASH;
  assert.ok(validateAdvisory(a).some((e) => e.includes('evidence[0].sha256')));
});

test('rejects non-https locations and references', async () => {
  const a = clone(await load('CFA-2026-0001.json'));
  a.affected[0].database_specific.locations = ['javascript:alert(1)'];
  a.references = [{ type: 'WEB', url: 'http://example.com' }];
  const errors = validateAdvisory(a);
  assert.ok(errors.some((e) => e.includes('locations[0]')));
  assert.ok(errors.some((e) => e.includes('references[0]')));
});

test('fixed status needs a fixed hash', async () => {
  const a = clone(await load('CFA-2026-0002.json'));
  delete a.affected[0].database_specific.fixed_sha256;
  assert.ok(validateAdvisory(a).some((e) => e.includes('status "fixed"')));
});

test('enforces the 30-day window for unfixed accidental flaws', async () => {
  const a = clone(await load('CFA-2026-0002.json'));
  a.database_specific.status = 'unfixed';
  delete a.affected[0].database_specific.fixed_sha256;
  a.database_specific.timeline.notified = '2026-11-04';

  a.published = a.modified = '2026-12-03T00:00:00Z'; // day 29
  assert.ok(validateAdvisory(a).some((e) => e.includes('30 days')));

  a.published = a.modified = '2026-12-04T00:00:00Z'; // day 30
  assert.deepEqual(validateAdvisory(a), []);
});

test('early disclosure needs a recorded reason', async () => {
  const a = clone(await load('CFA-2026-0002.json'));
  a.database_specific.status = 'unfixed';
  delete a.affected[0].database_specific.fixed_sha256;
  a.database_specific.early_disclosure_reason = 'Exploited against users since 2026-11-15.';
  assert.deepEqual(validateAdvisory(a), []);
  a.database_specific.early_disclosure_reason = ' ';
  assert.ok(validateAdvisory(a).some((e) => e.includes('early_disclosure_reason')));
});

test('accidental flaws must record notification', async () => {
  const a = clone(await load('CFA-2026-0002.json'));
  a.database_specific.timeline.notified = null;
  assert.ok(validateAdvisory(a).some((e) => e.includes('timeline.notified')));
});

test('withdrawn advisories need a reason', async () => {
  const a = clone(await load('CFA-2026-0001.json'));
  a.withdrawn = '2026-11-10T00:00:00Z';
  assert.ok(validateAdvisory(a).some((e) => e.includes('withdrawn_reason')));
  a.database_specific.withdrawn_reason = 'The file was a test file published by the reporter.';
  assert.deepEqual(validateAdvisory(a), []);
});

test('directory checks file names, folders and duplicate ids', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'cf-adv-'));
  const a = await load('CFA-2026-0001.json');
  await mkdir(join(dir, '2026'));
  await mkdir(join(dir, '2025'));
  await writeFile(join(dir, '2026', 'CFA-2026-0001.json'), JSON.stringify(a));
  await writeFile(join(dir, '2026', 'wrong-name.json'), JSON.stringify(a));
  await writeFile(join(dir, '2025', 'CFA-2026-0001.json'), JSON.stringify(a));
  await writeFile(join(dir, '2026', 'broken.json'), '{ nope');
  const { problems } = await validateDirectory(dir);
  const messages = problems.map((p) => `${p.file}: ${p.message}`).join('\n');
  assert.match(messages, /wrong-name\.json: file name must be CFA-2026-0001\.json/);
  assert.match(messages, /2025.CFA-2026-0001\.json: file must sit in the 2026\/ folder/);
  assert.match(messages, /duplicate id/);
  assert.match(messages, /broken\.json: invalid JSON/);
});

test('an empty or missing directory is valid', async () => {
  const { count, problems } = await validateDirectory(join(tmpdir(), 'cf-does-not-exist'));
  assert.equal(count, 0);
  assert.deepEqual(problems, []);
});
