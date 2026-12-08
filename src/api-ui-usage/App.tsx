import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { readCredential } from '../host/credentials.ts'
import { useHostApi } from '../host/hostApi.ts'
import './api-ui-usage.css'
import { pickAuth, type DatadogKeys } from './data/datadog.ts'
import { DATADOG_SITES, hasProxy, isDatadogSite, readDatadogSite, writeDatadogSite, type DatadogSite } from './data/endpoints.ts'
import { datadogQueries } from './data/queries.ts'
import {
  accountModules,
  accountTotals,
  activeThresholds,
  byType,
  daily,
  hours,
  modules,
  nameLookup,
  regular10,
  TARGET_DAYS,
  typeValue,
  type AccountTotalRow,
} from './data/transform.ts'
import { derive, useUsageData, type LoadState } from './data/useUsageData.ts'
import { toNumber } from './data/types.ts'
import { AccountModulesChart, DailyChart, HoursChart, ModulesChart, TypeChart } from './ui/charts.tsx'
import { fmt, moduleLabel, pct } from './ui/format.ts'

type Credentials = { ddPat: string | null; ddApi: string | null; ddApp: string | null; hubspot: string | null }

function readAll(): Credentials {
  return {
    ddPat: readCredential('datadog-pat'),
    ddApi: readCredential('datadog-api-key'),
    ddApp: readCredential('datadog-app-key'),
    hubspot: readCredential('hubspot'),
  }
}

/** Settings writes keys to localStorage in this same window, which fires no event, so check now and then. */
function useCredentials(): Credentials {
  const [credentials, setCredentials] = useState(readAll)
  useEffect(() => {
    const check = () =>
      setCredentials((current) => {
        const next = readAll()
        return next.ddPat === current.ddPat &&
          next.ddApi === current.ddApi &&
          next.ddApp === current.ddApp &&
          next.hubspot === current.hubspot
          ? current
          : next
      })
    const timer = window.setInterval(check, 1000)
    window.addEventListener('storage', check)
    window.addEventListener('focus', check)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('storage', check)
      window.removeEventListener('focus', check)
    }
  }, [])
  return credentials
}

