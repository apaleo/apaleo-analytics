import { datadogBaseUrl, type DatadogSite } from './endpoints.ts'
import { ApiError, describeFailure, type Row } from './types.ts'

/**
 * Either a personal access token on its own, or an API key paired with an application key.
 * Datadog accepts a PAT without an API key: https://docs.datadoghq.com/account_management/personal-access-tokens/
 */
export type DatadogAuth = { kind: 'pat'; token: string } | { kind: 'keys'; apiKey: string; appKey: string }

export type DatadogKeys = { auth: DatadogAuth; site: DatadogSite }

export function authHeaders(auth: DatadogAuth): Record<string, string> {
  return auth.kind === 'pat'
    ? { Authorization: `Bearer ${auth.token}` }
    : { 'DD-API-KEY': auth.apiKey, 'DD-APPLICATION-KEY': auth.appKey }
}

/** Prefers the personal access token; otherwise needs both keys. */
export function pickAuth(pat: string | null, apiKey: string | null, appKey: string | null): DatadogAuth | null {
  if (pat) return { kind: 'pat', token: pat }
  if (apiKey && appKey) return { kind: 'keys', apiKey, appKey }
  return null
}

export type TimeWindow = { from: number; to: number }

type DdsqlColumn = { name: string; type: string; values: unknown[] }

type DdsqlResponse = {
  data?: {
    attributes?: {
      state?: string
      queryId?: string
      query_id?: string
      columns?: DdsqlColumn[]
      warnings?: string[]
    }
  }
  errors?: ({ detail?: string; title?: string } | string)[]
}

const POLL_MS = 1500
const MAX_WAIT_MS = 180_000

/**
 * Runs one DDSQL statement and waits for its result.
 * POST /api/v2/ddsql/query/tabular returns either the result or a query id to poll at
 * POST /api/v2/ddsql/query/tabular/fetch.
 */
export async function runDdsql(sql: string, keys: DatadogKeys, window: TimeWindow, signal?: AbortSignal): Promise<Row[]> {
  const base = datadogBaseUrl(keys.site)
  let response = await post(
    `${base}/api/v2/ddsql/query/tabular`,
    {
      data: {
        type: 'ddsql_query_request',
        attributes: { query: sql, time: { from_timestamp: window.from, to_timestamp: window.to }, row_limit: 10000 },
      },
    },
    keys,
    signal,
  )
  const started = Date.now()
  while (response.data?.attributes?.state === 'running') {
    const queryId = response.data.attributes.query_id ?? response.data.attributes.queryId
    if (!queryId) throw new ApiError('Datadog', 'Datadog said the query is running but gave no id to poll.')
    if (Date.now() - started > MAX_WAIT_MS) throw new ApiError('Datadog', 'Datadog took more than 3 minutes to answer.')
    await wait(POLL_MS, signal)
    response = await post(
      `${base}/api/v2/ddsql/query/tabular/fetch`,
      { data: { type: 'ddsql_query_fetch_request', attributes: { query_id: queryId } } },
      keys,
      signal,
    )
  }
  const attributes = response.data?.attributes
  if (attributes?.state !== 'completed' || !Array.isArray(attributes.columns)) {
    throw new ApiError('Datadog', `Datadog returned no result (state: ${attributes?.state ?? 'unknown'}).`)
  }
  return columnsToRows(attributes.columns)
}

/** DDSQL answers column by column. TIMESTAMP and DATE values arrive as Unix milliseconds. */
export function columnsToRows(columns: readonly DdsqlColumn[]): Row[] {
  const count = columns.reduce((max, column) => Math.max(max, column.values.length), 0)
  const rows: Row[] = []
  for (let index = 0; index < count; index += 1) {
    const row: Row = {}
    for (const column of columns) row[column.name] = column.values[index] ?? null
    rows.push(row)
  }
  return rows
}

async function post(url: string, body: unknown, keys: DatadogKeys, signal?: AbortSignal): Promise<DdsqlResponse> {
  let response: Response
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...authHeaders(keys.auth),
      },
      body: JSON.stringify(body),
      signal,
    })
  } catch (error) {
    throw describeFailure('Datadog', error)
  }
  const text = await response.text()
  let json: DdsqlResponse = {}
  try {
    json = text.length > 0 ? (JSON.parse(text) as DdsqlResponse) : {}
  } catch {
    // Fall through: the status code decides the message below.
  }
  if (!response.ok) {
    const detail = (json.errors ?? [])
      .map((entry) => (typeof entry === 'string' ? entry : (entry.detail ?? entry.title ?? '')))
      .filter((entry) => entry.length > 0)
      .join(' ')
    throw new ApiError('Datadog', datadogStatusMessage(response.status, detail || text.slice(0, 200), keys.auth.kind), response.status)
  }
  return json
}

function datadogStatusMessage(status: number, detail: string, kind: DatadogAuth['kind']): string {
  if (status === 401 || status === 403) {
    const what =
      kind === 'pat'
        ? 'the personal access token. Check that it has not expired, that it has the timeseries_query scope, and the Datadog site'
        : 'the keys. Check the API key, the application key and the Datadog site. A scoped application key needs the timeseries_query scope'
    return `Datadog refused ${what}. You also need read access to logs.${detail ? ` ${detail}` : ''} (${status})`
  }
  if (status === 429) return 'Datadog rate-limited the queries (429). Wait a minute and refresh.'
  return `Datadog answered ${status}.${detail ? ` ${detail}` : ''}`
}

function wait(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms)
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(timer)
        reject(signal.reason ?? new DOMException('Aborted', 'AbortError'))
      },
      { once: true },
    )
  })
}
