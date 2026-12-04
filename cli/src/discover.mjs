import { lstat, readdir } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, relative, sep } from 'node:path';

// Files agents read as instructions or config, wherever they appear in a repository.
const CONFIG_FILE_NAMES = new Set([
  'AGENTS.md',
  'AGENTS.override.md',
  'CLAUDE.md',
  'CLAUDE.local.md',
  'GEMINI.md',
  '.cursorrules',
  '.windsurfrules',
  '.clinerules',
  '.mcp.json',
]);

// Folders whose whole contents are agent config: rules, skills (with their scripts), hooks, MCP settings.
const CONFIG_DIRS = new Set(['.cursor', '.claude', '.agents', '.windsurf', '.clinerules', '.gemini', '.codex', '.roo', '.kiro']);

// Inside .github, only these hold agent instructions.
const GITHUB_PATHS = ['copilot-instructions.md', 'instructions', 'prompts', 'chatmodes', 'agents'];

// Never descend into these in repository mode.
const SKIP_DIRS = new Set(['.git', 'node_modules', '.venv', 'venv', '__pycache__', 'dist', 'build', 'target', 'vendor', '.next', '.turbo', '.cache']);

// In --home mode, only these locations are scanned (big caches and extensions live elsewhere).
export const HOME_PATHS = [
  '.claude/CLAUDE.md',
  '.claude/settings.json',
  '.claude/skills',
  '.claude/agents',
  '.claude/commands',
  '.claude/hooks',
  '.cursor/rules',
  '.cursor/skills',
  '.cursor/mcp.json',
  '.cursor/hooks.json',
  '.agents/skills',
  '.codex/AGENTS.md',
  '.codex/skills',
  '.gemini/GEMINI.md',
];

export const MAX_FILE_BYTES = 1024 * 1024;
export const MAX_FILES = 20000;

const toPosix = (p) => p.split(sep).join('/');

/** Is this repository-relative path an agent config file? */
export function isConfigPath(relPath) {
  const parts = toPosix(relPath).split('/');
  const name = parts.at(-1);
  if (CONFIG_FILE_NAMES.has(name)) return true;
  const dirs = parts.slice(0, -1);
  if (dirs.some((d) => CONFIG_DIRS.has(d))) return true;
  const gh = dirs.indexOf('.github');
  if (gh !== -1) {
    const first = parts[gh + 1];
    if (GITHUB_PATHS.includes(first)) return true;
  }
  return false;
}

async function walk(dir, visit, state) {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (state.count >= MAX_FILES) return;
    const full = join(dir, entry.name);
    // Never follow symbolic links: a link could point anywhere on the machine.
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      await walk(full, visit, state);
    } else if (entry.isFile()) {
      state.count++;
      await visit(full);
    }
  }
}

/**
 * Find agent config files in a repository.
 * @param {string} root
 * @returns {Promise<{ path: string, display: string, tooLarge: boolean }[]>}
 */
export async function discoverRepo(root) {
  const found = [];
  await walk(root, async (full) => {
    const rel = relative(root, full);
    if (!isConfigPath(rel)) return;
    const { size } = await lstat(full);
    found.push({ path: full, display: toPosix(rel), tooLarge: size > MAX_FILE_BYTES });
  }, { count: 0 });
  return found.sort((a, b) => a.display.localeCompare(b.display));
}

/**
 * Find user-level agent config files (skills, rules, hooks installed for every project).
 * @param {string} [home]
 */
export async function discoverHome(home = homedir()) {
  const found = [];
  const state = { count: 0 };
  for (const p of HOME_PATHS) {
    const full = join(home, p);
    let info;
    try {
      info = await lstat(full);
    } catch {
      continue;
    }
    const add = async (file) => {
      const { size } = await lstat(file);
      found.push({ path: file, display: `~/${toPosix(relative(home, file))}`, tooLarge: size > MAX_FILE_BYTES });
    };
    if (info.isFile()) await add(full);
    else if (info.isDirectory()) await walk(full, add, state);
  }
  return found.sort((a, b) => a.display.localeCompare(b.display));
}
