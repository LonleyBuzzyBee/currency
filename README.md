# CurrencyLens

A financial research dashboard for comparing international currency reference rates, exploring historical movements, and converting amounts. This is a modernization of [Mai C.'s original 2020 Currency Converter](https://github.com/LonleyBuzzyBee/currency/tree/master).

![CurrencyLens dashboard preview](docs/dashboard.png)

*Dashboard screenshot captured during development. Rates shown are dated reference observations, not live market quotes.*

## Features

- Select a base and quote currency from 24 curated currencies and reverse the pair.
- Explore 7-day, 30-day, 90-day, and 365-day historical exchange-rate charts with period change, high, low, start and end.
- Build a local watchlist, compare the latest available observations, and export historical data as CSV.
- Convert amounts and optionally save up to 30 recent conversions on the current browser. No account or sign-in is required.
- Responsive and keyboard-friendly dashboard, loading, unavailable-data, cached-data and empty states.
- SQLite-backed server cache with bounded retention and request deduplication.

## Stack

| Layer | Technologies |
| --- | --- |
| Frontend | React, TypeScript, Vite, Tailwind CSS, Recharts, Lucide |
| Backend | Node.js 24, Express |
| Data | [Frankfurter v2](https://frankfurter.dev/) reference-rate API, SQLite (node:sqlite), browser localStorage |
| Security | Helmet, request rate limiting, allowlisted query parameters, parameterized SQL |
| Quality | Node test runner, TypeScript compiler, npm audit, GitHub Actions configuration |
| Deployment | Render web service configuration |

## Local development

Use Node.js 24 (the project was tested with 24.24.0).

```bash
git clone https://github.com/LonleyBuzzyBee/currency.git
cd currency
git switch refactor/currency-lens
npm ci
npm run dev
```

Open the Vite URL printed by the terminal (normally http://localhost:5173). Vite proxies `/api` requests to Express on port 3001. No upstream API key is needed.

Production-style local run:

```bash
npm run build
npm start
```

Open http://localhost:3001. The Express server serves the built frontend and API from the same origin.

## Architecture

```text
React / TypeScript UI
        |
        | Same-origin HTTP /api
        v
Express + Helmet + rate limiter
        |
        | Strict currency and range validation
        v
Rate service --> SQLite cache (parameterized queries)
        |
        | HTTPS to a fixed host, 8-second timeout
        v
Frankfurter reference-rate API
```

The cache uses a 15-minute refresh TTL. An upstream error may return an explicitly labeled cached response up to seven days old. If no usable cache exists, the API returns a controlled error; it never invents an exchange rate. The cache is pruned to at most 1,000 entries. Browser storage holds only favorites and conversions; those records never go to the backend.

### API

| Endpoint | Purpose |
| --- | --- |
| `GET /api/health` | Liveness check |
| `GET /api/currencies` | Supported currencies |
| `GET /api/rates?base=USD` | Latest reference rates relative to USD |
| `GET /api/history?base=USD&quote=EUR&days=30` | Historical observations for a pair |

Rates and history return `{ data, fetchedAt, stale }`. Each row contains `date`, `base`, `quote`, and numeric `rate`. Invalid parameters return 400; unavailable upstream data without a usable cache returns 503.

## Security and privacy

- Only supported currency codes and four bounded history windows are accepted, with no user-specified upstream hosts.
- Provider payloads are checked for valid currency pairs, dates and positive finite rates.
- The SQLite cache uses bound SQL parameters rather than interpolated input.
- API requests are limited to 100 per minute per client on each process. In a scaled deployment, a shared limiter store would be needed.
- Security headers and a restrictive same-origin content security policy are enabled.
- No API credentials are stored in client code, and environment files and SQLite cache files are ignored by Git.
- The app is read-only with respect to market data; there are no trades, payments, authentication credentials or user accounts.
- Watchlists and conversion history persist in browser storage, not in a cloud account. Shared-device users can remove local records.

## Verification

```bash
npm test
npm run build
npm audit --audit-level=high
```

Tests cover validation, calendar bounds, provider data parsing, distinct CNY and KRW rates, cache refresh/fallback, request deduplication and HTTP routing/headers. Provider tests use deterministic fixtures; the dashboard was also manually exercised with the actual provider.

## Deployment on Render

Create a **Web Service** (not a static site) using this repository and the `refactor/currency-lens` branch, or your preferred merged production branch. Choose Node and the free instance type for a portfolio demonstration. Configure:

| Setting | Value |
| --- | --- |
| Build command | `npm ci --include=dev && npm run build` |
| Start command | `npm start` |
| Health check path | `/api/health` |
| Node version | `24.24.0` |
| Environment | `NODE_ENV=production` |

The included `render.yaml` can also be used with a Render Blueprint. Render assigns the HTTPS domain after deployment. Its free filesystem is ephemeral: the SQLite cache may reset on a restart or deploy; rates will be fetched again as needed. The user's locally saved browser conversions remain on that browser. Free services may temporarily sleep when idle. For a more durable cache, a paid persistent disk or shared database would be needed.

## Data limitations

CurrencyLens displays provider reference observations and their dates, not streaming bid/ask quotes, executable trading prices or bank transfer fees. Availability and history vary by currency. The converter is for research and illustration, not trading or financial advice.

## Original project and license

Original Currency Converter by Mai C., April 2020 (MIT). This update replaces the original jQuery and Webpack application with a typed full-stack dashboard. The original code and commit history remain available on the repository's original branch.

Licensed under the MIT license.
