import { useEffect, useState } from 'react'
import { runDdsql, type DatadogKeys } from './datadog.ts'
import { fetchLiveAccountNames, type AccountName } from './hubspot.ts'
import { datadogQueries, datadogQueryIds, WINDOW_DAYS, type DatadogQueryId } from './queries.ts'
import { isAbort, type Row } from './types.ts'

export type LoadState<T> =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ok'; data: T }
  | { status: 'error'; message: string }

export type UsageData = {
  datadog: Record<DatadogQueryId, LoadState<Row[]>>
  names: LoadState<AccountName[]>
  /** When the current round of queries started. */
  loadedAt: number | null
}

/** How many DDSQL queries run at the same time. */
const CONCURRENCY = 4

function allDatadog(state: LoadState<Row[]>): Record<DatadogQueryId, LoadState<Row[]>> {
  return Object.fromEntries(datadogQueryIds.map((id) => [id, state])) as Record<DatadogQueryId, LoadState<Row[]>>
}

const IDLE: UsageData = { datadog: allDatadog({ status: 'idle' }), names: { status: 'idle' }, loadedAt: null }

/**
 * Loads every dataset of the dashboard. Each one loads and fails on its own, so one bad query
 * leaves the rest of the page drawn. `nonce` reruns everything.
 */
export function useUsageData(datadog: DatadogKeys | null, hubspotToken: string | null, nonce: number): UsageData {
  const [data, setData] = useState<UsageData>(IDLE)

  // `datadog` must keep its identity between renders (the app memoizes it), or every render reloads.
  useEffect(() => {
    const keys: DatadogKeys | null = datadog
    if (keys === null) {
      setData((current) => ({ ...current, datadog: allDatadog({ status: 'idle' }), loadedAt: null }))
      return
    }
    const controller = new AbortController()
    const to = Date.now()
    const window = { from: to - WINDOW_DAYS * 86_400_000, to }
    setData((current) => ({ ...current, datadog: allDatadog({ status: 'loading' }), loadedAt: to }))

    const queue = [...datadogQueryIds]
    const worker = async () => {
      for (let id = queue.shift(); id !== undefined; id = queue.shift()) {
        const queryId = id
        try {
          const rows = await runDdsql(datadogQueries[queryId].sql, keys, window, controller.signal)
          if (controller.signal.aborted) return
          setData((current) => ({ ...current, datadog: { ...current.datadog, [queryId]: { status: 'ok', data: rows } } }))
        } catch (error) {
          if (controller.signal.aborted || isAbort(error)) return
          const message = error instanceof Error ? error.message : String(error)
          setData((current) => ({ ...current, datadog: { ...current.datadog, [queryId]: { status: 'error', message } } }))
        }
      }
    }
    for (let index = 0; index < CONCURRENCY; index += 1) void worker()
    return () => controller.abort()
  }, [datadog, nonce])

  useEffect(() => {
    if (hubspotToken === null) {
      setData((current) => ({ ...current, names: { status: 'idle' } }))
      return
    }
    const controller = new AbortController()
    setData((current) => ({ ...current, names: { status: 'loading' } }))
    fetchLiveAccountNames(hubspotToken, controller.signal).then(
      (names) => {
        if (!controller.signal.aborted) setData((current) => ({ ...current, names: { status: 'ok', data: names } }))
      },
      (error: unknown) => {
        if (controller.signal.aborted || isAbort(error)) return
        const message = error instanceof Error ? error.message : String(error)
        setData((current) => ({ ...current, names: { status: 'error', message } }))
      },
    )
    return () => controller.abort()
  }, [hubspotToken, nonce])

  return data
}

/** Applies `fn` to the loaded rows of one or more datasets; any other state passes through. */
export function derive<T>(states: readonly LoadState<Row[]>[], fn: (...rows: Row[][]) => T): LoadState<T> {
  const failed = states.find((state): state is { status: 'error'; message: string } => state.status === 'error')
  if (failed !== undefined) return failed
  if (states.some((state) => state.status === 'loading')) return { status: 'loading' }
  if (states.some((state) => state.status === 'idle')) return { status: 'idle' }
  const rows = states.map((state) => (state.status === 'ok' ? state.data : []))
  return { status: 'ok', data: fn(...rows) }
}
