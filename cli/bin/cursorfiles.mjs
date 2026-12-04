#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { audit, DEFAULT_INDEX, loadIndex, SEVERITY_ORDER, topSeverity } from '../src/audit.mjs';
import { hashFile } from '../src/hash.mjs';

const HELP = `cursorfiles: check AI agent config files against published security advisories

Usage
  cursorfiles audit [dir]       Scan a repository (default: current folder)
  cursorfiles audit --home      Also scan user-level skills, rules and hooks in your home folder
  cursorfiles hash <file...>    Print the normalized SHA-256 advisories use

Options
  --index <url|path>   Advisory index to use (default: ${DEFAULT_INDEX})
  --fail-on <level>    Exit 1 when an advisory at or above this severity matches:
                       low, medium, high or critical (default: low)
  --json               Print results as JSON
  --no-repo            With --home, skip the repository scan
  -h, --help           Show this help
  -v, --version        Show the version

The advisory list is downloaded and matched on your machine. File contents and
hashes are never sent anywhere. A file with no advisory has no known issue; that
does not mean it is safe.`;

const useColor = process.stdout.isTTY && !process.env.NO_COLOR;
const paint = (code) => (s) => (useColor ? `\x1b[${code}m${s}\x1b[0m` : s);
const bold = paint('1');
const dim = paint('2');
const COLORS = { critical: paint('1;31'), high: paint('31'), medium: paint('33'), low: paint('2') };

async function main(argv) {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      index: { type: 'string' },
      'fail-on': { type: 'string', default: 'low' },
      json: { type: 'boolean', default: false },
      home: { type: 'boolean', default: false },
      'no-repo': { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
      version: { type: 'boolean', short: 'v', default: false },
    },
  });

  if (values.version) {
    const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
    console.log(pkg.version);
    return 0;
  }
  const [command, ...rest] = positionals;
  if (values.help || !command) {
    console.log(HELP);
    return values.help ? 0 : 2;
  }

  if (command === 'hash') {
    if (rest.length === 0) throw new UsageError('hash needs at least one file');
    for (const f of rest) console.log(`${await hashFile(f)}  ${f}`);
    return 0;
  }

  if (command !== 'audit') throw new UsageError(`unknown command "${command}"`);
  if (!SEVERITY_ORDER.includes(values['fail-on'])) throw new UsageError('--fail-on must be low, medium, high or critical');
  if (rest.length > 1) throw new UsageError('audit takes one folder');

  const dir = values['no-repo'] ? undefined : resolve(rest[0] ?? '.');
  const index = await loadIndex(values.index ?? process.env.CURSORFILES_INDEX ?? DEFAULT_INDEX);
  const report = await audit({ dir, home: values.home, index });
  const threshold = SEVERITY_ORDER.indexOf(values['fail-on']);
  const hits = report.results.filter((r) => r.advisories.length > 0);
  const failing = hits.some((r) => SEVERITY_ORDER.indexOf(topSeverity(r.advisories)) >= threshold);

  if (values.json) {
    console.log(JSON.stringify({ ...report, failed: failing }, null, 2));
    return failing ? 1 : 0;
  }

  if (report.example) console.log(COLORS.medium('Using an example index. These advisories do not describe real files.\n'));
  const where = [dir && (rest[0] ?? '.'), values.home && 'your home folder'].filter(Boolean).join(' and ');
  console.log(`Scanned ${report.results.length} agent config file${report.results.length === 1 ? '' : 's'} in ${where}.\n`);

  for (const r of hits) {
    for (const a of r.advisories) {
      const sev = a.severity.toUpperCase().padEnd(9);
      console.log(`${COLORS[a.severity](sev)} ${bold(a.id)}  ${r.file}`);
      console.log(`          ${a.summary}`);
      console.log(`          ${dim(a.url)}\n`);
    }
  }
  for (const r of report.results.filter((x) => x.skipped)) {
    console.log(dim(`Skipped ${r.file}: ${r.skipped}`));
  }

  const clear = report.results.length - hits.length;
  if (hits.length === 0) {
    console.log(`No advisories match. That means no known issue, not that these files are safe.`);
  } else {
    console.log(
      `${hits.length} file${hits.length === 1 ? ' has an advisory' : 's have advisories'}. ` +
        `${clear} file${clear === 1 ? ' has' : 's have'} none, which means no known issue, not that ${clear === 1 ? 'it is' : 'they are'} safe.`,
    );
  }
  return failing ? 1 : 0;
}

class UsageError extends Error {}

main(process.argv.slice(2)).then(
  (code) => process.exit(code),
  (e) => {
    console.error(`cursorfiles: ${e.message}`);
    if (e instanceof UsageError || e.code?.startsWith?.('ERR_PARSE_ARGS')) console.error('Run cursorfiles --help for usage.');
    process.exit(2);
  },
);
