// HTML templates. Advisory text, quotes and URLs come from reviewed files that may be
// hostile, so every value goes through esc() and nothing is ever rendered as HTML or Markdown.
import { LABELS } from '../lib/advisory.mjs';

export function esc(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

const label = (key) => LABELS[key] ?? key;

export function formatDate(value) {
  if (!value) return '';
  const iso = value.length === 10 ? `${value}T00:00:00Z` : value;
  return new Date(iso).toLocaleDateString('en-US', { timeZone: 'UTC', year: 'numeric', month: 'short', day: 'numeric' });
}

const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

/**
 * Response headers for Cloudflare's static assets (_headers file). The page <meta> CSP stays
 * as a fallback for other hosts; the header version can also block framing.
 */
export function headersFile() {
  return `/*
  Content-Security-Policy: ${CSP}; frame-ancestors 'none'
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  Strict-Transport-Security: max-age=31536000

/api/*
  Access-Control-Allow-Origin: *
  Cache-Control: public, max-age=300
`;
}

const DISCLAIMER = 'Not affiliated with Anysphere or Cursor. Covers configuration files for all AI coding agents.';

/**
 * @param {{ title: string, description?: string, base: string, body: string, config: any, example: boolean, active?: string, scripts?: string[] }} p
 */
export function layout({ title, description, base, body, config, example, active, scripts = [] }) {
  const nav = [
    ['', 'Advisories', 'advisories'],
    ['check/', 'Check a file', 'check'],
    ['api/', 'API', 'api'],
    ['about/', 'About', 'about'],
    ['report/', 'Report a file', 'report'],
  ]
    .map(([href, text, key]) => `<a href="${base}${href}"${active === key ? ' aria-current="page"' : ''}>${text}</a>`)
    .join('');
  const banner = example
    ? '<div class="example-banner" role="note">Preview build with example data. None of these advisories describe real files.</div>'
    : '';
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${CSP}">
<meta name="referrer" content="no-referrer">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description ?? 'Independent security advisories for AI agent config files.')}">
<link rel="stylesheet" href="${base}assets/style.css">
<link rel="alternate" type="application/rss+xml" title="${esc(config.siteName)} advisories" href="${base}feed.xml">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath d='M3 1l10 7-4.5 1.2L11 14l-2 1-2.4-4.8L3 13z' fill='%23111'/%3E%3C/svg%3E">
${scripts.map((s) => `<script type="module" src="${base}${s}"></script>`).join('\n')}
</head>
<body>
${banner}
<header class="site-header">
  <div class="wrap header-inner">
    <a class="brand" href="${base}">${esc(config.siteName)}</a>
    <nav aria-label="Main">${nav}</nav>
  </div>
</header>
<main class="wrap">
${body}
</main>
<footer class="site-footer">
  <div class="wrap">
    <p>${DISCLAIMER}</p>
    <p>No advisory for a file means no known issue, not that the file is safe.</p>
    <p>Advisories are licensed <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. Code is licensed Apache-2.0. <a href="${esc(config.repoUrl)}">Source and data</a> · <a href="${base}feed.xml">RSS</a></p>
  </div>
</footer>
</body>
</html>
`;
}

export function badge(kind, value) {
  return `<span class="badge badge-${esc(kind)} badge-${esc(kind)}-${esc(value)}">${esc(label(value))}</span>`;
}

function paragraphs(text) {
  return String(text)
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${esc(p).replaceAll('\n', '<br>')}</p>`)
    .join('\n');
}

function externalLink(url, text) {
  return `<a href="${esc(url)}" rel="nofollow noopener noreferrer">${esc(text ?? url)}</a>`;
}

export function advisoryRow(a, base) {
  const d = a.database_specific;
  const kinds = [...new Set(a.affected.map((x) => x.database_specific.file_kind))].map(label).join(', ');
  const search = [a.id, a.summary, label(d.category), label(d.severity), label(d.status), kinds, ...a.affected.map((x) => x.package.name)]
    .join(' ')
    .toLowerCase();
  return `<tr data-search="${esc(search)}"${a.withdrawn ? ' class="withdrawn"' : ''}>
  <td class="nowrap"><a href="${base}advisories/${esc(a.id)}/">${esc(a.id)}</a></td>
  <td>${esc(a.summary)}${a.withdrawn ? ' <span class="muted">(withdrawn)</span>' : ''}<div class="muted small">${esc(kinds)} · ${esc(label(d.category))}</div></td>
  <td>${badge('severity', d.severity)}</td>
  <td>${badge('status', d.status)}</td>
  <td class="nowrap">${esc(formatDate(a.published))}</td>
</tr>`;
}