export default function ApiUiUsageApp() {
  const host = useHostApi()
  const credentials = useCredentials()
  const [site, setSite] = useState<DatadogSite>(readDatadogSite)
  const [nonce, setNonce] = useState(0)
  const prompted = useRef(false)

  const datadogKeys: DatadogKeys | null = useMemo(() => {
    const auth = pickAuth(credentials.ddPat, credentials.ddApi, credentials.ddApp)
    return auth === null ? null : { auth, site }
  }, [credentials.ddPat, credentials.ddApi, credentials.ddApp, site])

  // Ask for the keys as soon as the app opens without them.
  useEffect(() => {
    if (datadogKeys === null && !prompted.current && host !== null) {
      prompted.current = true
      host.openSettings()
    }
  }, [datadogKeys, host])

  const data = useUsageData(datadogKeys, credentials.hubspot, nonce)
  const d = data.datadog

  const view = useMemo(() => {
    const top10 = derive([d.top_modules_raw], (raw) => accountModules(raw, 'desc'))
    const bottom10 = derive([d.bottom_modules_raw], (raw) => accountModules(raw, 'asc'))
    return {
      byType: derive([d.api_accounts, d.ui_accounts], byType),
      modules: derive([d.modules_live], modules),
      thresholds: derive([d.active_days], activeThresholds),
      daily: derive([d.daily_users], daily),
      hours: derive([d.hours], hours),
      regular: derive([d.regular_accounts], regular10),
      top10,
      bottom10,
      top10Accounts: mapState(top10, accountTotals),
      bottom10Accounts: mapState(bottom10, accountTotals),
      uiLive: (field: string) => derive([d.ui_accounts], (rows) => typeValue(rows, 'Live', field)),
      apiLive: derive([d.api_accounts], (rows) => typeValue(rows, 'Live', 'accounts')),
      peopleAll: derive([d.ui_totals], (rows) => (rows[0] ? toNumber(rows[0].users) : null)),
    }
  }, [d])

  const names = data.names.status === 'ok' ? nameLookup(data.names.data) : null
  const regularCut = mapState(view.thresholds, (rows) => rows.find((row) => row.min_days === TARGET_DAYS) ?? null)
  const topModule = mapState(view.modules, (rows) => (rows[0] ? moduleLabel(rows[0].module) : null))

  const errors = [
    ...new Set(
      [...Object.values(d), data.names]
        .filter((state): state is { status: 'error'; message: string } => state.status === 'error')
        .map((state) => state.message),
    ),
  ]
  const loading = Object.values(d).some((state) => state.status === 'loading') || data.names.status === 'loading'

  return (
    <div className="uu">
      <div className="uu-page">
        <div className="uu-head">
          <h1 id="title">Apaleo API &amp; UI usage</h1>
          <div className="uu-toolbar">
            <label>
              <span>Datadog site</span>
              <select
                value={site}
                onChange={(event) => {
                  if (!isDatadogSite(event.target.value)) return
                  writeDatadogSite(event.target.value)
                  setSite(event.target.value)
                }}
              >
                {DATADOG_SITES.map((entry) => (
                  <option key={entry} value={entry}>
                    {entry}
                  </option>
                ))}
              </select>
            </label>
            <button type="button" onClick={() => setNonce((value) => value + 1)} disabled={datadogKeys === null || loading}>
              {loading ? 'Loading…' : 'Refresh'}
            </button>
            {host !== null ? (
              <button type="button" className="uu-secondary" onClick={host.openSettings}>
                API keys
              </button>
            ) : null}
          </div>
        </div>

        {!hasProxy() ? (
          <p className="uu-banner">
            This build has no proxy. Datadog and HubSpot block requests sent straight from a web page, so the data will not
            load here. Run the app with <code>npm run dev</code> or <code>npm run preview</code>.
          </p>
        ) : null}

        {datadogKeys === null ? (
          <KeyPrompt credentials={credentials} onOpen={host?.openSettings} />
        ) : (
          <>
            {errors.length > 0 ? (
              <div className="uu-banner uu-banner--bad" role="alert">
                <p>Some data did not load:</p>
                <ul>
                  {errors.map((message) => (
                    <li key={message}>{message}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            {credentials.hubspot === null ? (
              <p className="uu-banner">
                Customer names come from HubSpot. Add a HubSpot private app token under API keys to show them.
              </p>
            ) : null}

            <p className="uu-takeaway" id="takeaway">
              In the last 14 days, <Num state={view.uiLive('accounts')} /> Live accounts used the Apaleo UI and{' '}
              <Num state={view.apiLive} /> Live accounts called the API. <Num state={view.peopleAll} /> different people
              signed in to the UI, and <Text state={topModule} /> is the most used module.
            </p>

            <div className="uu-cards" id="kpis">
              <Card id="kpi-ui-live" label="Live accounts using the Apaleo UI" note="Last 14 days">
                <Num state={view.uiLive('accounts')} />
              </Card>
              <Card id="kpi-api-live" label="Live accounts using the API" note="Last 14 days, any client except the UI">
                <Num state={view.apiLive} />
              </Card>
              <Card id="kpi-users-all" label="Unique people in the UI (all account types)" note="Last 14 days">
                <Num state={view.peopleAll} />
              </Card>
              <Card id="kpi-users-live" label="Unique people in the UI (Live accounts)" note="Last 14 days">
                <Num state={view.uiLive('users')} />
              </Card>
              <Card
                id="kpi-users-regular"
                label="Regular people in the UI (Live accounts, active on 5+ days)"
                note={
                  <>
                    <Text state={mapState(regularCut, (row) => (row ? pct(row.share_pct) : null))} /> of Live UI users, last
                    14 days
                  </>
                }
              >
                <Num state={mapState(regularCut, (row) => row?.users ?? null)} />
              </Card>
            </div>

            <h2 id="by-type">Accounts by account type</h2>
            <p className="uu-muted">
              Distinct accounts seen in the last 14 days. “Apaleo UI” is the Apaleo web app; “API” is every other client
              (partner apps, integrations and Apaleo’s own services). Requests that carry no account type are in the table but
              not in the chart.
            </p>
            <Loaded state={view.byType}>
              {(rows) => (
                <>
                  <TypeChart rows={rows} />
                  <Table
                    id="type-table"
                    head={['Account type', 'Apaleo UI accounts', 'API accounts', 'People in the UI']}
                    numeric={[false, true, true, true]}
                    rows={rows.map((row) => [row.type, fmt(row.ui_accounts), fmt(row.api_accounts), fmt(row.ui_users)])}
                  />
                </>
              )}
            </Loaded>

            <h2 id="regular">How regularly people use the UI</h2>
            <p className="uu-muted">
              Live accounts only. A person is active on a day if they made at least one request that day (UTC). The
              highlighted row is the cut-off for a regular user: active on at least {TARGET_DAYS} different days in the last 14.
            </p>
            <Loaded state={view.thresholds}>
              {(rows) => (
                <Table
                  id="active-table"
                  head={['Active days (at least)', 'People', 'Share of Live UI users']}
                  numeric={[true, true, true]}
                  rows={rows.map((row) => [String(row.min_days), fmt(row.users), pct(row.share_pct)])}
                  highlight={rows.findIndex((row) => row.min_days === TARGET_DAYS)}
                />
              )}
            </Loaded>
            <p className="uu-muted uu-gap">People active per day</p>
            <Loaded state={view.daily}>{(rows) => <DailyChart rows={rows} />}</Loaded>
            <p className="uu-muted" id="daily-caveat">
              The window is the last 14 days because Datadog keeps these request logs for 15 days, so nothing older can be
              counted. The first and last points are partial days (hollow dots), and a 14-day window touches 15 calendar days,
              so a person can show up to 15 active days.
            </p>

            <h2 id="regular-accounts">Top 10 Live accounts by regular UI users</h2>
            <p className="uu-muted">
              Accounts ranked by how many of their people were active on at least {TARGET_DAYS} different days (UTC) in the
              last 14, through the Apaleo UI. “All people” is everyone from that account who signed in at least once.
            </p>
            <Loaded state={view.regular}>
              {(rows) => (
                <Table
                  id="regular-table"
                  head={['#', 'Account', 'Customer', 'Regular people (5+ days)', 'All people', 'Regular share']}
                  numeric={[true, false, false, true, true, true]}
                  rows={rows.map((row) => [
                    String(row.rank),
                    row.code,
                    <Customer key="customer" code={row.code} names={names} />,
                    fmt(row.regular),
                    fmt(row.people),
                    pct(row.share_pct),
                  ])}
                />
              )}
            </Loaded>

            <h2 id="peak-hours">Peak hours of usage</h2>
            <p className="uu-muted">
              Requests from Live accounts through the Apaleo UI, added up by hour of the day over the last 14 days. Hours are
              UTC; Berlin time is one hour later in winter. The three busiest hours are shown in full colour.
            </p>
            <Loaded state={view.hours}>{(rows) => <HoursChart rows={rows} />}</Loaded>

            <h2 id="modules">Most used modules in the PMS</h2>
            <p className="uu-muted">
              Live accounts only, through the Apaleo UI, last 14 days. A module is the area of the Apaleo API that the UI
              called (for example, Bookings is /booking). Requests are API calls, not clicks, and “accounts” is how many Live
              accounts used the module at all.
            </p>
            <Loaded state={view.modules}>{(rows) => <ModulesChart rows={rows} />}</Loaded>

            <h2 id="top-accounts">Top 10 Live accounts and the modules they use most</h2>
            <p className="uu-muted">
              Ranked by number of UI requests in the last 14 days. Each bar shows how the account’s requests split across its
              5 most used modules.
            </p>
            <Loaded state={view.top10Accounts}>{(rows) => <AccountTable id="top-table" rows={rows} names={names} />}</Loaded>
            <Loaded state={view.top10}>
              {(rows) => (
                <AccountModulesChart
                  rows={rows}
                  names={names}
                  label="Share of requests by module for the 10 busiest Live accounts, top 5 modules each"
                />
              )}
            </Loaded>

            <h2 id="bottom-accounts">Bottom 10 Live accounts and the modules they use</h2>
            <p className="uu-muted">
              The Live accounts with the fewest UI requests in the last 14 days, counting only accounts with at least one
              request. Live accounts that never opened the UI in this period don’t appear in the logs at all, so they can’t be
              listed here.
            </p>
            <Loaded state={view.bottom10Accounts}>
              {(rows) => <AccountTable id="bottom-table" rows={rows} names={names} />}
            </Loaded>
            <Loaded state={view.bottom10}>
              {(rows) => (
                <AccountModulesChart
                  rows={rows}
                  names={names}
                  label="Share of requests by module for the 10 Live accounts with the fewest UI requests, top 5 modules each"
                />
              )}
            </Loaded>

            <details id="notes">
              <summary>How these numbers are counted</summary>
              <p>
                Everything comes from production logs of the Apaleo API in Datadog. An account is counted once if it made at
                least one authenticated request in the last 14 days. The UI is recognised by its client, apaleo-spa-bff. The
                API is every other client, which includes partner apps and Apaleo’s own services, so it is broader than
                third-party integrations alone.
              </p>
              <p>
                People are counted by user name and only where the request carried one. Account types come from the token,
                and requests without one are shown as “No type logged”.
              </p>
              <p>
                The UI backend’s request logs are stored for 15 days in Datadog, so every figure here covers the last 14 days,
                not a full month. Counts of accounts and people are therefore lower bounds for a longer period.
              </p>
            </details>
            <details id="queries">
              <summary>Queries</summary>
              {Object.entries(datadogQueries).map(([id, query]) => (
                <div key={id} className="uu-query">
                  <p>
                    <b>{query.title}</b> — {query.description}
                  </p>
                  <pre>{query.sql}</pre>
                </div>
              ))}
              <div className="uu-query">
                <p>
                  <b>Customer names</b> — HubSpot Accounts object (p3981662_accounts), every record with account_status = Live,
                  read through the CRM search API.
                </p>
              </div>
            </details>
            <p className="uu-muted uu-foot">
              Source: Datadog logs, service apaleo-ui-api, production, last 14 days (DDSQL); customer names from HubSpot.
              {data.loadedAt !== null ? ` Loaded ${new Date(data.loadedAt).toLocaleString()}.` : ''}
            </p>
          </>
        )}
      </div>
    </div>
  )
}

function KeyPrompt({ credentials, onOpen }: { credentials: Credentials; onOpen?: () => void }) {
  const half = credentials.ddApi !== null ? 'an application key' : credentials.ddApp !== null ? 'an API key' : null
  return (
    <section className="uu-prompt" aria-labelledby="uu-prompt-title">
      <h2 id="uu-prompt-title">Connect Datadog and HubSpot</h2>
      <p>
        This page reads the Apaleo API request logs from Datadog and customer names from HubSpot, using your own
        credentials. Add them under API keys; the page loads as soon as Datadog access is saved.
      </p>
      <ul>
        <li>
          <b>Datadog</b>: an Access Token (under Personal Settings, Access Tokens; simplest, needs no API key), or an API Key
          together with an Application Key (use the secret Key value, not the Key ID).
          {half !== null ? ` You have saved one key; add ${half} as well, or an Access Token instead.` : ''}
        </li>
        {credentials.hubspot === null ? <li>HubSpot private app token (optional, for customer names)</li> : null}
      </ul>
      <p className="uu-muted">
        Give the Datadog token or application key the <code>timeseries_query</code> scope; you also need read access to
        logs. The HubSpot token needs <code>crm.objects.custom.read</code>. Credentials stay in this browser’s localStorage.
      </p>
      {onOpen ? (
        <button type="button" onClick={onOpen}>
          Add API keys
        </button>
      ) : null}
    </section>
  )
}

function mapState<T, U>(state: LoadState<T>, fn: (value: T) => U): LoadState<U> {
  return state.status === 'ok' ? { status: 'ok', data: fn(state.data) } : state
}

function Num({ state }: { state: LoadState<number | null> }) {
  return <Text state={mapState(state, (value) => (value === null ? null : fmt(value)))} />
}

function Text({ state }: { state: LoadState<string | null> }) {
  if (state.status === 'loading') return <b className="uu-value uu-skeleton">—</b>
  return <b className="uu-value">{state.status === 'ok' && state.data !== null ? state.data : '—'}</b>
}

function Card({ id, label, note, children }: { id: string; label: string; note: ReactNode; children: ReactNode }) {
  return (
    <div className="uu-card" id={id}>
      <div className="uu-label">{label}</div>
      <div className="uu-big">{children}</div>
      <div className="uu-muted">{note}</div>
    </div>
  )
}

function Loaded<T>({ state, children }: { state: LoadState<T>; children: (data: T) => ReactNode }) {
  if (state.status === 'ok') return <>{children(state.data)}</>
  if (state.status === 'error') return <p className="uu-fail">This part did not load. The reason is at the top of the page.</p>
  if (state.status === 'loading') return <div className="uu-placeholder uu-skeleton" aria-busy="true" />
  return null
}

function Table({
  id,
  head,
  numeric,
  rows,
  highlight,
}: {
  id: string
  head: string[]
  numeric: boolean[]
  rows: ReactNode[][]
  highlight?: number
}) {
  return (
    <div className="uu-tablewrap">
      <table id={id}>
        <thead>
          <tr>
            {head.map((cell, index) => (
              <th key={cell} className={numeric[index] ? 'uu-num' : undefined}>
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, rowIndex) => (
            <tr key={rowIndex} className={rowIndex === highlight ? 'uu-target' : undefined}>
              {row.map((cell, index) => (
                <td key={index} className={numeric[index] ? 'uu-num' : undefined}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Customer({ code, names }: { code: string; names: Map<string, string> | null }) {
  const name = names?.get(code)
  return name ? <>{name}</> : <span className="uu-muted">—</span>
}

function AccountTable({ id, rows, names }: { id: string; rows: readonly AccountTotalRow[]; names: Map<string, string> | null }) {
  return (
    <Table
      id={id}
      head={['#', 'Account', 'Customer', 'UI requests']}
      numeric={[true, false, false, true]}
      rows={rows.map((row) => [String(row.rank), row.code, <Customer key="customer" code={row.code} names={names} />, fmt(row.requests)])}
    />
  )
}
