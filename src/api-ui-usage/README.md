# API & UI Usage

How Apaleo customers use the Apaleo UI and the API over the last 14 days: Live accounts in the UI and the API, unique and regular people, daily activity, peak hours, the most used PMS modules, and the busiest and quietest Live accounts with their top modules. A port of the claude.ai dashboard "Apaleo API & UI usage".

Registered as `api-ui-usage` (dropdown label **API & UI Usage**). Locally it is `/api-ui-usage`.

## Run it

```bash
npm install
npm run dev
```

Open `/api-ui-usage`. Without keys the app opens **Settings** and shows what it needs:

| Key | Where to create it | Needs |
| --- | --- | --- |
| **Either** Datadog personal access token | Personal Settings → Personal Access Tokens | `timeseries_query` scope; you need read access to the `apaleo-ui-api` logs. Needs no API key. |
| **or** Datadog API key | Organization Settings → API Keys (needs the right to create organization keys) | — |
| **and** Datadog application key | Organization Settings → Application Keys | `timeseries_query` scope if scoped; its owner needs read access to the `apaleo-ui-api` logs |
| HubSpot private app token (optional) | Settings → Integrations → Private apps (portal 3981662) | `crm.objects.custom.read` |

Pick the **Datadog site** in the app (default `datadoghq.com`). The page loads once a personal access token, or both an API key and an application key, are saved. A token is sent as `Authorization: Bearer`; the key pair as `DD-API-KEY` and `DD-APPLICATION-KEY`. Without a HubSpot token everything loads except the customer names.

## Why it needs the dev or preview server

Datadog and HubSpot reject cross-origin requests from a web page. `npm run dev` and `npm run preview` forward the calls through the Vite proxy in `vite.config.ts` (`/proxy/datadog/<site>/api/v2/ddsql/...` and `/proxy/hubspot/crm/v3/objects/...`; any other path is rewritten to a harmless path that does nothing). The browser sends the keys with each request and the proxy stores nothing. The GitHub Pages build has no proxy, so there the page explains that it can't load data.

## Data

| File | What it does |
| --- | --- |
| `data/queries.ts` | The ten DDSQL statements, one per dataset of the original dashboard, written against the `dd.logs(filter => …, columns => …)` table function. |
| `data/datadog.ts` | Runs a statement with `POST /api/v2/ddsql/query/tabular`, polls `/fetch` while it runs, and turns the column-major answer into rows. |
| `data/hubspot.ts` | Reads every Live account's code and name from the HubSpot Accounts object (`p3981662_accounts`) with the CRM search API, 200 per page. |
| `data/transform.ts` | The dashboard's calculations: UI vs API per account type, module ranking (under 1,000 requests dropped), top and bottom 10 accounts with module shares, active-day thresholds, daily users, regular-user ranking. |
| `data/useUsageData.ts` | Loads every dataset on its own (four Datadog queries at a time), so one failure leaves the rest of the page drawn. |
| `ui/charts.tsx` | SVG charts with tooltips, sized to their container. |

Figures cover the last 14 days because the UI backend's request logs are kept for 15 days in Datadog. HubSpot customer names now cover all Live accounts (the original read at most 1,000).
