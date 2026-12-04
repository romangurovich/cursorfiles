# cursorfiles

Independent security advisories for AI agent config files: rules, skills, hooks, MCP configs and AGENTS.md.

Coding agents follow these files with the developer's access to code, secrets and the shell. A malicious one is written in plain English, so code scanners miss it, and each registry reviews only its own catalog. This project reviews files wherever they are published and posts what it finds as free, open advisories.

Not affiliated with Anysphere or Cursor. Covers files for all AI coding agents.

## What's here

| Path | What it is |
| --- | --- |
| [`advisories/`](advisories/) | The advisories, one OSV JSON file each. This repo is the master copy. |
| [`cli/`](cli/) | `npx cursorfiles audit`: checks a repository's agent config files against the advisories |
| [`scripts/`](scripts/) | Validate advisories, hash files, build the site, preview it |
| [`src/`](src/) | Validator and static site templates |
| [`docs/`](docs/) | [Review rubric](docs/RUBRIC.md), [disclosure policy](docs/DISCLOSURE.md), [advisory format](docs/FORMAT.md) |

## Check your files

```sh
npx cursorfiles audit            # the current repository
npx cursorfiles audit --home     # also user-level skills, rules and hooks
```

The advisory list is downloaded and matched locally. Nothing about your files is sent anywhere. You can also check a single file in the browser at cursorfiles.com/check/.

## Work on the site

Requires Node 20 or later. There are no dependencies to install.

```sh
npm test                 # run the test suite
npm run validate         # check every advisory
npm run build:example    # build dist/ with example data
npm run preview          # serve dist/ at http://localhost:4173
npm run build            # build dist/ from advisories/
```

The site is static: HTML pages, a JSON API and an RSS feed, with no server code. Pushes to `main` deploy to GitHub Pages through [`.github/workflows/pages.yml`](.github/workflows/pages.yml).

## Before the first deploy

- Set `repoUrl` in [`site.config.json`](site.config.json) to this repository's URL.
- Turn on private vulnerability reporting in the repository's security settings. The "Report a file" page links to it.
- In the repository's Pages settings, choose GitHub Actions as the source and add `cursorfiles.com` as the custom domain.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). To report a file, use [private reporting](SECURITY.md), not a public issue.

## License

Code: [Apache-2.0](LICENSE). Advisory data in `advisories/`: [CC BY 4.0](LICENSE-DATA.md).
