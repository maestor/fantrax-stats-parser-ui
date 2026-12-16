# Development

[README](../README.md) covers installation; [AGENTS](../AGENTS.md) owns review/commit rules. Use [package.json](../package.json) for exact commands and engine versions.

## API and deployment

Development defaults to `http://localhost:3000`. Production uses `/api`.

Vercel selects the Node.js version for builds and functions from `engines.node` in [package.json](../package.json).

Vercel rewrites `/api/<path>` to [api/proxy.js](../api/proxy.js), which forwards allowed read endpoints via GET/OPTIONS, injects the server-side API key, strips client Authorization, and suppresses upstream Set-Cookie.

When adding an API endpoint used by the frontend, update the proxy allowlist and cover forwarding in [api/proxy.spec.js](../api/proxy.spec.js). Local development calls the backend directly and E2E API fixtures bypass the proxy. A production `404` with `{"error":"Path not allowed"}` means the proxy rejected the path before contacting the backend; deploy the frontend with the updated allowlist.

| Vercel variable | Value |
| --- | --- |
| `API_URL` | Absolute backend base URL |
| `API_KEY` | Backend secret; never put it in browser configuration |
| `ALLOWED_ORIGINS` | Comma-separated origins; wildcard supported, no paths |
| `RATE_LIMIT_MAX` | Optional per-IP limit, default 120 |
| `RATE_LIMIT_WINDOW_SEC` | Optional limit window, default 60 seconds |

Example origins: `https://ffhl-stats.vercel.app,https://ffhl-stats-*-development.vercel.app`. Redeploy after changing environment variables.

Do not add `"type": "module"` to this UI package: it breaks the Vercel proxy. Use `.mjs` for individual ESM config files. The sibling API has its own package-level ESM setup.

## Local API

Check listeners with `lsof -nP -iTCP:3000 -sTCP:LISTEN` and check API health with `curl -fsS http://localhost:3000/health`. If a sandboxed request fails against an existing listener, retry outside the sandbox before treating it as unavailable.

Start the sibling API from `../node-fantrax-stats-parser` using its existing local setup. Use port 3000 when free, or choose a free port such as 3001 when another session owns 3000. Use the single-server command for agent-run checks so it is straightforward to stop afterward.

```sh
PORT=3001 node --import tsx src/server.ts
```

Wait for `curl -fsS http://localhost:3001/health` to succeed and verify a data endpoint needed for the task. The [API quick start](../../node-fantrax-stats-parser/README.md#quick-start) covers dependency and local data setup if the checkout needs it.

From the UI repository, use the matching API URL. Omit the override for port 3000.

```sh
FFHL_DEV_API_URL=http://localhost:3001 npm run e2e
FFHL_DEV_API_URL=http://localhost:3001 FFHL_DEV_UI_PORT=4201 npm run e2e  # if 4200 is busy
npm start -- --define 'FFHL_DEV_API_URL="http://localhost:3001"'        # standalone UI
FFHL_DEV_API_URL=http://localhost:3001 npm run e2e:capture-fixtures     # when refreshing fixtures
```

Stop only the processes you started for the checks. Leave existing listeners running.

## API types

The sibling API's `openapi.yaml` owns the contract. `npm run generate:types` uses the pinned generator in package.json and the **hosted** `/openapi.json`, writing `src/app/services/api.types.generated.ts`. Do not hand-edit generated types. Ensure the source schema includes the intended backend change before regeneration; see [API contract maintenance](../../node-fantrax-stats-parser/docs/development.md#openapi-contract).

## Build and performance

`npm start` uses live reload with HMR disabled because of deferred blocks. `npm run build` sets its own larger Node heap and outputs to `dist/fantrax-stats-parser-ui/`.

[angular.json](../angular.json) owns bundle/style budgets. Investigate warnings: identify growth, prefer lazy-loading or removing duplicated styles, and raise a budget only when justified by product scope. Document intentional threshold changes.

`npm run perf:audit` builds and serves production output, mocks API traffic with E2E fixtures, and audits `/`, `/career/players`, `/leaderboards/regular` at desktop/mobile sizes. It reports LCP, CLS, an interaction-delay proxy, and layout-shift sources. The interaction metric is not field INP; use this for local regressions, not public-score claims. It stays outside verify.

## PWA

Deploy the [API snapshot reader](../../node-fantrax-stats-parser/docs/snapshots.md#stats-publication-and-recovery) first. Purge any old long-lived proxy cache entries at cutover. The proxy uses private, revalidation-required caching for successful stats responses. It forwards If-None-Match, ETag and x-stats-data-source. A matching validator returns an empty 304 and the browser supplies the cached body. An older upstream without validators still returns a normal body.

The first network-first data group limits player and goalie fallback to 30 seconds when the network fails or takes over ten seconds. Other API paths keep their existing fallback. See [stats freshness](services.md#stats-freshness) for application caching.

The service worker registers only in production. Manifest/icons: `public/manifest.webmanifest`, `public/icons/`; caching: `ngsw-config.json`.

```sh
npm run build
cd dist/fantrax-stats-parser-ui/browser
python3 -m http.server 8080
```

Open `http://localhost:8080` and inspect Application → Manifest/Service Workers. This checks the shell/installability; stats still need API connectivity. Clear site data or reinstall if cached icons/manifest remain stale. Regenerate placeholder icons with `python3 scripts/generate-pwa-icons.py`.

## SEO and prerendering

When adding/renaming a public route, update:

- `src/app/app.routes.ts`: translated `sectionKey` / `tabKey` metadata.
- `src/app/app.routes.server.ts`: prerender eligibility for fixed public routes; dynamic player/goalie cards remain client-rendered.
- `public/sitemap.xml`: crawlable routes; `public/robots.txt` for crawler policy.

`SeoService` updates metadata after navigation/language changes. `/` uses `FFHL tilastopalvelu`; section titles append translated section/tab names. Loaded career profiles use `FFHL-ura - <name> (<position>)` and a player-specific description for document, Open Graph, and Twitter metadata. `src/index.html` supplies fallback social metadata. Prerendering uses `ServerTranslateLoader` with bundled Finnish translations and skips live API requests; browser hydration fetches stats.

Career-profile requests on Vercel are rewritten to [api/career-page.js](../api/career-page.js), which injects metadata into the built `index.csr.html` before returning it. This lets sharing crawlers read the player name and position without running JavaScript. The handler uses the existing server-only `API_URL` / `API_KEY`; `vercel.json` bundles the shell with the function. Finnish career metadata templates live in `public/i18n/fi.json` and are shared with the browser. Canonical and Open Graph URLs use the API name and ID, excluding browse query parameters. Successful HTML responses cache at the CDN for an hour; API failures return an uncached app shell, and missing profiles return a non-indexable 404 shell. The Angular dev server does not run this Vercel handler.

## Local tooling

See [testing](testing.md) for Playwright, fixtures, and local resource rules and [styling](styling.md) for light/dark validation.

Project-local workflow skills are vendored from `maestor/agent-skills`; update from that source instead of copying generic guidance into these docs.
