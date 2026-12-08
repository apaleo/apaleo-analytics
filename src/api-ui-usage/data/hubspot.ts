import { hubspotBaseUrl } from './endpoints.ts'
import { HUBSPOT_ACCOUNTS_OBJECT } from './queries.ts'
import { ApiError, describeFailure } from './types.ts'

export type AccountName = { account_code: string; account_name: string }

type SearchResponse = {
  results?: { properties?: Record<string, string | null | undefined> }[]
  paging?: { next?: { after?: string } }
  message?: string
}

const PAGE_SIZE = 200
/** The CRM search endpoint stops at 10,000 results. */
const MAX_RESULTS = 10_000

/**
 * Customer name for every Live Apaleo account, from the HubSpot Accounts custom object.
 * POST /crm/v3/objects/p3981662_accounts/search, filtered on account_status = Live, paged by `after`.
 */
export async function fetchLiveAccountNames(token: string, signal?: AbortSignal): Promise<AccountName[]> {
  const out: AccountName[] = []
  let after: string | undefined
  do {
    const page = await searchPage(token, after, signal)
    for (const result of page.results ?? []) {
      const code = result.properties?.account_code ?? ''
      if (code) out.push({ account_code: code, account_name: decodeEntities(result.properties?.account_name ?? '') })
    }
    after = page.paging?.next?.after
  } while (after !== undefined && out.length < MAX_RESULTS)
  return out
}

async function searchPage(token: string, after: string | undefined, signal?: AbortSignal): Promise<SearchResponse> {
  let response: Response
  try {
    response = await fetch(`${hubspotBaseUrl()}/crm/v3/objects/${HUBSPOT_ACCOUNTS_OBJECT}/search`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        filterGroups: [{ filters: [{ propertyName: 'account_status', operator: 'EQ', value: 'Live' }] }],
        properties: ['account_code', 'account_name'],
        sorts: [{ propertyName: 'account_code', direction: 'ASCENDING' }],
        limit: PAGE_SIZE,
        ...(after === undefined ? {} : { after }),
      }),
      signal,
    })
  } catch (error) {
    throw describeFailure('HubSpot', error)
  }
  const json = (await response.json().catch(() => ({}))) as SearchResponse
  if (!response.ok) {
    const auth = response.status === 401 || response.status === 403
    throw new ApiError(
      'HubSpot',
      auth
        ? `HubSpot refused the token (${response.status}). Use a private app token with the crm.objects.custom.read scope.`
        : `HubSpot answered ${response.status}.${json.message ? ` ${json.message}` : ''}`,
      response.status,
    )
  }
  return json
}

/** HubSpot stores some names with HTML entities such as &amp;. */
export function decodeEntities(value: string): string {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
}
