# cursorfiles

Checks AI agent config files (rules, skills, hooks, MCP configs, AGENTS.md) against the advisories published at cursorfiles.com.

```sh
npx cursorfiles audit              # scan the current repository
npx cursorfiles audit path/to/repo
npx cursorfiles audit --home       # also scan ~/.claude, ~/.cursor, ~/.agents and similar
npx cursorfiles hash SKILL.md      # print the normalized SHA-256
```

The full advisory list is downloaded and matched on your machine. File contents and hashes are never sent anywhere.

## Options

| Option | Meaning |
| --- | --- |
| `--index <url\|path>` | Use another advisory index, such as a mirror or a local file. Also settable with `CURSORFILES_INDEX`. |
| `--fail-on <level>` | Exit 1 only for matches at or above `low`, `medium`, `high` or `critical`. Default `low`. |
| `--json` | Print machine-readable results |
| `--no-repo` | With `--home`, skip the repository |

Exit codes: `0` no matching advisories, `1` at least one match at or above `--fail-on`, `2` usage or network error.

## In CI

```yaml
- run: npx cursorfiles audit --fail-on high
```

## What it scans

`AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `.cursorrules`, `.windsurfrules`, `.clinerules`, `.mcp.json`, everything under `.cursor/`, `.claude/`, `.agents/`, `.windsurf/`, `.gemini/`, `.codex/`, `.roo/` and `.kiro/`, and Copilot instruction files in `.github/`. It skips `node_modules`, `.git`, build output and symbolic links, and files over 1 MB.

A file with no advisory has no known issue. That does not mean it is safe.

Not affiliated with Anysphere or Cursor. Apache-2.0.
