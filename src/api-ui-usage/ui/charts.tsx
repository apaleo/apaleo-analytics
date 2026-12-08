import { useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import type { AccountModuleRow, DailyRow, HourRow, ModuleRow, TypeRow } from '../data/transform.ts'
import { compact, fmt, moduleLabel, monthDay, niceTicks, pad2, share, shorten, textWidth, weekdayDayMonth } from './format.ts'

export const SERIES = [1, 2, 3, 4, 5, 6, 7, 8].map((index) => `var(--uu-series-${index})`)
const MUTED = 'var(--uu-series-muted)'

type Tip = { lines: string[]; x: number; y: number } | null
type TipApi = { show: (lines: string[], event: MouseEvent) => void; hide: () => void }

/** Measures its own width and hosts one tooltip that stays inside the box. */
function ChartBox({ label, children }: { label: string; children: (width: number, tip: TipApi) => ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const tipRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const [tip, setTip] = useState<Tip>(null)

  useLayoutEffect(() => {
    const element = ref.current
    if (element === null) return
    setWidth(element.clientWidth)
    const observer = new ResizeObserver(() => setWidth(element.clientWidth))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const api: TipApi = {
    show(lines, event) {
      const box = ref.current?.getBoundingClientRect()
      if (box === undefined) return
      const tipWidth = tipRef.current?.offsetWidth ?? 160
      const x = Math.max(4, Math.min(event.clientX - box.left + 12, box.width - tipWidth - 4))
      setTip({ lines, x, y: event.clientY - box.top + 14 })
    },
    hide() {
      setTip(null)
    },
  }

  return (
    <div ref={ref} className="uu-chart" role="img" aria-label={label}>
      {width > 0 ? children(Math.max(280, width), api) : null}
      {tip !== null ? (
        <div ref={tipRef} className="uu-tip" style={{ left: tip.x, top: tip.y }}>
          {tip.lines.map((line) => (
            <div key={line}>{line}</div>
          ))}
        </div>
      ) : null}
    </div>
  )
}

export function DailyChart({ rows }: { rows: readonly DailyRow[] }) {
  return (
    <ChartBox label="Daily active Live users in the Apaleo UI over the last 14 days">
      {(W, tip) => {
        if (rows.length === 0) return <p className="uu-muted">No days in the window.</p>
        const H = 230
        const padTop = 22
        const padBottom = 26
        const right = W - 34
        const max = Math.max(1, ...rows.map((row) => row.users))
        const ticks = niceTicks(max, 4)
        const top = ticks[ticks.length - 1] ?? max
        const left = textWidth(ticks.map(fmt)) + 10
        const first = rows[0]?.date ?? 0
        const last = rows[rows.length - 1]?.date ?? first + 1
        const x = (date: number) => left + 8 + ((date - first) / Math.max(1, last - first)) * (right - left - 8)
        const y = (value: number) => H - padBottom - (value / top) * (H - padBottom - padTop)
        const every = Math.max(1, Math.ceil(rows.length / Math.max(2, Math.floor((W - left) / 90))))
        const peak = rows.reduce((a, b) => (b.users > a.users ? b : a), rows[0]!)
        const peakX = x(peak.date)
        const anchor = peakX > right - 60 ? 'end' : peakX < left + 60 ? 'start' : 'middle'
        const onMove = (event: MouseEvent<SVGRectElement>) => {
          const box = event.currentTarget.ownerSVGElement?.getBoundingClientRect()
          if (box === undefined) return
          const px = event.clientX - box.left
          const point = rows.reduce((a, b) => (Math.abs(x(b.date) - px) < Math.abs(x(a.date) - px) ? b : a), rows[0]!)
          tip.show([weekdayDayMonth(point.date), `${fmt(point.users)} people${point.partial ? ' (partial day)' : ''}`], event)
        }
        return (
          <svg className="uu-svg" width={W} height={H}>
            {ticks.map((tick) => (
              <g key={tick}>
                <line x1={left} x2={right} y1={y(tick)} y2={y(tick)} className="uu-grid" />
                <text x={left - 6} y={y(tick)} textAnchor="end" dominantBaseline="middle">
                  {fmt(tick)}
                </text>
              </g>
            ))}
            {rows.map((row, index) =>
              index % every === 0 ? (
                <text key={row.day} x={x(row.date)} y={H - 8} textAnchor="middle">
                  {monthDay(row.date)}
                </text>
              ) : null,
            )}
            <path
              fill="none"
              stroke={SERIES[0]}
              strokeWidth={2}
              d={rows.map((row, index) => `${index === 0 ? 'M' : 'L'}${x(row.date)},${y(row.users)}`).join('')}
            />
            {rows.map((row) => (
              <circle
                key={row.day}
                cx={x(row.date)}
                cy={y(row.users)}
                r={3}
                stroke={SERIES[0]}
                strokeWidth={1.5}
                fill={row.partial ? 'var(--aa-surface)' : SERIES[0]}
              />
            ))}
            <text x={peakX} y={y(peak.users) - 8} textAnchor={anchor} className="uu-strong">
              Peak {fmt(peak.users)}
            </text>
            <rect x={left} y={0} width={right - left} height={H - padBottom} fill="transparent" onMouseMove={onMove} onMouseLeave={tip.hide} />
          </svg>
        )
      }}
    </ChartBox>
  )
}

export function TypeChart({ rows: all }: { rows: readonly TypeRow[] }) {
  const rows = all.filter((row) => row.type !== 'No type logged')
  const series = [
    { key: 'ui_accounts', label: 'Apaleo UI', color: SERIES[0] },
    { key: 'api_accounts', label: 'API', color: SERIES[1] },
  ] as const
  return (
    <ChartBox label="Accounts using the Apaleo UI and the API, by account type, last 14 days">
      {(W, tip) => {
        const labelW = textWidth(rows.map((row) => row.type)) + 12
        const valueW = textWidth(rows.flatMap((row) => series.map((entry) => fmt(row[entry.key])))) + 10
        const barH = 16
        const gap = 3
        const group = 16
        const top = 28
        const H = top + rows.length * (2 * barH + gap + group)
        const max = Math.max(1, ...rows.map((row) => Math.max(row.ui_accounts, row.api_accounts)))
        const scale = (value: number) => (value / max) * Math.max(40, W - labelW - valueW)
        return (
          <svg className="uu-svg" width={W} height={H}>
            {series.map((entry, index) => (
              <g key={entry.key}>
                <rect x={labelW + index * 110} y={4} width={12} height={12} rx={2} fill={entry.color} />
                <text x={labelW + index * 110 + 18} y={10} dominantBaseline="middle">
                  {entry.label}
                </text>
              </g>
            ))}
            {rows.map((row, rowIndex) => {
              const y0 = top + rowIndex * (2 * barH + gap + group)
              return (
                <g key={row.type}>
                  <text
                    x={labelW - 8}
                    y={y0 + barH + gap / 2}
                    textAnchor="end"
                    dominantBaseline="middle"
                    className={row.type === 'Live' ? 'uu-strong' : undefined}
                  >
                    {row.type}
                  </text>
                  {series.map((entry, index) => {
                    const y = y0 + index * (barH + gap)
                    const value = row[entry.key]
                    return (
                      <g key={entry.key}>
                        <rect
                          x={labelW}
                          y={y}
                          width={Math.max(1, scale(value))}
                          height={barH}
                          rx={2}
                          fill={entry.color}
                          onMouseMove={(event) => tip.show([row.type, `${entry.label}: ${fmt(value)} accounts`], event)}
                          onMouseLeave={tip.hide}
                        />
                        <text x={labelW + scale(value) + 6} y={y + barH / 2} dominantBaseline="middle">
                          {fmt(value)}
                        </text>
                      </g>
                    )
                  })}
                </g>
              )
            })}
          </svg>
        )
      }}
    </ChartBox>
  )
}

export function HoursChart({ rows }: { rows: readonly HourRow[] }) {
  return (
    <ChartBox label="Requests per hour of the day (UTC) from Live accounts in the Apaleo UI, last 14 days">
      {(W, tip) => {
        if (rows.length === 0) return <p className="uu-muted">No requests in the window.</p>
        const H = 240
        const padTop = 24
        const padBottom = 28
        const right = W - 8
        const max = Math.max(1, ...rows.map((row) => row.requests))
        const ticks = niceTicks(max, 4)
        const top = ticks[ticks.length - 1] ?? max
        const left = textWidth(ticks.map(compact)) + 14
        const y = (value: number) => H - padBottom - (value / top) * (H - padBottom - padTop)
        const step = (right - left) / rows.length
        const band = step * 0.8
        const x = (index: number) => left + index * step + step * 0.1
        const top3 = new Set([...rows].sort((a, b) => b.requests - a.requests).slice(0, 3).map((row) => row.hour))
        const peakIndex = rows.reduce((best, row, index) => (row.requests > rows[best]!.requests ? index : best), 0)
        const peak = rows[peakIndex]!
        const every = band >= 22 ? 1 : band >= 12 ? 2 : 3
        const px = x(peakIndex) + band / 2
        return (
          <svg className="uu-svg" width={W} height={H}>
            {ticks.map((tick) => (
              <g key={tick}>
                <line x1={left} x2={right} y1={y(tick)} y2={y(tick)} className="uu-grid" />
                <text x={left - 6} y={y(tick)} textAnchor="end" dominantBaseline="middle">
                  {compact(tick)}
                </text>
              </g>
            ))}
            {rows.map((row, index) => (
              <g key={row.hour}>
                <rect
                  x={x(index)}
                  y={y(row.requests)}
                  width={band}
                  height={Math.max(0, y(0) - y(row.requests))}
                  rx={2}
                  fill={SERIES[0]}
                  opacity={top3.has(row.hour) ? 1 : 0.45}
                  onMouseMove={(event) =>
                    tip.show(
                      [
                        `${pad2(row.hour)}:00–${pad2((row.hour + 1) % 24)}:00 UTC`,
                        `${fmt(row.requests)} requests`,
                        `${fmt(row.users)} different people`,
                      ],
                      event,
                    )
                  }
                  onMouseLeave={tip.hide}
                />
                {row.hour % every === 0 ? (
                  <text x={x(index) + band / 2} y={H - 8} textAnchor="middle">
                    {pad2(row.hour)}
                  </text>
                ) : null}
              </g>
            ))}
            <text
              x={px}
              y={y(peak.requests) - 8}
              textAnchor={px > right - 50 ? 'end' : px < left + 50 ? 'start' : 'middle'}
              className="uu-strong"
            >
              Busiest {pad2(peak.hour)}:00
            </text>
          </svg>
        )
      }}
    </ChartBox>
  )
}

export function ModulesChart({ rows }: { rows: readonly ModuleRow[] }) {
  return (
    <ChartBox label="Most used PMS modules for Live accounts, by number of UI requests, last 14 days">
      {(W, tip) => {
        const valueText = (row: ModuleRow) => `${compact(row.requests)} · ${fmt(row.accounts)} accounts`
        const labelW = textWidth(rows.map((row) => moduleLabel(row.module))) + 12
        const valueW = textWidth(rows.map(valueText)) + 10
        const barH = 20
        const step = 30
        const max = Math.max(1, ...rows.map((row) => row.requests))
        const scale = (value: number) => (value / max) * Math.max(40, W - labelW - valueW)
        return (
          <svg className="uu-svg" width={W} height={rows.length * step + 4}>
            {rows.map((row, index) => {
              const y = index * step + 2
              return (
                <g key={row.module}>
                  <text x={labelW - 8} y={y + barH / 2} textAnchor="end" dominantBaseline="middle">
                    {moduleLabel(row.module)}
                  </text>
                  <rect
                    x={labelW}
                    y={y}
                    width={Math.max(1, scale(row.requests))}
                    height={barH}
                    rx={2}
                    fill={SERIES[0]}
                    onMouseMove={(event) =>
                      tip.show(
                        [`${moduleLabel(row.module)} (/${row.module})`, `${fmt(row.requests)} requests`, `${fmt(row.accounts)} Live accounts`],
                        event,
                      )
                    }
                    onMouseLeave={tip.hide}
                  />
                  <text x={labelW + scale(row.requests) + 6} y={y + barH / 2} dominantBaseline="middle">
                    {valueText(row)}
                  </text>
                </g>
              )
            })}
          </svg>
        )
      }}
    </ChartBox>
  )
}

/** One stacked bar per account: its 5 most used modules as shares of its requests, the rest in grey. */
export function AccountModulesChart({
  rows,
  names,
  label,
}: {
  rows: readonly AccountModuleRow[]
  names: Map<string, string> | null
  label: string
}) {
  const accounts = [...groupBy(rows, (row) => row.code)]
    .map(([code, entries]) => ({
      code,
      rank: entries[0]?.rank ?? 0,
      total: entries[0]?.total ?? 0,
      mods: [...entries].sort((a, b) => a.module_rank - b.module_rank),
    }))
    .sort((a, b) => a.rank - b.rank)
  const byModule = new Map<string, number>()
  for (const row of rows) byModule.set(row.module, (byModule.get(row.module) ?? 0) + row.requests)
  const order = [...byModule].sort((a, b) => b[1] - a[1]).map(([module]) => module)
  const color = (module: string) => SERIES[order.indexOf(module) % SERIES.length]
  const nameOf = (code: string) => names?.get(code) ?? null

  return (
    <>
      <div className="uu-legend">
        {order.map((module) => (
          <span key={module}>
            <i style={{ background: color(module) }} />
            {moduleLabel(module)}
          </span>
        ))}
        <span>
          <i style={{ background: MUTED }} />
          Other modules
        </span>
      </div>
      <ChartBox label={label}>
        {(W, tip) => {
          const labelText = (code: string) => {
            const name = nameOf(code)
            return name ? `${shorten(name, 26)} · ${code}` : code
          }
          const labelW = Math.min(textWidth(accounts.map((account) => labelText(account.code))) + 12, Math.max(120, W * 0.45))
          const valueW = textWidth(accounts.map((account) => compact(account.total))) + 10
          const barH = 20
          const step = 30
          const span = Math.max(60, W - labelW - valueW)
          const maxChars = Math.max(12, Math.floor((labelW - 12) / 6.5))
          return (
            <svg className="uu-svg" width={W} height={accounts.length * step + 4}>
              {accounts.map((account, index) => {
                const y = index * step + 2
                const who = nameOf(account.code) ? `${nameOf(account.code)} (${account.code})` : account.code
                let offset = 0
                const segments = account.mods.map((module) => {
                  const start = offset
                  offset += module.share
                  return { module, start }
                })
                return (
                  <g key={account.code}>
                    <text x={labelW - 8} y={y + barH / 2} textAnchor="end" dominantBaseline="middle">
                      {shorten(labelText(account.code), maxChars)}
                    </text>
                    {segments.map(({ module, start }) => (
                      <rect
                        key={module.module}
                        x={labelW + start * span}
                        y={y}
                        width={Math.max(1, module.share * span)}
                        height={barH}
                        fill={color(module.module)}
                        stroke="var(--aa-surface)"
                        strokeWidth={1}
                        onMouseMove={(event) =>
                          tip.show(
                            [
                              `${who} · ${moduleLabel(module.module)}`,
                              `${fmt(module.requests)} requests`,
                              `${share(module.share)} of the account’s UI requests`,
                            ],
                            event,
                          )
                        }
                        onMouseLeave={tip.hide}
                      />
                    ))}
                    {offset < 0.999 ? (
                      <rect
                        x={labelW + offset * span}
                        y={y}
                        width={Math.max(0, (1 - offset) * span)}
                        height={barH}
                        fill={MUTED}
                        opacity={0.5}
                        onMouseMove={(event) =>
                          tip.show([`${account.code} · all other modules`, `${share(1 - offset)} of the account’s UI requests`], event)
                        }
                        onMouseLeave={tip.hide}
                      />
                    ) : null}
                    <text x={labelW + span + 6} y={y + barH / 2} dominantBaseline="middle">
                      {compact(account.total)}
                    </text>
                  </g>
                )
              })}
            </svg>
          )
        }}
      </ChartBox>
    </>
  )
}

function groupBy<T>(items: readonly T[], key: (item: T) => string): Map<string, T[]> {
  const map = new Map<string, T[]>()
  for (const item of items) {
    const id = key(item)
    const list = map.get(id)
    if (list === undefined) map.set(id, [item])
    else list.push(item)
  }
  return map
}