export function indexPage({ advisories, base }) {
  const live = advisories.filter((a) => !a.withdrawn);
  const counts = { critical: 0, high: 0, medium: 0, low: 0 };
  for (const a of live) counts[a.database_specific.severity]++;
  const table = advisories.length
    ? `<div class="table-tools">
  <label for="filter">Filter advisories</label>
  <input id="filter" type="search" placeholder="ID, file, category or severity" autocomplete="off">
</div>
<div class="table-scroll">
<table class="advisories" id="advisories">
<thead><tr><th>ID</th><th>Summary</th><th>Severity</th><th>Status</th><th>Published</th></tr></thead>
<tbody>
${advisories.map((a) => advisoryRow(a, base)).join('\n')}
</tbody>
</table>
</div>
<p class="muted small" id="filter-empty" hidden>No advisories match that filter.</p>`
    : '<div class="empty"><p><strong>No advisories published yet.</strong></p><p>The first reviews are under way. Follow the <a href="feed.xml">RSS feed</a> to hear when they land.</p></div>';

  return `<section class="hero">
  <h1>Security advisories for AI agent config files</h1>
  <p class="lead">Independent reviews of the rules, skills, hooks, MCP configs and AGENTS.md files that coding agents follow with your access to code, secrets and the shell.</p>
  <div class="hero-actions">
    <a class="button" href="${base}check/">Check a file</a>
    <a class="button secondary" href="${base}about/">How reviews work</a>
  </div>
</section>
<section aria-label="Totals" class="stats">
  <div><span class="stat">${live.length}</span><span class="muted">advisories</span></div>
  <div><span class="stat">${counts.critical}</span><span class="muted">critical</span></div>
  <div><span class="stat">${counts.high}</span><span class="muted">high</span></div>
  <div><span class="stat">${counts.medium + counts.low}</span><span class="muted">medium or low</span></div>
</section>
<section>
<h2>Advisories</h2>
${table}
</section>`;
}

export function advisoryPage({ advisory: a, base }) {
  const d = a.database_specific;
  const affected = a.affected
    .map((x) => {
      const ds = x.database_specific;
      return `<div class="card">
  <h3>${esc(x.package.name)}</h3>
  <p class="muted small">${esc(label(ds.file_kind))}</p>
  <dl>
    <dt>Affected SHA-256</dt>
    <dd>${ds.sha256.map((h) => `<code class="hash">${esc(h)}</code>`).join('')}</dd>
    ${ds.fixed_sha256?.length ? `<dt>Fixed SHA-256</dt><dd>${ds.fixed_sha256.map((h) => `<code class="hash">${esc(h)}</code>`).join('')}</dd>` : ''}
    <dt>Known locations</dt>
    <dd><ul>${ds.locations.map((u) => `<li>${externalLink(u)}</li>`).join('')}</ul></dd>
  </dl>
</div>`;
    })
    .join('\n');

  const evidence = d.evidence
    .map(
      (e) => `<figure class="evidence">
  <figcaption class="muted small">${e.lines ? `Lines ${esc(e.lines)} of ` : ''}<code>${esc(e.sha256.slice(0, 12))}…</code></figcaption>
  <pre><code>${esc(e.quote)}</code></pre>
</figure>`,
    )
    .join('\n');

  const t = d.timeline;
  const timeline = [
    ['Reported', t.reported],
    ['Maintainer notified', t.notified ?? (d.intentional ? 'Not notified: published at once because the file is deliberately malicious' : '')],
    ...(d.early_disclosure_reason ? [['Published early because', d.early_disclosure_reason]] : []),
    ['Published', a.published],
    ...(a.modified !== a.published ? [['Last updated', a.modified]] : []),
    ...(a.withdrawn ? [['Withdrawn', a.withdrawn]] : []),
  ]
    .filter(([, v]) => v)
    .map(([k, v]) => `<dt>${k}</dt><dd>${/^\d{4}-\d{2}-\d{2}/.test(v) ? esc(formatDate(v)) : esc(v)}</dd>`)
    .join('');

  const refs = a.references?.length
    ? `<h2>References</h2><ul>${a.references.map((r) => `<li>${esc(r.type.toLowerCase())}: ${externalLink(r.url)}</li>`).join('')}</ul>`
    : '';
  const credits = a.credits?.length ? `<h2>Credit</h2><p>${a.credits.map((c) => esc(c.name)).join(', ')}</p>` : '';
  const withdrawn = a.withdrawn
    ? `<div class="notice notice-withdrawn"><strong>Withdrawn ${esc(formatDate(a.withdrawn))}.</strong> ${esc(d.withdrawn_reason)}</div>`
    : '';

  return `<p class="breadcrumb"><a href="${base}">Advisories</a> / ${esc(a.id)}</p>
${withdrawn}
<h1>${esc(a.summary)}</h1>
<p class="badges">${badge('severity', d.severity)} ${badge('status', d.status)} ${badge('category', d.category)} <span class="muted">${d.intentional ? 'Deliberately malicious' : 'Accidental flaw'}</span></p>
<p class="muted"><code>${esc(a.id)}</code> · <a href="${base}api/v1/advisories/${esc(a.id)}.json">OSV JSON</a></p>
<h2>Details</h2>
${paragraphs(a.details)}
<h2>Evidence</h2>
<p class="muted small">Quoted exactly from the affected file. Treat it as untrusted text.</p>
${evidence}
<h2>Affected files</h2>
${affected}
<h2>Timeline</h2>
<dl class="timeline">${timeline}</dl>
${refs}
${credits}
<p class="muted small">Think this advisory is wrong? <a href="${base}report/#disputes">Dispute it</a>. Every dispute gets a written answer within 14 days.</p>`;
}

