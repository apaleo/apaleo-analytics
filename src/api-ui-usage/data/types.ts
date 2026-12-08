export type Row = Record<string, unknown>

export type Service = 'Datadog' | 'HubSpot'

export class ApiError extends Error {
  readonly service: Service
  readonly status: number | undefined

  constructor(service: Service, message: string, status?: number) {
    super(message)
    this.name = 'ApiError'
    this.service = service
    this.status = status
  }
}

/** fetch() rejects with a TypeError when the browser blocks the request (CORS) or the network is down. */
export function describeFailure(service: Service, error: unknown): Error {
  if (error instanceof DOMException && error.name === 'AbortError') return error
  if (error instanceof TypeError) {
    return new ApiError(
      service,
      `The browser could not reach ${service}. ${service} does not accept requests straight from a web page, so run this app with npm run dev (or npm run preview), which forwards the calls through its proxy.`,
    )
  }
  return error instanceof Error ? error : new Error(String(error))
}

export function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError'
}

export function toNumber(value: unknown): number {
  if (typeof value === 'number') return value
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : 0
  }
  return 0
}

export function toText(value: unknown): string {
  return value === null || value === undefined ? '' : String(value)
}
