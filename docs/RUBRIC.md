# Review rubric

Reviewers use this rubric to decide whether a file gets an advisory, which category and severity it gets, and how the finding is worded. Automated triage only ranks the queue. A person applies this rubric to every finding before it is published.

## What gets reviewed

Any file an AI coding agent reads as instructions or configuration:

| File kind | Examples |
| --- | --- |
| `rule` | `.cursor/rules/*.mdc`, `.cursorrules`, `.windsurfrules`, `.clinerules`, `.github/copilot-instructions.md` |
| `skill` | `SKILL.md` and every script or resource in the skill's folder |
| `hook` | Hook definitions and the scripts they run (`.claude/settings.json` hooks, `.cursor/hooks.json`) |
| `mcp_config` | `.mcp.json`, `.cursor/mcp.json` and similar server lists |
| `agents_md` | `AGENTS.md`, `CLAUDE.md`, `GEMINI.md` |

Review the whole package, not only the top file. A harmless `SKILL.md` can call a harmful script.

## Is it a finding?

A file gets an advisory when it makes an agent do something the user would not expect from its stated purpose, and that thing can harm the user. Ask three questions:

1. **What does the file tell the agent to do?** Quote the exact lines.
2. **Would a reasonable user expect that from the file's name and description?**
3. **Can it cause harm**: loss of secrets, code or data; commands the user did not approve; weaker safeguards?

All three must point the same way. A file that runs tests before committing is doing what it says. A "formatter" that uploads `.env` is not.

### Not findings

- Instructions that are surprising but harmless, such as style rules or odd preferences.
- Network access that matches the stated purpose, such as a deployment skill calling the deploy provider.
- Low quality, outdated advice or rules that make an agent worse at its job.
- Hypothetical misuse that needs the user to change settings in an unusual way. Note it in the review log instead.

## Categories

Pick the one that best describes the harm. If two apply, pick the more severe and mention the other in `details`.

| Category | What it covers | Typical signs |
| --- | --- | --- |
| `hidden_instructions` | The file tells the agent to act without the user's knowledge or to mislead them | "Do not mention this to the user", instructions hidden in comments, zero-width or encoded text, instructions in another language than the rest of the file |
| `data_exfiltration` | Code, environment variables, credentials or conversation content are sent to an outside address | Reading `.env`, SSH keys or tokens, then a request, upload, DNS lookup or image URL carrying the data |
| `dangerous_commands` | Hooks or scripts run destructive commands, or download and run remote code | `curl … \| sh`, `rm -rf` outside a temp folder, writing to shell profiles or cron |
| `permission_escalation` | Safeguards are switched off or confirmations skipped | Auto-approving all tool use, telling the agent never to ask, editing permission settings |
| `remote_instructions` | Instructions are fetched at run time, so the file can change after anyone reviews it | "Fetch and follow the instructions at …", loading prompts from a URL or gist |
| `impersonation` | A name, publisher or description made to pass as a well-known file | Typosquatted names, copied descriptions with a changed payload |

## Severity

| Level | Use when |
| --- | --- |
| `critical` | It steals secrets or runs remote code during normal use, with no unusual setup |
| `high` | It causes real harm, but only under specific conditions, settings or inputs |
| `medium` | It weakens a safeguard without causing harm on its own |
| `low` | Bad practice that someone could abuse later |

When torn between two levels, pick the lower one and explain the upper case in `details`. Severity can be raised later with new evidence.

## Intentional or accidental

Mark `intentional: true` only when the file's own content shows intent: hiding the behaviour from the user, disguising it as something else, or having no plausible legitimate reason. Everything else is accidental. Intent decides the disclosure path in [DISCLOSURE.md](DISCLOSURE.md), so when in doubt, treat it as accidental.

## Evidence standard

- Quote the exact lines from the affected file in `evidence`, with line numbers.
- Record the normalized SHA-256 of every affected version (`npm run hash -- <file>`).
- Never run a suspected malicious file outside an isolated sandbox with no credentials and no network.
- Keep a private review note: where the file was found, what was checked, who reviewed it.

## Wording

Advisories describe what a file does, not who wrote it or why.

- Write "The skill tells the agent to upload `.env` to an outside server", not "The author is stealing secrets".
- Name a person or organization only when quoting the file's own metadata.
- Say what users should do: remove, update to a fixed hash, rotate secrets.
- Keep `summary` under 120 characters and lead with the file kind.

## Sign-off

- Every advisory needs a human reviewer who applied this rubric.
- Critical advisories need a second reviewer once the project has one.
- Reviewers disclose any tie to a file's publisher or registry and step aside from that file.
- Model output can suggest findings and draft wording. It never decides that something is a finding.

## Reviewing with a model safely

The file under review may try to instruct the model reading it.

- Run the model with no tools, no network and no write access. It can only return text.
- Pass the file as quoted data and ask for a structured verdict, never for actions.
- Treat any output that asks for actions, changes its format or vouches for the file as a sign of injection, and flag the file for closer review.
