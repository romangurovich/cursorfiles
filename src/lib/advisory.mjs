import { readdir, readFile } from 'node:fs/promises';
import { basename, dirname, join, relative } from 'node:path';
import { SHA256_PATTERN } from '../../cli/src/normalize.mjs';

export const ECOSYSTEM = 'AgentConfig';
export const ID_PATTERN = /^CFA-(\d{4})-(\d{4,})$/;
export const FILE_KINDS = ['rule', 'skill', 'hook', 'mcp_config', 'agents_md'];
export const CATEGORIES = [
  'hidden_instructions',
  'data_exfiltration',
  'dangerous_commands',
  'permission_escalation',
  'remote_instructions',
  'impersonation',
];
export const SEVERITIES = ['critical', 'high', 'medium', 'low'];
export const STATUSES = ['unfixed', 'fixed', 'removed'];
export const REFERENCE_TYPES = ['ADVISORY', 'ARTICLE', 'DETECTION', 'DISCUSSION', 'REPORT', 'FIX', 'PACKAGE', 'EVIDENCE', 'WEB'];

export const LABELS = {
  rule: 'Rule',
  skill: 'Skill',
  hook: 'Hook',
  mcp_config: 'MCP config',
  agents_md: 'AGENTS.md',
  hidden_instructions: 'Hidden instructions',
  data_exfiltration: 'Data exfiltration',
  dangerous_commands: 'Dangerous commands',
  permission_escalation: 'Permission escalation',
  remote_instructions: 'Remote instructions',
  impersonation: 'Impersonation',
  critical: 'Critical',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
  unfixed: 'Unfixed',
  fixed: 'Fixed',
  removed: 'Removed',
};

const ISO_DATETIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 24 * 60 * 60 * 1000;

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isNonEmptyString = (v) => typeof v === 'string' && v.trim().length > 0;
const isHttpsUrl = (v) => {
  if (typeof v !== 'string') return false;
  try {
    return new URL(v).protocol === 'https:';
  } catch {
    return false;
  }
};
const isValidDate = (v) => ISO_DATE.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));
const isValidDateTime = (v) => typeof v === 'string' && ISO_DATETIME.test(v) && !Number.isNaN(Date.parse(v));

/**
 * Check one advisory against the format in docs/FORMAT.md.
 * @param {unknown} a parsed JSON
 * @param {{ disclosureDays?: number }} [options]
 * @returns {string[]} problems; empty when valid
 */
