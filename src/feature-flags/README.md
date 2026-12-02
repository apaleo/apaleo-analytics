# Feature Flag Accounts

A single-page app showing which accounts have each packaged feature flag switched on in ConfigCat (Main Config V2), per environment (Production, Staging). Built for Account Management for the pricing package allocation.

Published on claude.ai: https://claude.ai/artifact/3XTmuTQjuf2odnrtUUjtpo

## Files

| Path | What it is |
| --- | --- |
| `src/template.html` | The page source, with placeholders for the data (`let DATA=/*@DATA@*/null;`, `let ASOF="@ASOF@";`, `const TPL="@TPL@";`). Edit this one. |
| `build.py` | Fills the template from a ConfigCat JSON export and writes `dist/`. |
| `dist/feature-flag-accounts.html` | Page content as published to claude.ai (the host adds the `<html>`/`<head>` wrapper). |
| `dist/feature-flag-accounts-standalone.html` | Full HTML document to open directly in a browser. |
| `test/roundtrip.js` | Checks that saving new data from the page keeps the data, date and template intact over two saves. |

## Build

```
python build.py path/to/configcat-export.json
node test/roundtrip.js
```

The date shown on the page comes from the export's file name (`..._YYYYMMDDhhmmss.json`), or pass `--asof "2 Dec 2026"`.

## Flags

Defined in `FLAGS` at the top of the script in `src/template.html`: staffFacingAgent, cohostWritesEnabled, operatingModelManager, fluidDashboard, enableDataplatformApiAccess, singleSignOn, customUserRoles, ipAllowlistingEnabled. MCP read/write has no flag; it is granted through the MCP Read and MCP Manage roles.

An account counts as enabled when a targeting rule that serves `true` has an `AccountCode` or `Identifier` condition with IS ONE OF, EQUALS or CONTAINS ANY OF. A flag whose default is `true` shows as "All accounts".

## Refreshing data in the page

- **Load export file**: pick a new ConfigCat JSON export. Works everywhere.
- **Refresh data**: asks for ConfigCat Public API credentials (Basic auth, stored in the browser's localStorage) and reads `/v1/products`, `/v1/products/{id}/configs`, `/v1/products/{id}/environments` and `/v2/configs/{configId}/environments/{environmentId}/values`. On claude.ai the page cannot call outside sites, so this only works from the standalone file, and only if ConfigCat allows browser (CORS) requests. Not yet tested against the live API.

When opened on claude.ai by an editor, a refresh republishes the page for everyone (the page rebuilds itself from the embedded `TPL` template). Elsewhere it only updates the current view.
