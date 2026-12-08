const INTEGER = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })

/** 12,345 */
export function fmt(value: number): string {
  return INTEGER.format(Math.round(value))
}

/** 201M, 1.23k, 4.5B: three significant digits, trailing zeros dropped. */
export function compact(value: number): string {
  const abs = Math.abs(value)
  const units: [number, string][] = [
    [1e9, 'B'],
    [1e6, 'M'],
    [1e3, 'k'],
  ]
  for (const [size, suffix] of units) {
    if (abs >= size) return `${trim(value / size)}${suffix}`
  }
  return trim(value)
}

function trim(value: number): string {
  return String(Number(value.toPrecision(3)))
}

/** 12.3% from a percentage value. */
export function pct(value: number): string {
  return `${value.toFixed(1)}%`
}

/** 12.3% from a fraction. */
export function share(value: number): string {
  return `${(value * 100).toFixed(1)}%`
}

const MODULE_LABELS: Record<string, string> = {
  booking: 'Bookings',
  finance: 'Finance',
  inventory: 'Inventory',
  settings: 'Settings',
  rateplan: 'Rate plans',
  operations: 'Operations',
  availability: 'Availability',
  account: 'Account',
  calendar: 'Calendar',
  reports: 'Reports',
  logs: 'Logs',
}

export function moduleLabel(module: string): string {
  if (!module) return '—'
  return MODULE_LABELS[module] ?? module.charAt(0).toUpperCase() + module.slice(1)
}

export function shorten(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text
}

const MONTH_DAY = new Intl.DateTimeFormat('en-US', { month: 'short', day: '2-digit', timeZone: 'UTC' })
const WEEKDAY_DAY_MONTH = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: '2-digit', month: 'short', timeZone: 'UTC' })

export function monthDay(ms: number): string {
  return MONTH_DAY.format(ms)
}

export function weekdayDayMonth(ms: number): string {
  return WEEKDAY_DAY_MONTH.format(ms).replace(',', '')
}

export const pad2 = (value: number): string => String(value).padStart(2, '0')

/** Round tick values from 0 to at least `max`, about `count` of them. */
export function niceTicks(max: number, count: number): number[] {
  if (!(max > 0)) return [0, 1]
  const raw = max / Math.max(1, count)
  const power = 10 ** Math.floor(Math.log10(raw))
  const fraction = raw / power
  const step = (fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10) * power
  const ticks: number[] = []
  for (let value = 0; value < max + step * 0.999; value += step) ticks.push(Number(value.toPrecision(12)))
  return ticks
}

let canvas: HTMLCanvasElement | null = null

/** Width of chart text in pixels, measured with the page font (12px). Falls back to an estimate. */
export function textWidth(texts: readonly string[], font = '12px "DM Sans", "Segoe UI", system-ui, sans-serif'): number {
  let context: CanvasRenderingContext2D | null = null
  try {
    canvas ??= document.createElement('canvas')
    context = canvas.getContext('2d')
  } catch {
    context = null
  }
  let width = 0
  for (const text of texts) {
    if (context !== null) {
      context.font = font
      width = Math.max(width, context.measureText(text).width)
    } else {
      width = Math.max(width, text.length * 7)
    }
  }
  return Math.ceil(width)
}