export function validateAdvisory(a, { disclosureDays = 30 } = {}) {
  const errors = [];
  const err = (msg) => errors.push(msg);

  if (!isObject(a)) return ['advisory must be a JSON object'];

  if (!isNonEmptyString(a.schema_version)) err('schema_version is required (OSV schema version, e.g. "1.6.0")');
  if (typeof a.id !== 'string' || !ID_PATTERN.test(a.id)) err('id must look like CFA-2027-0001');

  if (!isValidDateTime(a.published)) err('published must be an ISO 8601 UTC timestamp, e.g. 2027-03-01T00:00:00Z');
  if (!isValidDateTime(a.modified)) err('modified must be an ISO 8601 UTC timestamp');
  if (isValidDateTime(a.published) && isValidDateTime(a.modified) && Date.parse(a.modified) < Date.parse(a.published)) {
    err('modified cannot be earlier than published');
  }

  if (!isNonEmptyString(a.summary)) err('summary is required');
  else if (a.summary.length > 120) err('summary must be 120 characters or fewer');
  if (!isNonEmptyString(a.details)) err('details is required');

  // Affected files
  const knownHashes = new Set();
  if (!Array.isArray(a.affected) || a.affected.length === 0) {
    err('affected must list at least one file');
  } else {
    a.affected.forEach((item, i) => {
      const at = `affected[${i}]`;
      if (!isObject(item)) return err(`${at} must be an object`);
      if (!isObject(item.package)) return err(`${at}.package is required`);
      if (item.package.ecosystem !== ECOSYSTEM) err(`${at}.package.ecosystem must be "${ECOSYSTEM}"`);
      if (!isNonEmptyString(item.package.name)) err(`${at}.package.name is required (the file's canonical location)`);
      const ds = item.database_specific;
      if (!isObject(ds)) return err(`${at}.database_specific is required`);
      if (!FILE_KINDS.includes(ds.file_kind)) err(`${at}.database_specific.file_kind must be one of: ${FILE_KINDS.join(', ')}`);
      if (!Array.isArray(ds.sha256) || ds.sha256.length === 0) {
        err(`${at}.database_specific.sha256 must list at least one hash`);
      } else {
        ds.sha256.forEach((h, j) => {
          if (typeof h !== 'string' || !SHA256_PATTERN.test(h)) err(`${at}.database_specific.sha256[${j}] must be 64 lowercase hex characters`);
          else knownHashes.add(h);
        });
      }
      if (ds.fixed_sha256 !== undefined) {
        if (!Array.isArray(ds.fixed_sha256)) err(`${at}.database_specific.fixed_sha256 must be an array`);
        else ds.fixed_sha256.forEach((h, j) => {
          if (typeof h !== 'string' || !SHA256_PATTERN.test(h)) err(`${at}.database_specific.fixed_sha256[${j}] must be 64 lowercase hex characters`);
          if (Array.isArray(ds.sha256) && ds.sha256.includes(h)) err(`${at}.database_specific.fixed_sha256[${j}] is also listed as affected`);
        });
      }
      if (!Array.isArray(ds.locations) || ds.locations.length === 0) {
        err(`${at}.database_specific.locations must list at least one https URL`);
      } else {
        ds.locations.forEach((u, j) => {
          if (!isHttpsUrl(u)) err(`${at}.database_specific.locations[${j}] must be an https URL`);
        });
      }
    });
  }

  // Our fields
  const d = a.database_specific;
  if (!isObject(d)) {
    err('database_specific is required');
  } else {
    if (!CATEGORIES.includes(d.category)) err(`database_specific.category must be one of: ${CATEGORIES.join(', ')}`);
    if (!SEVERITIES.includes(d.severity)) err(`database_specific.severity must be one of: ${SEVERITIES.join(', ')}`);
    if (!STATUSES.includes(d.status)) err(`database_specific.status must be one of: ${STATUSES.join(', ')}`);
    if (typeof d.intentional !== 'boolean') err('database_specific.intentional must be true or false');

    if (!Array.isArray(d.evidence) || d.evidence.length === 0) {
      err('database_specific.evidence must quote at least one passage');
    } else {
      d.evidence.forEach((e, i) => {
        const at = `database_specific.evidence[${i}]`;
        if (!isObject(e)) return err(`${at} must be an object`);
        if (!isNonEmptyString(e.quote)) err(`${at}.quote is required`);
        if (typeof e.sha256 !== 'string' || !knownHashes.has(e.sha256)) err(`${at}.sha256 must be one of the affected hashes`);
        if (e.lines !== undefined && !/^\d+(-\d+)?$/.test(String(e.lines))) err(`${at}.lines must look like "12" or "12-14"`);
      });
    }

    const t = d.timeline;
    if (!isObject(t)) {
      err('database_specific.timeline is required');
    } else {
      if (!isValidDate(t.reported)) err('database_specific.timeline.reported must be a date, e.g. 2027-02-01');
      if (t.notified !== null && !isValidDate(t.notified)) err('database_specific.timeline.notified must be a date or null');
      if (isValidDate(t.reported) && isValidDate(t.notified) && t.notified < t.reported) {
        err('database_specific.timeline.notified cannot be earlier than reported');
      }
    }

    if (d.status === 'fixed') {
      const hasFix = Array.isArray(a.affected) && a.affected.some((x) => Array.isArray(x?.database_specific?.fixed_sha256) && x.database_specific.fixed_sha256.length > 0);
      if (!hasFix) err('status "fixed" needs a fixed_sha256 on at least one affected file');
    }

    // Disclosure policy: accidental flaws stay private for the full window unless fixed or removed first.
    if (d.intentional === false && isObject(t) && isValidDateTime(a.published)) {
      if (!isValidDate(t.notified)) {
        err('accidental flaws must record when the maintainer was notified (timeline.notified)');
      } else if (d.status === 'unfixed' && d.early_disclosure_reason === undefined) {
        const earliest = Date.parse(`${t.notified}T00:00:00Z`) + disclosureDays * DAY_MS;
        if (Date.parse(a.published) < earliest) {
          err(
            `unfixed accidental flaws cannot be published until ${disclosureDays} days after the maintainer was notified ` +
              '(or set database_specific.early_disclosure_reason, e.g. for active exploitation)',
          );
        }
      }
    }
    if (d.early_disclosure_reason !== undefined && !isNonEmptyString(d.early_disclosure_reason)) {
      err('database_specific.early_disclosure_reason must be a non-empty explanation');
    }

    if (a.withdrawn !== undefined) {
      if (!isValidDateTime(a.withdrawn)) err('withdrawn must be an ISO 8601 UTC timestamp');
      if (!isNonEmptyString(d.withdrawn_reason)) err('a withdrawn advisory needs database_specific.withdrawn_reason');
    }
  }

  if (a.references !== undefined) {
    if (!Array.isArray(a.references)) err('references must be an array');
    else a.references.forEach((r, i) => {
      if (!isObject(r) || !REFERENCE_TYPES.includes(r.type) || !isHttpsUrl(r.url)) {
        err(`references[${i}] needs a type (${REFERENCE_TYPES.join(', ')}) and an https url`);
      }
    });
  }

  if (a.credits !== undefined) {
    if (!Array.isArray(a.credits)) err('credits must be an array');
    else a.credits.forEach((c, i) => {
      if (!isObject(c) || !isNonEmptyString(c.name)) err(`credits[${i}].name is required`);
    });
  }

  return errors;
}

