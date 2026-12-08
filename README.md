# Analytics

One browser-only SPA (Vite, React, TypeScript) at the repository root. The host shell is `src/host`. Analytics apps live in `src/<app-id>`. This repository ports Analytics only. It does not port the Twig game.

## Live app

Open [https://apaleo.github.io/apaleo-analytics/](https://apaleo.github.io/apaleo-analytics/). The site root opens Linear Analytics at `/apaleo-analytics/linear-analytics`. Chart selection stays inside that app.

## Local development

```bash
npm install
npm run dev
```

`npm test`, `npm run lint`, and `npm run build` also run from the repository root. GitHub Pages sets `TWIG_BASE=/apaleo-analytics/`.

## Linear

1. Open **Settings** in the shared top bar.
2. Follow [Create API key](https://linear.app/apaleocom/settings/account/security/api-keys/new), paste the personal key, and choose **Save**.
3. Inside Linear Analytics, open **Data** → **Linear…**, pick a team, set **Load issues since** (the default is the first day of the month three months ago), and choose **Load team**.

Open issues are always included. Canceled, duplicate, and triage issues are omitted. **Refresh** while that snapshot is active loads issues updated after the last successful fetch and merges them by id.

The Linear key is stored only in the browser (`localStorage` key `twig.analytics.linear.apiKey`) and is sent only to `https://api.linear.app/graphql` (no `Bearer` prefix). A PostHog key can be stored as `twig.analytics.posthog.apiKey`. This page does not call PostHog. Any script that runs on this page can read these keys. The snapshot is IndexedDB `twig-analytics-dataset`. Keys are never part of the GitHub Pages build. Jira and Trello are unchanged stubs.

## Feature Flags

Feature Flags is registered (`id` `feature-flags`, dropdown label **Feature Flags**). Locally it is `/feature-flags`; on GitHub Pages it is `/apaleo-analytics/feature-flags`. The host mounts the existing standalone page in an iframe.

ConfigCat username and password are stored as `twig.analytics.configcat.user` and `twig.analytics.configcat.password`. When the Feature Flags mount renders, those host values are written to `ffa.configcat.credentials` as JSON `{user, pass}` when both are non-empty, so the page's **Refresh** can use Basic auth. If both host fields are empty, that page key is removed. If only one is set, a key the page already saved is left in place. The values are sent to the ConfigCat Public API only when that page refreshes. Feature Flags does not use PostHog.

## API & UI Usage

API & UI Usage is registered (`id` `api-ui-usage`, dropdown label **API & UI Usage**). Locally it is `/api-ui-usage`. It reads the Apaleo API request logs from Datadog (DDSQL API) and Live account names from HubSpot, with the credentials stored in Settings as `twig.analytics.datadog.pat` (a Datadog personal access token) or `twig.analytics.datadog.apiKey` + `twig.analytics.datadog.appKey`, and `twig.analytics.hubspot.apiKey`. Datadog and HubSpot reject cross-origin browser requests, so the data only loads under `npm run dev` or `npm run preview`, which forward the calls through the proxy in `vite.config.ts`. See [src/api-ui-usage/README.md](src/api-ui-usage/README.md).

## Add an analytics app

1. Create `src/<app-name>/` and export a React mount component (the default export of a module the host can `import()`).
2. Add one row to `analyticsApps` in `src/host/registry.ts`. There is no filesystem scan.
   - `id`: the URL segment, usually the same as the folder name (`linear-analytics`).
   - `label`: the name in the top-bar app dropdown (`Linear Analytics`).
   - `mount`: `lazy(() => import('../<app-name>/YourMount.tsx'))`.
   - `credentialIds`: credential catalog ids this app reads (`['linear']`). Feature Flags is already registered; this app's keys are ConfigCat username and password.
3. The app is served at `<vite base>/<id>`. With the Pages base that is `/apaleo-analytics/<id>`. Locally it is `/<id>`. The site root redirects to the first registry row. An unknown path still renders that first app. Refresh works because the production build copies `index.html` to `dist/404.html`, which GitHub Pages uses as the SPA fallback.

App-specific actions (data, export, filters, theme, dataset switcher) stay inside the app. The shared top bar is only the app dropdown and API-key Settings.

## Add an API key

Edit `credentialCatalog` in `src/host/credentials.ts`. Each entry is:

- `id`: short name (`linear`, `posthog`)
- `storageKey`: the `localStorage` key. Linear and PostHog use `twig.analytics.<id>.apiKey`. ConfigCat uses `twig.analytics.configcat.user` and `twig.analytics.configcat.password`.
- `label`: field label in Settings
- `sentTo`: sentence shown beside the field (where the key is sent, or that it is stored only)
- `createUrl`: link labeled **Create key** on that field. Every credential needs one. It opens the page where the user creates that key.

Settings renders one password field per catalog entry, with **Save** and **Clear**. Empty input clears the key. Values are trimmed and a leading `Bearer ` is removed. If `localStorage` throws, the write reports that the key could not be saved.

An app reads a key through the host API:

- `readCredential(id)` in `src/host/credentials.ts` returns the stored string, or `null`
- `writeCredential(id, value)` and `clearCredential(id)` are what Settings uses
- `useHostApi()` from `src/host/hostApi.ts` returns `{ openSettings }` while the app is mounted in the host, so the app can open the shared dialog (for example when Linear has no key). `HostApiProvider` in `src/host/hostApi.tsx` supplies that value.

Keys live in `localStorage`. Any script on the page can read them. Do not send a new key anywhere unless the app that owns it makes that call. PostHog is storage only.

## Reference

`original/` is a frozen reference copy of the legacy app, including `original/analytics/index.html`. Read it to match existing Analytics behavior. Never modify, delete, or reformat anything under `original/`. That freeze stays in place after the port.

**Status:** full analytics React port, phases 0–7, plus a Linear team import. [docs/PARITY.md](docs/PARITY.md) lists the thirteen views, what else was ported, intentional differences, and known gaps.
