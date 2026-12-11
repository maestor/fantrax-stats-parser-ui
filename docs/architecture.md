# Architecture

## Routes and shells

[app.routes.ts](../src/app/app.routes.ts) owns exact routes, redirects, and SEO metadata.

| Surface | Responsibility |
| --- | --- |
| `AppComponent` | Shared header/settings drawer, skip link, subtitle, footer readiness, global shortcuts, lazy help/navigation overlays, PWA update UX |
| `DashboardShellComponent` | Lazy player/goalie/category stats tabs and player comparison bar for `/`, `/player-stats`, `/goalie-stats`, `/category-stats`, and direct player/goalie links |
| Browse routes | `/career/*`, `/draft/*`, `/leaderboards/*` render under the root shell with the base drawer and without dashboard startup work |
| Direct cards | `/player/:teamSlug/:playerSlug[/:season]` and goalie equivalent synchronize background stats and dialog state |

Career includes virtualized player/goalie lists, detail pages at `/career/players/:slug` and `/career/goalies/:slug`, and paged highlights. Career slugs use `playername-id` (for example `/career/players/jamie-benn-00qs7`); the ID remains the lookup key. ID-only and stale-name links normalize to the current name with history replacement, and copied/profile links use the readable form. Detail pages cover all FFHL teams with local report scope independent of dashboard settings. Draft includes entry/opening history, expansion selections, and statistics. Leaderboards include regular season, playoffs, transactions, and finals. The team category dashboard is the third stats tab, but uses a bounded team-only settings drawer and does not initialize player or goalie tables.

## Where code belongs

| Path | Owns |
| --- | --- |
| `src/app/base/` | Navigation and footer primitives |
| `src/app/{dashboard-stats,category-stats}/` | Shared skater and goalie stats view, and the separate category stats view |
| `src/app/{career,draft,leaderboards}/` | Browse features |
| `src/app/{player-route,goalie-route}/` | Direct-card route resolution |
| `src/app/services/` | Shared state, HTTP/cache, platform, SEO, persistence |
| `src/app/shared/` | Reusable UI, utilities, component Sass mixins |
| `src/styles/`, `src/theme.scss` | Global style partials and theme tokens |
| `api/proxy.js` | Production Vercel API proxy |
| `public/` | Finnish translations, PWA assets, robots and sitemap |
| `e2e/` | Playwright specs, page objects, fixtures and capture tooling |
| `scripts/` | Performance/style audits and maintenance tools |

Specs live near app source. Consult [components](components.md) and [services](services.md) for responsibilities; read implementations for exact APIs. Runtime configuration is in `src/environments/`, Angular build/test configuration in `angular.json`.

Data flows from the backend through `ApiService`/`CacheService` into feature containers. Team/filter/settings signals drive synchronous UI reads; RxJS handles asynchronous composition and compatibility streams. `StatsService` transforms fetched totals into per-game values.
