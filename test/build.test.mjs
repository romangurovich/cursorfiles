import assert from 'node:assert/strict';
import { cp, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from '../scripts/build.mjs';

const fixtures = fileURLToPath(new URL('./fixtures/advisories', import.meta.url));
const config = { siteName: 'cursorfiles', siteUrl: 'https://cursorfiles.com', repoUrl: 'https://github.com/example/cursorfiles', disclosureDays: 30 };
let out;
const read = (p) => readFile(join(out, p), 'utf8');

before(async () => {
  out = await mkdtemp(join(tmpdir(), 'cf-build-'));
  await build({ advisoriesDir: fixtures, outDir: out, example: true, config });
});

test('writes the index with hashes, newest first', async () => {
  const index = JSON.parse(await read('api/v1/index.json'));
  assert.equal(index.format, 1);
  assert.equal(index.example, true);
  assert.deepEqual(index.advisories.map((a) => a.id), ['CFA-2026-0002', 'CFA-2026-0001']);
  assert.deepEqual(index.advisories[0].fixed_sha256, ['5a0f073e9c6a5df75e226a8c8ea5360b4bbf85ce6d4c90d7dada434766b8c472']);
});

test('writes per-hash and per-advisory JSON', async () => {
  const byHash = JSON.parse(await read('api/v1/sha256/dd4eadbc547b28e06f193c172484ce5ce2fbc7d26d70e7ec5c581b3f5cb48ff9.json'));
  assert.equal(byHash.advisories[0].id, 'CFA-2026-0001');
  const osv = JSON.parse(await read('api/v1/advisories/CFA-2026-0001.json'));
  assert.equal(osv.affected[0].package.ecosystem, 'AgentConfig');
});

test('every page carries the disclaimer, the example banner and a CSP', async () => {
  for (const p of ['index.html', 'check/index.html', 'about/index.html', 'api/index.html', 'report/index.html', 'advisories/CFA-2026-0001/index.html']) {
    const html = await read(p);
    assert.match(html, /Not affiliated with Anysphere or Cursor/, p);
    assert.match(html, /Preview build with example data/, p);
    assert.match(html, /Content-Security-Policy/, p);
  }
});

test('advisory pages escape hostile text', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'cf-hostile-'));
  await cp(fixtures, dir, { recursive: true });
  const file = join(dir, '2026', 'CFA-2026-0001.json');
  const a = JSON.parse(await readFile(file, 'utf8'));
  a.summary = 'EXAMPLE <script>alert(1)</script>';
  a.database_specific.evidence[0].quote = '<img src=x onerror=alert(1)>';
  await writeFile(file, JSON.stringify(a));
  const hostileOut = await mkdtemp(join(tmpdir(), 'cf-hostile-out-'));
  await build({ advisoriesDir: dir, outDir: hostileOut, example: true, config });
  const html = await readFile(join(hostileOut, 'advisories/CFA-2026-0001/index.html'), 'utf8');
  assert.doesNotMatch(html, /<script>alert/);
  assert.doesNotMatch(html, /<img src=x/);
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
  const index = await readFile(join(hostileOut, 'index.html'), 'utf8');
  assert.doesNotMatch(index, /<script>alert/);
});

test('the RSS feed lists advisories', async () => {
  const feed = await read('feed.xml');
  assert.match(feed, /<guid isPermaLink="false">CFA-2026-0001<\/guid>/);
});

test('the build refuses invalid advisories', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'cf-invalid-'));
  await cp(fixtures, dir, { recursive: true });
  await writeFile(join(dir, '2026', 'CFA-2026-0001.json'), '{}');
  await assert.rejects(build({ advisoriesDir: dir, outDir: join(dir, 'out'), config }), /Advisories are invalid/);
});

test('a production build refuses example advisories', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'cf-prod-'));
  await assert.rejects(build({ advisoriesDir: fixtures, outDir: dir, config }), /Example advisories cannot be published/);
});

test('the browser checker shares the CLI normalization code', async () => {
  const shipped = await read('assets/normalize.mjs');
  const source = await readFile(new URL('../cli/src/normalize.mjs', import.meta.url), 'utf8');
  assert.equal(shipped, source);
});
