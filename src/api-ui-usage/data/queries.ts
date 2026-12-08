/**
 * The dashboard's DDSQL statements, run through Datadog's `/api/v2/ddsql/query/tabular` endpoint.
 * Each one is the query of the original claude.ai dashboard, rewritten for the `dd.logs()` table function
 * that the REST API exposes. Every query covers the last 14 days (`WINDOW_DAYS`), because the UI backend's
 * request logs are kept for 15 days.
 */

export const WINDOW_DAYS = 14

const BASE = 'service:apaleo-ui-api env:production'
/** Requests made through the Apaleo UI (its BFF client). */
const UI = `${BASE} @clientId:apaleo-spa-bff @accountCode:*`
const UI_LIVE = `${UI} @accountType:Live`
/** Requests that carry a real user name. */
const NAMED = '-@userName:*NOT_PROVIDED*'
/** Every client other than the Apaleo UI. */
const API = `${BASE} -@clientId:apaleo-spa-bff @accountCode:*`

type Column = readonly [attribute: string, alias: string, type: 'VARCHAR' | 'TIMESTAMP']

const TS: Column = ['timestamp', 'ts', 'TIMESTAMP']
const USER: Column = ['@userName', 'usr', 'VARCHAR']
const CODE: Column = ['@accountCode', 'code', 'VARCHAR']
const TYPE: Column = ['@accountType', 'acct_type', 'VARCHAR']
const PATH: Column = ['@RequestPath', 'path', 'VARCHAR']

/** `dd.logs(...)` needs both the attribute list and the output column definitions. */
export function logsSource(filter: string, columns: readonly Column[]): string {
  const attributes = columns.map(([attribute]) => `'${attribute}'`).join(', ')
  const definitions = columns.map(([, alias, type]) => `${alias} ${type}`).join(', ')
  return `dd.logs(filter => '${filter}', columns => ARRAY[${attributes}]) AS (${definitions})`
}

function modulesPerAccount(order: 'ASC' | 'DESC', maxAccountRank: number): string {
  return [
    'SELECT code, module, requests, total, arank, mrank FROM (',
    `SELECT code, module, requests, total, mrank, RANK() OVER (ORDER BY total ${order}) AS arank FROM (`,
    'SELECT code, module, requests, SUM(requests) OVER (PARTITION BY code) AS total,',
    'ROW_NUMBER() OVER (PARTITION BY code ORDER BY requests DESC) AS mrank FROM (',
    `SELECT code, SPLIT_PART(path, '/', 2) AS module, COUNT(*) AS requests FROM ${logsSource(UI_LIVE, [CODE, PATH])}`,
    "GROUP BY code, SPLIT_PART(path, '/', 2))))",
    `WHERE arank <= ${maxAccountRank} AND mrank <= 5 ORDER BY arank, mrank LIMIT 400`,
  ].join(' ')
}

export type DatadogQuery = {
  title: string
  description: string
  sql: string
}

export const datadogQueries = {
  ui_accounts: {
    title: 'Apaleo UI accounts and people by account type',
    description: 'Distinct accounts and distinct named users that made requests through the Apaleo UI (client apaleo-spa-bff).',
    sql: `SELECT acct_type AS "accountType", COUNT(DISTINCT code) AS accounts, COUNT(DISTINCT usr) AS users FROM ${logsSource(UI, [TYPE, CODE, USER])} WHERE usr NOT LIKE '%NOT_PROVIDED%' GROUP BY acct_type ORDER BY accounts DESC`,
  },
  api_accounts: {
    title: 'API accounts by account type',
    description: 'Distinct accounts that made requests through any client other than the Apaleo UI.',
    sql: `SELECT acct_type AS "accountType", COUNT(DISTINCT code) AS accounts, COUNT(*) AS requests FROM ${logsSource(API, [TYPE, CODE])} GROUP BY acct_type ORDER BY accounts DESC`,
  },
  ui_totals: {
    title: 'Unique people in the Apaleo UI, all account types',
    description: 'Distinct user names across every account type, counted once each.',
    sql: `SELECT COUNT(DISTINCT usr) AS users, COUNT(DISTINCT code) AS accounts FROM ${logsSource(`${UI} ${NAMED}`, [USER, CODE])}`,
  },
  daily_users: {
    title: 'Daily active Live UI users',
    description: 'Distinct Live users per UTC day in the Apaleo UI.',
    sql: `SELECT DATE_TRUNC('day', ts) AS day, COUNT(DISTINCT usr) AS users FROM ${logsSource(`${UI_LIVE} ${NAMED}`, [TS, USER])} GROUP BY DATE_TRUNC('day', ts) ORDER BY day`,
  },
  active_days: {
    title: 'Live UI users by number of active days',
    description: 'How many Live users were active on exactly N different UTC days.',
    sql: `SELECT days, COUNT(*) AS users FROM (SELECT usr, COUNT(DISTINCT DATE_TRUNC('day', ts)) AS days FROM ${logsSource(`${UI_LIVE} ${NAMED}`, [TS, USER])} GROUP BY usr) GROUP BY days ORDER BY days`,
  },
  hours: {
    title: 'UI requests per hour of the day (UTC), Live accounts',
    description: 'Requests and distinct people per UTC hour of the day, adding up all 14 days.',
    sql: `SELECT EXTRACT(hour FROM ts) AS hour, COUNT(*) AS requests, COUNT(DISTINCT usr) AS users FROM ${logsSource(`${UI_LIVE} ${NAMED}`, [TS, USER])} GROUP BY EXTRACT(hour FROM ts) ORDER BY hour`,
  },
  modules_live: {
    title: 'UI requests per module, Live accounts',
    description: 'The first segment of the API path the UI called, with its request count and the number of Live accounts that used it.',
    sql: `SELECT SPLIT_PART(path, '/', 2) AS module, COUNT(*) AS requests, COUNT(DISTINCT code) AS accounts FROM ${logsSource(UI_LIVE, [PATH, CODE])} GROUP BY SPLIT_PART(path, '/', 2) ORDER BY requests DESC LIMIT 25`,
  },
  top_modules_raw: {
    title: 'Top 5 modules per busy Live account',
    description: 'For the busiest Live accounts through the UI, their five most used modules with request counts and the account total.',
    sql: modulesPerAccount('DESC', 400),
  },
  bottom_modules_raw: {
    title: 'Top 5 modules per Live account with the fewest UI requests',
    description: 'For the Live accounts with the fewest (but at least one) UI requests, their five most used modules with request counts and the account total.',
    sql: modulesPerAccount('ASC', 100),
  },
  regular_accounts: {
    title: 'Live accounts by regular UI users',
    description: 'For the 10 Live accounts with the most people active on at least 5 different UTC days, the number of those regular people and of all people seen.',
    sql: `SELECT code, regular, people FROM (SELECT code, SUM(CASE WHEN days >= 5 THEN 1 ELSE 0 END) AS regular, COUNT(*) AS people FROM (SELECT code, usr, COUNT(DISTINCT DATE_TRUNC('day', ts)) AS days FROM ${logsSource(`${UI_LIVE} ${NAMED}`, [TS, CODE, USER])} GROUP BY code, usr) GROUP BY code) ORDER BY regular DESC LIMIT 10`,
  },
} satisfies Record<string, DatadogQuery>

export type DatadogQueryId = keyof typeof datadogQueries

export const datadogQueryIds = Object.keys(datadogQueries) as DatadogQueryId[]

/** HubSpot custom object that holds Apaleo accounts (portal 3981662). */
export const HUBSPOT_ACCOUNTS_OBJECT = 'p3981662_accounts'