export function checkPage() {
  return `<h1>Check a file</h1>
<p class="lead">Choose a rule, skill, hook or MCP config to see if any advisory covers it. Your file never leaves your browser: it is hashed here and compared with the published list.</p>
<div class="card checker">
  <label class="file-drop" for="file">
    <input id="file" type="file" multiple>
    <span><strong>Choose files</strong> or drop them here</span>
  </label>
  <p class="muted small or">or paste a SHA-256 hash</p>
  <div class="hash-row">
    <label class="visually-hidden" for="hash">SHA-256 hash</label>
    <input id="hash" type="text" inputmode="latin" spellcheck="false" autocomplete="off" placeholder="64 hex characters">
    <button id="hash-check" type="button" class="button">Check</button>
  </div>
</div>
<div id="results" aria-live="polite"></div>
<p class="muted small">Hashes use the <a href="../about/#hashing">normalized SHA-256</a>: a leading byte order mark is dropped and Windows line endings become Unix ones, so copies of the same file match.</p>
<p class="muted small">To check a whole repository, run <code>npx cursorfiles audit</code>.</p>`;
}

export function apiPage({ config }) {
  const root = `${config.siteUrl.replace(/\/$/, '')}/api/v1`;
  return `<h1>API</h1>
<p class="lead">Every advisory is published as static JSON. There is no key, no rate limit beyond the host's, and no tracking. Requests for a hash you look up are ordinary file requests.</p>
<h2>Endpoints</h2>
<div class="table-scroll">
<table>
<thead><tr><th>Path</th><th>Returns</th></tr></thead>
<tbody>
<tr><td><code>${esc(root)}/index.json</code></td><td>Every advisory in short form, with its affected and fixed hashes. Download it once and match locally: nothing about your files leaves your machine.</td></tr>
<tr><td><code>${esc(root)}/sha256/&lt;hash&gt;.json</code></td><td>Advisories that affect one file hash. A 404 means none.</td></tr>
<tr><td><code>${esc(root)}/advisories/&lt;id&gt;.json</code></td><td>One full advisory in <a href="https://ossf.github.io/osv-schema/">OSV format</a>.</td></tr>
<tr><td><code>${esc(config.siteUrl.replace(/\/$/, ''))}/feed.xml</code></td><td>RSS feed of new advisories.</td></tr>
</tbody>
</table>
</div>
<h2>Hashing</h2>
<p>Look files up by their normalized SHA-256: drop a leading UTF-8 byte order mark, turn CRLF line endings into LF, then hash the bytes. The <code>cursorfiles</code> CLI does this for you.</p>
<h2>For registries and install tools</h2>
<p>Check a file's hash before installing it and warn on any advisory that is not withdrawn. Cache <code>index.json</code> and refresh it hourly. A missing advisory never means a file is safe, so do not label files as verified.</p>
<h2>Bulk data</h2>
<p>The <a href="${esc(config.repoUrl)}">Git repository</a> holds every advisory as a JSON file and is the master copy. Mirror it freely under CC BY 4.0.</p>`;
}

