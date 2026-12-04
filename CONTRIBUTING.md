# Contributing

## Reporting a file

Report suspect rules, skills, hooks or MCP configs privately, as described in [SECURITY.md](SECURITY.md). Public issues tip off the author before a review is done.

## Adding an advisory (reviewers)

1. Review the file against [docs/RUBRIC.md](docs/RUBRIC.md). Never run it outside an isolated sandbox.
2. Hash every affected version: `npm run hash -- path/to/file`.
3. Create `advisories/<year>/CFA-<year>-<next number>.json` following [docs/FORMAT.md](docs/FORMAT.md).
4. Follow [docs/DISCLOSURE.md](docs/DISCLOSURE.md) for when it can be published.
5. Run `npm run validate` and `npm test`.
6. Open a pull request. Another reviewer approves it before merge.

Until an accidental flaw's 30-day window ends, keep its advisory in a private fork or draft security advisory, not in a public branch.

## Changing the code

- Keep the project free of runtime and build dependencies. Node's standard library is enough, and every dependency is something to audit.
- Everything rendered from advisory data must be escaped. Never render advisory text as HTML or Markdown.
- Add or update tests in `test/` for any behaviour you change.

## Independence

Reviewers disclose any tie to a file's publisher or registry and step aside from that file. No contribution is accepted in exchange for payment, early access or a softer finding.
