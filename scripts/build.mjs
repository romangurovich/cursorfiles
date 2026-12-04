#!/usr/bin/env node
// Build the static site, JSON API and RSS feed from advisory files.
// Usage: node scripts/build.mjs --advisories advisories --out dist [--example]
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { validateDirectory } from '../src/lib/advisory.mjs';
import * as render from '../src/site/render.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

export async function build({ advisoriesDir, outDir, example = false, config }) {
  const { problems, entries } = await validateDirectory(advisoriesDir, { disclosureDays: config.disclosureDays });
  if (problems.length > 0) {
    const list = problems.map((p) => `  ${p.file}: ${p.message}`).join('\n');
    throw new Error(`Advisories are invalid. Run npm run validate.\n${list}`);
  }

  const advisories = entries
    .map((e) => e.advisory)
    .sort((a, b) => b.published.localeCompare(a.published) || b.id.localeCompare(a.id));

  // Example records exist only for tests and previews. Never let one reach the live site.
  const examples = example ? [] : advisories.filter((a) => /^EXAMPLE\b/i.test(a.summary));
  if (examples.length > 0) {
    throw new Error(`Example advisories cannot be published: ${examples.map((a) => a.id).join(', ')}. Use --example for previews.`);
  }

  await rm(outDir, { recursive: true, force: true });
  const write = async (path, content) => {
    const full = join(outDir, path);
    await mkdir(dirname(full), { recursive: true });
    await writeFile(full, content);
  };
  const page = (path, depth, opts) =>
    write(path, render.layout({ ...opts, base: depth === 0 ? './' : '../'.repeat(depth), config, example }));

  // Pages
  await page('index.html', 0, {
    title: `${config.siteName}: security advisories for AI agent config files`,
    body: render.indexPage({ advisories, base: './' }),
    active: 'advisories',
    scripts: ['assets/filter.mjs'],
  });
  for (const a of advisories) {
    await page(`advisories/${a.id}/index.html`, 2, {
      title: `${a.id}: ${a.summary}`,
      description: a.summary,
      body: render.advisoryPage({ advisory: a, base: '../../' }),
    });
  }
  await page('check/index.html', 1, { title: `Check a file · ${config.siteName}`, body: render.checkPage(), active: 'check', scripts: ['assets/check.mjs'] });
  await page('api/index.html', 1, { title: `API · ${config.siteName}`, body: render.apiPage({ config }), active: 'api' });
  await page('about/index.html', 1, { title: `About · ${config.siteName}`, body: render.aboutPage({ config }), active: 'about' });
  await page('report/index.html', 1, { title: `Report a file · ${config.siteName}`, body: render.reportPage({ config }), active: 'report' });
  await write('404.html', render.layout({ title: 'Not found', body: render.notFoundPage(), base: '/', config, example }));

  // API
  const site = config.siteUrl.replace(/\/$/, '');
  const summaries = advisories.map((a) => {
    const d = a.database_specific;
    return {
      id: a.id,
      summary: a.summary,
      severity: d.severity,
      category: d.category,
      status: d.status,
      intentional: d.intentional,
      file_kinds: [...new Set(a.affected.map((x) => x.database_specific.file_kind))],
      published: a.published,
      modified: a.modified,
      ...(a.withdrawn ? { withdrawn: a.withdrawn } : {}),
      sha256: a.affected.flatMap((x) => x.database_specific.sha256),
      fixed_sha256: a.affected.flatMap((x) => x.database_specific.fixed_sha256 ?? []),
      url: `${site}/advisories/${a.id}/`,
    };
  });
  const generated = new Date().toISOString();
  await write('api/v1/index.json', JSON.stringify({ format: 1, generated, example, count: summaries.length, advisories: summaries }, null, 2));

  const byHash = new Map();
  for (const s of summaries) {
    if (s.withdrawn) continue;
    for (const h of s.sha256) {
      if (!byHash.has(h)) byHash.set(h, []);
      byHash.get(h).push({ id: s.id, summary: s.summary, severity: s.severity, status: s.status, url: s.url });
    }
  }
  for (const [h, list] of byHash) {
    await write(`api/v1/sha256/${h}.json`, JSON.stringify({ sha256: h, advisories: list }, null, 2));
  }
  for (const a of advisories) {
    await write(`api/v1/advisories/${a.id}.json`, JSON.stringify(a, null, 2));
  }

  await write('feed.xml', render.rssFeed({ advisories, config }));
  await write('robots.txt', 'User-agent: *\nAllow: /\n');
  await write('_headers', render.headersFile());

  // Assets
  await mkdir(join(outDir, 'assets'), { recursive: true });
  for (const f of ['style.css', 'check.mjs', 'filter.mjs']) {
    await copyFile(join(root, 'src/site/assets', f), join(outDir, 'assets', f));
  }
  await copyFile(join(root, 'cli/src/normalize.mjs'), join(outDir, 'assets/normalize.mjs'));

  return { advisories: advisories.length, hashes: byHash.size };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({
    options: {
      advisories: { type: 'string', default: 'advisories' },
      out: { type: 'string', default: 'dist' },
      example: { type: 'boolean', default: false },
    },
  });
  const config = JSON.parse(await readFile(join(root, 'site.config.json'), 'utf8'));
  if (config.repoUrl.includes('OWNER')) {
    console.warn('Warning: site.config.json still has a placeholder repoUrl. Set it before deploying.');
  }
  try {
    const result = await build({ advisoriesDir: values.advisories, outDir: values.out, example: values.example, config });
    console.log(`Built ${result.advisories} advisories (${result.hashes} affected hashes) into ${values.out}/`);
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
