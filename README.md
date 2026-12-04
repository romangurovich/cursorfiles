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
npm run deploy           # build and deploy to cursorfiles.com (Node 22.12+)
```

## Hosting

The site is static: HTML pages, a JSON API and an RSS feed, with no server code. It is served by a Cloudflare Worker with static assets, configured in [`wrangler.jsonc`](wrangler.jsonc), on `cursorfiles.com` and `www.cursorfiles.com`. The build writes a `_headers` file that adds security headers to every response and lets other sites read the API.

`npm run deploy` runs a pinned Wrangler 4 through `npx`, so nothing is added to the project. It needs Node 22.12 or later and a `wrangler login`.

Pushes to `main` deploy automatically through [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) once these repository secrets exist:

- `CLOUDFLARE_API_TOKEN`: an API token made from the "Edit Cloudflare Workers" template
- `CLOUDFLARE_ACCOUNT_ID`: the Cloudflare account ID

Without them, the workflow still runs the tests and skips the deploy.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). To report a file, use [private reporting](SECURITY.md), not a public issue.

## License

Code: [Apache-2.0](LICENSE). Advisory data in `advisories/`: [CC BY 4.0](LICENSE-DATA.md).