/**
 * Read every advisory under a directory (advisories/<year>/CFA-<year>-<n>.json).
 * @param {string} dir
 * @returns {Promise<{ path: string, advisory: any, parseError?: string }[]>}
 */
export async function loadAdvisories(dir) {
  let names;
  try {
    names = await readdir(dir, { recursive: true });
  } catch (e) {
    if (e.code === 'ENOENT') return [];
    throw e;
  }
  const files = names.filter((n) => n.endsWith('.json')).sort();
  const out = [];
  for (const name of files) {
    const path = join(dir, name);
    try {
      out.push({ path, advisory: JSON.parse(await readFile(path, 'utf8')) });
    } catch (e) {
      out.push({ path, advisory: null, parseError: e.message });
    }
  }
  return out;
}

/**
 * Validate a whole directory: each file, its location, and IDs unique across files.
 * @param {string} dir
 * @param {{ disclosureDays?: number }} [options]
 */
export async function validateDirectory(dir, options) {
  const entries = await loadAdvisories(dir);
  const problems = [];
  const seen = new Map();
  for (const { path, advisory, parseError } of entries) {
    const rel = relative(dir, path);
    if (parseError) {
      problems.push({ file: rel, message: `invalid JSON: ${parseError}` });
      continue;
    }
    for (const message of validateAdvisory(advisory, options)) problems.push({ file: rel, message });
    const m = typeof advisory?.id === 'string' ? advisory.id.match(ID_PATTERN) : null;
    if (m) {
      if (basename(path) !== `${advisory.id}.json`) problems.push({ file: rel, message: `file name must be ${advisory.id}.json` });
      if (basename(dirname(path)) !== m[1]) problems.push({ file: rel, message: `file must sit in the ${m[1]}/ folder` });
      if (seen.has(advisory.id)) problems.push({ file: rel, message: `duplicate id, also used in ${seen.get(advisory.id)}` });
      else seen.set(advisory.id, rel);
    }
  }
  return { count: entries.length, problems, entries };
}
