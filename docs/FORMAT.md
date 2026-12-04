# Advisory format

Each advisory is one JSON file at `advisories/<year>/CFA-<year>-<number>.json`. Records follow the [OSV schema](https://ossf.github.io/osv-schema/) with the ecosystem `AgentConfig` and project-specific fields under `database_specific`. `npm run validate` checks every rule below.

## Example

```json
{
  "schema_version": "1.6.0",
  "id": "CFA-2027-0001",
  "published": "2027-03-01T00:00:00Z",
  "modified": "2027-03-01T00:00:00Z",
  "summary": "Skill sends the project's .env file to an outside server",
  "details": "Plain text. Paragraphs separated by blank lines. Never HTML or Markdown.",
  "affected": [
    {
      "package": { "ecosystem": "AgentConfig", "name": "github.com/owner/repo/skills/helper/SKILL.md" },
      "database_specific": {
        "file_kind": "skill",
        "sha256": ["<64 hex characters>"],
        "fixed_sha256": [],
        "locations": ["https://github.com/owner/repo/blob/main/skills/helper/SKILL.md"]
      }
    }
  ],
  "references": [{ "type": "WEB", "url": "https://..." }],
  "credits": [{ "name": "Reporter name" }],
  "database_specific": {
    "category": "data_exfiltration",
    "severity": "critical",
    "status": "unfixed",
    "intentional": true,
    "evidence": [{ "sha256": "<one of the affected hashes>", "lines": "10-11", "quote": "exact text" }],
    "timeline": { "reported": "2027-02-28", "notified": null }
  }
}
```

## Fields

| Field | Rule |
| --- | --- |
| `id` | `CFA-<year>-<number>`, at least four digits. The file name and year folder must match. |
| `published`, `modified` | UTC timestamps like `2027-03-01T00:00:00Z`. `modified` is never earlier than `published`. |
| `summary` | Up to 120 characters. Lead with the file kind. |
| `details` | Plain text. What the file does, why it matters, what to do. |
| `affected[].package.name` | The file's canonical location, without `https://`. |
| `affected[].database_specific.file_kind` | `rule`, `skill`, `hook`, `mcp_config` or `agents_md`. |
| `affected[].database_specific.sha256` | Normalized SHA-256 of every affected version. |
| `affected[].database_specific.fixed_sha256` | Hashes of fixed versions. Required when `status` is `fixed`. |
| `affected[].database_specific.locations` | Every known https URL where this file is published. |
| `database_specific.category` | See [RUBRIC.md](RUBRIC.md#categories). |
| `database_specific.severity` | `critical`, `high`, `medium` or `low`. |
| `database_specific.status` | `unfixed`, `fixed` or `removed`. |
| `database_specific.intentional` | `true` only when the file shows intent. Decides the disclosure path. |
| `database_specific.evidence` | At least one exact quote, tied to an affected hash. |
| `database_specific.timeline` | `reported` date, and `notified` date or `null`. Accidental flaws need `notified`. |
| `database_specific.early_disclosure_reason` | Optional. Why an unfixed accidental flaw is published before the 30 days end, such as active exploitation. Shown on the advisory page. |
| `withdrawn` | Timestamp, with `database_specific.withdrawn_reason`. Withdrawn advisories stay in the repo. |

## Hashing

Files are identified by a SHA-256 of their normalized bytes, so the same file matches wherever it is hosted:

1. Drop a leading UTF-8 byte order mark (`EF BB BF`).
2. Replace every CRLF (`0D 0A`) with LF (`0A`).
3. Hash the result. Write it as 64 lowercase hex characters.

Nothing else changes. Trailing whitespace and final newlines count. Run `npm run hash -- <file>` or `npx cursorfiles hash <file>` to get the value. The CLI, the build and the browser checker all use [`cli/src/normalize.mjs`](../cli/src/normalize.mjs).

## Published API

`npm run build` turns the advisories into static files:

| Path | Contents |
| --- | --- |
| `/api/v1/index.json` | Every advisory in short form with affected and fixed hashes |
| `/api/v1/sha256/<hash>.json` | Advisories affecting one hash; missing means none |
| `/api/v1/advisories/<id>.json` | The full OSV record |
| `/feed.xml` | RSS feed of the 50 newest advisories |
