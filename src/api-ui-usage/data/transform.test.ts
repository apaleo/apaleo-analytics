import { describe, expect, it } from 'vitest'
import { authHeaders, columnsToRows, pickAuth } from './datadog.ts'
import { decodeEntities } from './hubspot.ts'
import { datadogQueries, logsSource } from './queries.ts'
import {
  accountModules,
  accountTotals,
  activeThresholds,
  byType,
  daily,
  modules,
  regular10,
  typeValue,
} from './transform.ts'
import { compact, fmt, moduleLabel, niceTicks, pct } from '../ui/format.ts'

describe('DDSQL results', () => {
  it('turns column-major results into rows', () => {
    expect(
      columnsToRows([
        { name: 'accountType', type: 'VARCHAR', values: ['Live', 'Trial'] },
        { name: 'accounts', type: 'BIGINT', values: [618, 12] },
      ]),
    ).toEqual([
      { accountType: 'Live', accounts: 618 },
      { accountType: 'Trial', accounts: 12 },
    ])
  })

  it('uses a personal access token on its own, or the API and application key pair', () => {
    expect(pickAuth('pat', null, null)).toEqual({ kind: 'pat', token: 'pat' })
    expect(pickAuth('pat', 'api', 'app')).toEqual({ kind: 'pat', token: 'pat' })
    expect(pickAuth(null, 'api', 'app')).toEqual({ kind: 'keys', apiKey: 'api', appKey: 'app' })
    expect(pickAuth(null, null, 'app')).toBeNull()
    expect(authHeaders({ kind: 'pat', token: 't' })).toEqual({ Authorization: 'Bearer t' })
    expect(authHeaders({ kind: 'keys', apiKey: 'a', appKey: 'b' })).toEqual({ 'DD-API-KEY': 'a', 'DD-APPLICATION-KEY': 'b' })
  })

  it('builds dd.logs() sources with output column definitions', () => {
    expect(logsSource('service:x', [['@userName', 'usr', 'VARCHAR']])).toBe(
      "dd.logs(filter => 'service:x', columns => ARRAY['@userName']) AS (usr VARCHAR)",
    )
    for (const query of Object.values(datadogQueries)) {
      expect(query.sql).toContain('dd.logs(filter => ')
      expect(query.sql).not.toMatch(/FROM logs\b/)
    }
  })
})

describe('dashboard calculations', () => {
  it('puts UI and API accounts side by side per type', () => {
    const api = [
      { accountType: 'Live', accounts: 619, requests: 9 },
      { accountType: 'NOT_PROVIDED', accounts: 3226, requests: 1 },
    ]
    const ui = [{ accountType: 'Live', accounts: 618, users: 10295 }]
    const rows = byType(api, ui)
    expect(rows[0]).toEqual({ type: 'Live', ui_accounts: 618, api_accounts: 619, ui_users: 10295 })
    expect(rows.at(-1)).toEqual({ type: 'No type logged', ui_accounts: 0, api_accounts: 3226, ui_users: 0 })
    expect(typeValue(ui, 'Live', 'users')).toBe(10295)
    expect(typeValue(ui, 'Trial', 'users')).toBeNull()
  })

  it('drops modules under 1,000 requests and sorts the rest', () => {
    expect(
      modules([
        { module: 'finance', requests: 5000, accounts: 3 },
        { module: 'noise', requests: 999, accounts: 1 },
        { module: 'booking', requests: 9000, accounts: 4 },
      ]).map((row) => row.module),
    ).toEqual(['booking', 'finance'])
  })

  it('keeps the busiest and quietest 10 accounts with module shares', () => {
    const raw = Array.from({ length: 12 }, (_, index) => ({
      code: `A${index}`,
      module: 'booking',
      requests: (index + 1) * 10,
      total: (index + 1) * 20,
      mrank: 1,
    }))
    const top = accountModules(raw, 'desc')
    expect(top).toHaveLength(10)
    expect(top[0]).toMatchObject({ rank: 1, code: 'A11', share: 0.5 })
    const bottom = accountModules(raw, 'asc')
    expect(bottom[0]).toMatchObject({ rank: 1, code: 'A0' })
    expect(accountTotals(top)[0]).toEqual({ rank: 1, code: 'A11', requests: 240 })
  })

  it('counts people at or above each active-day threshold', () => {
    const rows = activeThresholds([
      { days: 1, users: 50 },
      { days: 5, users: 30 },
      { days: 14, users: 20 },
    ])
    expect(rows.find((row) => row.min_days === 5)).toEqual({ min_days: 5, users: 50, share_pct: 50 })
    expect(rows[0]).toEqual({ min_days: 1, users: 100, share_pct: 100 })
  })

  it('flags the first and last day as partial', () => {
    const day = Date.UTC(2026, 10, 19)
    const rows = daily([
      { day, users: 1 },
      { day: day + 86_400_000, users: 2 },
      { day: day + 2 * 86_400_000, users: 3 },
    ])
    expect(rows.map((row) => row.partial)).toEqual([true, false, true])
    expect(rows[0]?.day).toBe('2026-11-19')
  })

  it('ranks accounts by regular people', () => {
    expect(regular10([{ code: 'B', regular: 1, people: 4 }, { code: 'A', regular: 3, people: 4 }])).toEqual([
      { rank: 1, code: 'A', regular: 3, people: 4, share_pct: 75 },
      { rank: 2, code: 'B', regular: 1, people: 4, share_pct: 25 },
    ])
  })
})

describe('formatting', () => {
  it('formats numbers like the dashboard', () => {
    expect(fmt(10295)).toBe('10,295')
    expect(compact(201_456_850)).toBe('201M')
    expect(compact(1_234)).toBe('1.23k')
    expect(compact(4_500_000_000)).toBe('4.5B')
    expect(pct(12.34)).toBe('12.3%')
    expect(moduleLabel('rateplan')).toBe('Rate plans')
    expect(moduleLabel('distribution')).toBe('Distribution')
    expect(niceTicks(5682, 4)).toEqual([0, 2000, 4000, 6000])
    expect(decodeEntities('Smith &amp; Sons')).toBe('Smith & Sons')
  })
})
