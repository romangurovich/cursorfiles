import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { cp, mkdir, mkdtemp, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { build } from '../scripts/build.mjs';
import { audit, loadIndex } from '../cli/src/audit.mjs';
import { discoverHome, discoverRepo, isConfigPath } from '../cli/src/discover.mjs';

const run = promisify(execFile);
const bin = fileURLToPath(new URL('../cli/bin/cursorfiles.mjs', import.meta.url));
const repo = fileURLToPath(new URL('./fixtures/repo', import.meta.url));
const fixtures = fileURLToPath(new URL('./fixtures/advisories', import.meta.url));
let indexPath;

before(async () => {
  const out = await mkdtemp(join(tmpdir(), 'cf-cli-'));
  await build({
    advisoriesDir: fixtures,
    outDir: out,
    example: true,
    config: { siteName: 'cursorfiles', siteUrl: 'https://cursorfiles.com', repoUrl: 'https://github.com/example/cursorfiles', disclosureDays: 30 },
  });
  indexPath = join(out, 'api/v1/index.json');
});

const cli = async (...args) => {
  try {
    const { stdout, stderr } = await run(process.execPath, [bin, ...args], { env: { ...process.env, NO_COLOR: '1' } });
    return { code: 0, stdout, stderr };
  } catch (e) {
    return { code: e.code, stdout: e.stdout, stderr: e.stderr };
  }
};

test('recognizes agent config paths', () => {
  for (const p of ['AGENTS.md', 'packages/web/AGENTS.md', '.cursorrules', '.cursor/rules/a.mdc', '.claude/skills/x/run.sh', '.github/copilot-instructions.md', '.github/instructions/go.instructions.md', '.mcp.json']) {
    assert.ok(isConfigPath(p), p);
  }
  for (const p of ['README.md', 'src/agents.ts', '.github/workflows/ci.yml', 'docs/CLAUDE.txt']) {
    assert.ok(!isConfigPath(p), p);
  }
});

test('discovers fixture files and skips node_modules', async () => {
  // node_modules is gitignored, so the test builds its own copy with one inside.
  const dir = await mkdtemp(join(tmpdir(), 'cf-repo-'));
  await cp(repo, dir, { recursive: true });
  await mkdir(join(dir, 'node_modules', 'pkg'), { recursive: true });
  await writeFile(join(dir, 'node_modules', 'pkg', 'AGENTS.md'), 'should be skipped\n');
  const files = (await discoverRepo(dir)).map((f) => f.display);
  assert.deepEqual(files, ['.claude/skills/example-helper/SKILL.md', '.cursor/rules/terminal.mdc', 'AGENTS.md']);
});

test('does not follow symbolic links', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'cf-link-'));
  const outside = await mkdtemp(join(tmpdir(), 'cf-outside-'));
  await writeFile(join(outside, 'secret.md'), 'x');
  await mkdir(join(dir, '.claude'));
  await symlink(outside, join(dir, '.claude', 'linked'));
  await symlink(join(outside, 'secret.md'), join(dir, 'AGENTS.md'));
  assert.deepEqual(await discoverRepo(dir), []);
});

test('home mode scans only known user-level locations', async () => {
  const home = await mkdtemp(join(tmpdir(), 'cf-home-'));
  await mkdir(join(home, '.claude', 'skills', 'a'), { recursive: true });
  await mkdir(join(home, '.cursor', 'extensions'), { recursive: true });
  await writeFile(join(home, '.claude', 'skills', 'a', 'SKILL.md'), 'skill');
  await writeFile(join(home, '.cursor', 'extensions', 'big.js'), 'not config');
  const files = (await discoverHome(home)).map((f) => f.display);
  assert.deepEqual(files, ['~/.claude/skills/a/SKILL.md']);
});

test('audit matches the example advisories and ignores withdrawn ones', async () => {
  const index = await loadIndex(indexPath);
  const { results } = await audit({ dir: repo, index });
  const hits = Object.fromEntries(results.map((r) => [r.file, r.advisories.map((a) => a.id)]));
  assert.deepEqual(hits['.claude/skills/example-helper/SKILL.md'], ['CFA-2026-0001']);
  assert.deepEqual(hits['.cursor/rules/terminal.mdc'], ['CFA-2026-0002']);
  assert.deepEqual(hits['AGENTS.md'], []);

  index.advisories[1].withdrawn = '2026-11-30T00:00:00Z';
  const after = await audit({ dir: repo, index });
  assert.ok(after.results.every((r) => !r.advisories.some((a) => a.id === index.advisories[1].id)));
});

test('CLI exits 1 on matches and respects --fail-on', async () => {
  const all = await cli('audit', repo, '--index', indexPath);
  assert.equal(all.code, 1);
  assert.match(all.stdout, /CRITICAL\s+CFA-2026-0001/);
  assert.match(all.stdout, /not that it is safe/);

  const critical = await cli('audit', repo, '--index', indexPath, '--fail-on', 'critical');
  assert.equal(critical.code, 1);

  const json = await cli('audit', join(repo, '.cursor'), '--index', indexPath, '--fail-on', 'high', '--json');
  assert.equal(json.code, 0, 'a medium match does not fail at --fail-on high');
  assert.equal(JSON.parse(json.stdout).failed, false);
});

test('CLI exits 0 when nothing matches', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'cf-clean-'));
  await writeFile(join(dir, 'AGENTS.md'), '# Clean\n');
  const r = await cli('audit', dir, '--index', indexPath);
  assert.equal(r.code, 0);
  assert.match(r.stdout, /No advisories match/);
});

test('CLI reports usage errors with exit 2', async () => {
  assert.equal((await cli('bogus')).code, 2);
  assert.equal((await cli('audit', '--fail-on', 'severe', '--index', indexPath)).code, 2);
  assert.equal((await cli('audit', '--index', join(tmpdir(), 'missing-index.json'))).code, 2);
});

test('CLI hash prints the normalized SHA-256', async () => {
  const r = await cli('hash', join(repo, '.cursor/rules/terminal.mdc'));
  assert.match(r.stdout, /^c5b238b722701b708048348becbfb1ec4bbc47ae340a2e03f268e85b479870e6 /);
});
