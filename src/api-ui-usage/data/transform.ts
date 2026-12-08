import type { AccountName } from './hubspot.ts'
import { toNumber, toText, type Row } from './types.ts'

/** The cut-off for a "regular" user: active on at least this many different days in the window. */
export const TARGET_DAYS = 5

export type TypeRow = { type: string; ui_accounts: number; api_accounts: number; ui_users: number }

const TYPE_ORDER = ['Live', 'Trial', 'Development', 'Suspended', 'NOT_PROVIDED']

/** API and UI account counts side by side per account type. Requests with no type are "No type logged". */
export function byType(api: readonly Row[], ui: readonly Row[]): TypeRow[] {
  const find = (rows: readonly Row[], type: string) => rows.find((row) => toText(row.accountType) === type)
  return TYPE_ORDER.map((type) => ({
    type: type === 'NOT_PROVIDED' ? 'No type logged' : type,
    ui_accounts: toNumber(find(ui, type)?.accounts),
    api_accounts: toNumber(find(api, type)?.accounts),
    ui_users: toNumber(find(ui, type)?.users),
  }))
}

/** A row of an account-type table, read the way the KPI cards read it. */
export function typeValue(rows: readonly Row[], type: string, field: string): number | null {
  const row = rows.find((entry) => toText(entry.accountType) === type)
  return row === undefined ? null : toNumber(row[field])
}

export type ModuleRow = { module: string; requests: number; accounts: number }

/** Modules ordered by requests. Paths with fewer than 1,000 requests are left out as noise. */
export function modules(rows: readonly Row[]): ModuleRow[] {
  return rows
    .map((row) => ({ module: toText(row.module), requests: toNumber(row.requests), accounts: toNumber(row.accounts) }))
    .filter((row) => row.requests >= 1000)
    .sort((a, b) => b.requests - a.requests)
}

export type AccountModuleRow = {
  rank: number
  code: string
  module: string
  module_rank: number
  requests: number
  total: number
  share: number
}

/**
 * Keeps 10 accounts (busiest for `desc`, quietest for `asc`) and, for each, its 5 most used modules with
 * the share of the account's total requests.
 */
export function accountModules(raw: readonly Row[], order: 'asc' | 'desc'): AccountModuleRow[] {
  const total = new Map<string, number>()
  for (const row of raw) total.set(toText(row.code), toNumber(row.total))
  const codes = [...total.keys()]
    .sort((a, b) => (order === 'desc' ? (total.get(b) ?? 0) - (total.get(a) ?? 0) : (total.get(a) ?? 0) - (total.get(b) ?? 0)))
    .slice(0, 10)
  const rank = new Map(codes.map((code, index) => [code, index + 1]))
  return raw
    .filter((row) => rank.has(toText(row.code)))
    .map((row) => {
      const code = toText(row.code)
      const requests = toNumber(row.requests)
      const accountTotal = toNumber(row.total)
      return {
        rank: rank.get(code) ?? 0,
        code,
        module: toText(row.module),
        module_rank: toNumber(row.mrank),
        requests,
        total: accountTotal,
        share: accountTotal > 0 ? requests / accountTotal : 0,
      }
    })
    .sort((a, b) => a.rank - b.rank || a.module_rank - b.module_rank)
}

export type AccountTotalRow = { rank: number; code: string; requests: number }

/** One row per account, with the account's total UI requests. */
export function accountTotals(rows: readonly AccountModuleRow[]): AccountTotalRow[] {
  const seen = new Set<string>()
  const out: AccountTotalRow[] = []
  for (const row of rows) {
    if (seen.has(row.code)) continue
    seen.add(row.code)
    out.push({ rank: row.rank, code: row.code, requests: row.total })
  }
  return out
}

export type ThresholdRow = { min_days: number; users: number; share_pct: number }

/** For each minimum number of active days, how many people reached it and their share of everyone seen. */
export function activeThresholds(distribution: readonly Row[]): ThresholdRow[] {
  const rows = distribution.map((row) => ({ days: toNumber(row.days), users: toNumber(row.users) }))
  const total = rows.reduce((sum, row) => sum + row.users, 0)
  return [1, 2, 3, 5, 7, 10].map((min) => {
    const users = rows.filter((row) => row.days >= min).reduce((sum, row) => sum + row.users, 0)
    return { min_days: min, users, share_pct: total > 0 ? Math.round((users / total) * 1000) / 10 : 0 }
  })
}

export type DailyRow = { day: string; date: number; users: number; partial: boolean }

/** Distinct users per UTC day. The first and last day of the window are partial. */
export function daily(rows: readonly Row[]): DailyRow[] {
  return rows.map((row, index) => {
    const date = toDayMs(row.day)
    return {
      day: new Date(date).toISOString().slice(0, 10),
      date,
      users: toNumber(row.users),
      partial: index === 0 || index === rows.length - 1,
    }
  })
}

function toDayMs(value: unknown): number {
  if (typeof value === 'number') return value
  const parsed = Date.parse(toText(value).slice(0, 10) + 'T00:00:00Z')
  return Number.isFinite(parsed) ? parsed : 0
}

export type HourRow = { hour: number; requests: number; users: number }

export function hours(rows: readonly Row[]): HourRow[] {
  return rows
    .map((row) => ({ hour: toNumber(row.hour), requests: toNumber(row.requests), users: toNumber(row.users) }))
    .sort((a, b) => a.hour - b.hour)
}

export type RegularRow = { rank: number; code: string; regular: number; people: number; share_pct: number }

/** The 10 accounts with the most people active on at least 5 different days. */
export function regular10(rows: readonly Row[]): RegularRow[] {
  return rows
    .map((row) => ({ code: toText(row.code), regular: toNumber(row.regular), people: toNumber(row.people) }))
    .sort((a, b) => b.regular - a.regular)
    .slice(0, 10)
    .map((row, index) => ({
      rank: index + 1,
      ...row,
      share_pct: row.people > 0 ? Math.round((row.regular / row.people) * 1000) / 10 : 0,
    }))
}

/** Account code → customer name. */
export function nameLookup(names: readonly AccountName[]): Map<string, string> {
  const map = new Map<string, string>()
  for (const entry of names) if (!map.has(entry.account_code)) map.set(entry.account_code, entry.account_name)
  return map
}