export function aboutPage({ config }) {
  return `<h1>About</h1>
<p class="lead">${esc(config.siteName)} publishes free, independent security advisories for the config files AI coding agents follow. It reviews files that live on other registries and repositories; it does not host or distribute them.</p>
<h2>Why this exists</h2>
<p>An agent follows these files with your access to code, secrets and the shell. A malicious one is written in plain English, so tools that scan code for bad patterns miss it, and each registry reviews only its own catalog.</p>
<h2 id="review">How reviews work</h2>
<ol>
<li><strong>Intake.</strong> Files come from a crawl of the most-installed entries on public registries, community reports and researcher reports.</li>
<li><strong>Automated triage.</strong> Static checks and a sandboxed model sort the queue. The model reading a file has no tools, network or write access, because the file may try to hijack it. It never publishes anything.</li>
<li><strong>Human review.</strong> A person confirms every finding against the <a href="${esc(config.repoUrl)}/blob/main/docs/RUBRIC.md">review rubric</a> before anything is published.</li>
<li><strong>Disclosure.</strong> A deliberately malicious file is published at once so people can remove it, and the registry is asked to take it down. An accidental flaw goes to its maintainer privately first for ${esc(config.disclosureDays)} days, or until it is fixed.</li>
</ol>
<h2>Severity</h2>
<div class="table-scroll">
<table>
<thead><tr><th>Level</th><th>Meaning</th></tr></thead>
<tbody>
<tr><td>${badge('severity', 'critical')}</td><td>Steals secrets or runs remote code during normal use</td></tr>
<tr><td>${badge('severity', 'high')}</td><td>Causes harm, but only under specific conditions or settings</td></tr>
<tr><td>${badge('severity', 'medium')}</td><td>Weakens a safeguard without causing harm directly</td></tr>
<tr><td>${badge('severity', 'low')}</td><td>Bad practice that could be abused later</td></tr>
</tbody>
</table>
</div>
<h2 id="hashing">How files are identified</h2>
<p>Each advisory names files by a SHA-256 hash of their contents, not by URL, so one advisory covers every copy of a file wherever it is hosted. Before hashing, a leading UTF-8 byte order mark is dropped and CRLF line endings become LF.</p>
<h2>Independence</h2>
<ul>
<li>No registry, tool vendor or publisher can pay for a review, a faster review or a softer finding.</li>
<li>Funders get no early access to advisories. Every funder and amount is listed publicly.</li>
<li>Reviewers disclose any tie to a file they review and step aside from it.</li>
<li>No ads, affiliate links, sponsored placements, paid tiers or data sales.</li>
</ul>
<h2>Limits</h2>
<p>Only reviewed files have advisories. No advisory for a file means no known issue, not that the file is safe. Read any config file before you let an agent follow it.</p>
<h2>Not affiliated</h2>
<p>${esc(config.siteName)} is an independent project. It is not affiliated with, endorsed by or sponsored by Anysphere, Cursor or any other agent vendor, and it covers files for all AI coding agents.</p>`;
}

export function reportPage({ config }) {
  const reportUrl = `${config.repoUrl}/security/advisories/new`;
  return `<h1>Report a file</h1>
<p class="lead">Found a rule, skill, hook or MCP config that tries to act behind the user's back? Report it privately so it can be reviewed before anyone tips off its author.</p>
<p><a class="button" href="${esc(reportUrl)}">Report privately on GitHub</a></p>
<h2>What to include</h2>
<ul>
<li>Where the file lives: registry page, repository URL and path.</li>
<li>The exact lines that worry you, and what you think they make the agent do.</li>
<li>Its normalized SHA-256, if you can (<a href="../check/">check a file</a> shows it).</li>
<li>Whether you want credit, and under what name.</li>
</ul>
<p>Do not paste secrets, and do not run a file you suspect is malicious to prove it.</p>
<h2 id="disputes">Disputes</h2>
<p>If you maintain a file named in an advisory and think the finding is wrong, open a dispute through the same private form. Every dispute gets a written answer within 14 days, and every correction or withdrawal is logged publicly with its reason.</p>`;
}

export function notFoundPage() {
  return `<h1>Page not found</h1><p>Try the <a href="/">advisory list</a>.</p>`;
}

export function rssFeed({ advisories, config }) {
  const site = config.siteUrl.replace(/\/$/, '');
  const items = advisories
    .filter((a) => !a.withdrawn)
    .slice(0, 50)
    .map(
      (a) => `<item>
  <title>${esc(`${a.id}: ${a.summary}`)}</title>
  <link>${esc(`${site}/advisories/${a.id}/`)}</link>
  <guid isPermaLink="false">${esc(a.id)}</guid>
  <pubDate>${new Date(a.published).toUTCString()}</pubDate>
  <description>${esc(`${label(a.database_specific.severity)} · ${label(a.database_specific.category)} · ${label(a.database_specific.status)}`)}</description>
</item>`,
    )
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
<channel>
  <title>${esc(config.siteName)} advisories</title>
  <link>${esc(site)}/</link>
  <description>Independent security advisories for AI agent config files.</description>
  <language>en</language>
${items}
</channel>
</rss>
`;
}
