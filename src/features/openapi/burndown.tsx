import { useNavigate, useSearch } from '@tanstack/react-router'
import { useId, useMemo, useState } from 'react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceDot,
  XAxis,
  YAxis,
} from 'recharts'
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react'
import { ChartContainer, ChartTooltip } from '@/components/ui/chart'
import { day, dayTime, number } from '../migrations/format'
import raw from '@/generated/openapi-history.json?raw'
import {
  compareCohort,
  seriesFor,
  windowStats,
  type Archive,
  type Metric,
  type Point,
} from './history'
import { Weekly } from './weekly'
import { Cohort } from './cohort'
import type { Manifest } from './model'

// Only the digest-keyed summary travels with this lazy route. Full evidence loads on selection.
const archive: Archive = JSON.parse(raw)
const metrics = {
  operations: [
    'Operations with handwritten calls',
    'Endpoints still using handwritten HTTP. The dashed line follows only those present at the start.',
  ],
  manual: [
    'Handwritten call sites',
    'Resolved production calls through handwritten HTTP, excluding wrapper implementations.',
  ],
  lines: [
    'Handwritten HTTP source lines',
    'Distinct files and lines reached by resolved handwritten callers. Shared wrappers count once per line. A single line can serve multiple operations.',
  ],
  generated: [
    'Generated call sites',
    'Resolved production calls through generated methods. Growth can include new features.',
  ],
  unresolved: [
    'Unresolved call sites',
    'Calls that need analysis before they can be classified. These do not count as handwritten work.',
  ],
  contracts: [
    'Missing contracts',
    'Known server operations absent from the specification, including operations without a detected web caller.',
  ],
  transport: [
    'Operations missing transport',
    'Known server operations without matching generated transport, including missing contracts.',
  ],
} satisfies Record<Metric, [string, string]>
const format = (v: number | null) => (v === null ? 'Unknown' : number(v))
const signed = (v: number) => (v > 0 ? '+' : '') + number(v)
const date = (time: number) => day(new Date(time).toISOString())
const timestamp = (point: Point) => dayTime(new Date(point.time).toISOString())

export function Burndown({
  manifest,
  repositoryUrl,
  commit,
  moduleId,
  select,
}: {
  manifest: Manifest
  repositoryUrl: string
  commit: string
  moduleId?: string
  select: (commit: string) => void
}) {
  const series = useMemo(
    () => seriesFor(archive, manifest, commit, moduleId),
    [manifest, commit, moduleId],
  )
  const {
    metric = 'operations',
    days = Infinity,
    baseline,
  } = useSearch({
    from: '/openapi',
  })
  const navigate = useNavigate({ from: '/openapi' })
  const [zero, setZero] = useState(false)
  const gradient = useId().replace(/:/g, '')
  if (series.length < 2)
    return (
      <p className="rounded-lg border p-4 text-sm text-muted-foreground">
        Burndown unavailable. This scope needs two matching snapshots from the
        same analyzer.
      </p>
    )
  const from = baseline
    ? series.slice(0, -1).findIndex((p) => p.commit === baseline)
    : -1
  const custom = from >= 0
  const { points, first, last, delta, movement } = windowStats(
    custom ? series.slice(from) : series,
    metric,
    custom ? Infinity : days,
  )
  const comparison = metric === 'operations' ? compareCohort(points) : null
  const start = points[0]
  const end = points.at(-1)!
  const values = points.flatMap((p) => p[metric] ?? [])
  const min = Math.min(
    ...values,
    ...(comparison?.samples.map((p) => p.original) ?? []),
  )
  const max = Math.max(...values)
  const padding = Math.max(1, Math.ceil((max - min) * 0.12))
  const floor = zero ? 0 : Math.max(0, min - padding)
  const color =
    metric === 'generated'
      ? 'var(--chart-2)'
      : metric === 'unresolved'
        ? 'var(--color-remaining)'
        : 'var(--color-status-locked)'
  const good =
    delta !== null && (metric === 'generated' ? delta > 0 : delta < 0)
  const Icon = !delta ? Minus : delta < 0 ? ArrowDownRight : ArrowUpRight
  const [title, description] = metrics[metric]
  const changes = points.flatMap((p, i) => {
    const prior = points[i - 1]?.[metric]
    const current = p[metric]
    return prior != null && current != null && current !== prior
      ? [{ p, before: points[i - 1].commit, delta: current - prior }]
      : []
  })
  const largest = changes.sort(
    (a, b) => Math.abs(b.delta) - Math.abs(a.delta),
  )[0]
  return (
    <section
      aria-label="Migration burndown"
      className="min-w-0 overflow-hidden rounded-xl border bg-card shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3 sm:px-6">
        <h2 className="font-semibold">Migration burndown</h2>
        <div className="flex min-w-0 flex-wrap items-center gap-3 text-sm">
          <select
            aria-label="Burndown metric"
            value={metric}
            onChange={(e) => {
              const value = e.target.value as Metric
              void navigate({
                search: (previous) => ({
                  ...previous,
                  metric: value === 'operations' ? undefined : value,
                }),
              })
            }}
            className="h-9 max-w-full rounded-md border bg-background px-2"
          >
            {Object.entries(metrics).map(([key, [label]]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
          <div
            className="flex rounded-lg bg-muted p-1"
            role="group"
            aria-label="Burndown range"
          >
            {[7, 28, Infinity].map((range) => (
              <button
                type="button"
                key={range}
                aria-pressed={!custom && days === range}
                className="cursor-pointer rounded-md px-3 py-1 text-xs font-medium aria-pressed:bg-background aria-pressed:shadow-sm"
                onClick={() =>
                  void navigate({
                    search: (previous) => ({
                      ...previous,
                      baseline: undefined,
                      days: range === 7 || range === 28 ? range : undefined,
                    }),
                  })
                }
              >
                {range === Infinity ? 'All comparable' : range + ' days'}
              </button>
            ))}
          </div>
        </div>
      </div>
      {baseline && !custom && (
        <p role="status" className="bg-muted px-4 py-2 text-sm">
          That baseline is unavailable or outside this comparable period.
          Showing the selected range.{' '}
          <button
            className="underline"
            onClick={() =>
              void navigate({
                search: (previous) => ({ ...previous, baseline: undefined }),
              })
            }
          >
            Clear baseline
          </button>
        </p>
      )}
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 p-4 sm:p-5 lg:grid-cols-[minmax(0,1fr)_17rem] lg:gap-6">
        <div className="grid min-w-0 gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              className="flex flex-wrap items-center gap-3 tabular-nums"
              aria-live="polite"
            >
              <strong className="text-4xl font-semibold tracking-tight">
                {format(last)}
              </strong>
              {delta !== null && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-sm font-medium ${!delta ? 'bg-muted' : good ? 'bg-teal-500/10 text-teal-800 dark:text-teal-300' : 'bg-orange-500/10 text-orange-800 dark:text-orange-300'}`}
                >
                  <Icon size={16} aria-hidden="true" />
                  {signed(delta)} since {date(start.time)}
                </span>
              )}
            </div>
            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={zero}
                onChange={(e) => setZero(e.target.checked)}
              />
              Start axis at zero
            </label>
          </div>
          <p className="text-sm text-muted-foreground">{description}</p>
          {values.length >= 2 && start.time < end.time ? (
            <ChartContainer
              aria-hidden="true"
              className="h-60 w-full aspect-auto sm:h-72"
              config={{ [metric]: { label: title, color } }}
            >
              <AreaChart
                data={comparison?.samples ?? points}
                margin={{ top: 12, right: 18, left: 0, bottom: 0 }}
                accessibilityLayer={false}
              >
                <defs>
                  <linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0%" stopColor={color} stopOpacity={0.22} />
                    <stop offset="100%" stopColor={color} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} strokeDasharray="3 4" />
                <XAxis
                  dataKey="time"
                  type="number"
                  domain={['dataMin', 'dataMax']}
                  scale="utc"
                  tickFormatter={date}
                  tickLine={false}
                  axisLine={false}
                  minTickGap={30}
                  tickMargin={10}
                />
                <YAxis
                  allowDecimals={false}
                  domain={[floor, max + padding]}
                  width={48}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={number}
                />
                <ChartTooltip
                  isAnimationActive={false}
                  content={({ active, payload }) => {
                    const p: (Point & { original?: number }) | undefined =
                      payload?.[0]?.payload
                    if (!active || !p) return null
                    return (
                      <div className="grid max-w-48 gap-1 rounded-lg border bg-background p-3 text-xs shadow-lg">
                        <strong>{timestamp(p)}</strong>
                        <span className="font-mono text-muted-foreground">
                          {p.commit.slice(0, 8)}
                        </span>
                        <span>{title}</span>
                        <strong className="text-lg tabular-nums">
                          {format(p[metric])}
                        </strong>
                        {p.original !== undefined && (
                          <span>{number(p.original)} from starting cohort</span>
                        )}
                        {metric === 'operations' &&
                          p.commit !== start.commit &&
                          p.movement && (
                            <span>
                              {p.movement.entered} entered · {p.movement.left}{' '}
                              left
                            </span>
                          )}
                      </div>
                    )
                  }}
                />
                <Area
                  dataKey={metric}
                  type="stepAfter"
                  baseValue={floor}
                  stroke={color}
                  strokeWidth={2.5}
                  fill={`url(#${gradient})`}
                  fillOpacity={1}
                  isAnimationActive={false}
                  connectNulls={false}
                  activeDot={{ r: 5 }}
                />
                {comparison && (
                  <Area
                    type="stepAfter"
                    baseValue={floor}
                    dataKey="original"
                    stroke="var(--chart-2)"
                    strokeDasharray="5 4"
                    strokeWidth={2}
                    fill="none"
                    activeDot={{ r: 3 }}
                    isAnimationActive={false}
                  />
                )}
                {[start, end].map(
                  (p) =>
                    p[metric] !== null && (
                      <ReferenceDot
                        key={p.commit}
                        x={p.time}
                        y={p[metric]}
                        r={4}
                        stroke="var(--card)"
                        strokeWidth={2}
                        fill={color}
                      />
                    ),
                )}
              </AreaChart>
            </ChartContainer>
          ) : (
            <p className="rounded-lg bg-muted p-4 text-sm">
              Too few measurements in this range. Select another metric or a
              longer range.
            </p>
          )}
          {comparison && (
            <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs">
              <span className="inline-flex items-center gap-2">
                <span
                  className="w-6 border-t-[3px]"
                  style={{ borderColor: color }}
                />
                All remaining endpoints
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="w-6 border-t-2 border-dashed border-chart-2" />
                Still open from the start
              </span>
            </div>
          )}
          <p className="text-xs text-muted-foreground">
            {points.length} comparable snapshots · {date(start.time)} –{' '}
            {date(end.time)} UTC · Counts may be partial. Gaps indicate
            unavailable evidence.
          </p>
        </div>
        <div className="flex min-w-0 flex-col gap-3 rounded-lg bg-slate-50 p-4 text-sm">
          <h3 className="font-semibold">What changed</h3>
          <label className="grid gap-1 text-xs text-muted-foreground">
            Compare from
            <select
              className="h-8 min-w-0 max-w-full rounded-md border bg-background px-1 text-foreground"
              value={custom ? baseline : ''}
              onChange={(event) => {
                const value = event.target.value
                void navigate({
                  search: (previous) => ({
                    ...previous,
                    baseline: value || undefined,
                    days: undefined,
                  }),
                })
              }}
            >
              <option value="">Use range start</option>
              {series
                .slice(0, -1)
                .reverse()
                .map((point) => (
                  <option key={point.commit} value={point.commit}>
                    {timestamp(point)} · {point.commit.slice(0, 8)}
                  </option>
                ))}
            </select>
          </label>
          <dl className="grid gap-2 tabular-nums">
            <div className="flex justify-between gap-2">
              <dt>At start</dt>
              <dd>{format(first)}</dd>
            </div>
            {metric === 'operations' && movement && (
              <>
                <div className="flex justify-between gap-2">
                  <dt>Added or returned</dt>
                  <dd>+{number(movement.entered)}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>Left with generated calls</dt>
                  <dd className="text-teal-800">
                    −{number(movement.generatedAfter)}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>Other exits</dt>
                  <dd>−{number(movement.left - movement.generatedAfter)}</dd>
                </div>
              </>
            )}
            <div className="flex justify-between gap-2 border-t pt-2 font-semibold">
              <dt>At end</dt>
              <dd>{format(last)}</dd>
            </div>
          </dl>
          {metric === 'operations' && movement && movement.left > 0 && (
            <p className="text-xs leading-relaxed">
              {number(movement.generatedAfter)} of {number(movement.left)} exits
              showed generated use in the next observation. Others may reflect
              removals, renames or lost matches. Repeated changes count each
              time.
            </p>
          )}
          {!largest && delta === 0 && values.length === points.length && (
            <p className="text-xs">
              No change in the observed count across these snapshots.
            </p>
          )}
          {largest && (
            <div className="mt-auto border-t pt-3">
              <p className="text-xs text-muted-foreground">Largest shift</p>
              <button
                type="button"
                className="mt-1 cursor-pointer text-left font-medium underline underline-offset-4"
                onClick={() => select(largest.p.commit)}
              >
                {signed(largest.delta)} on {date(largest.p.time)} ·{' '}
                {largest.p.commit.slice(0, 8)}
              </button>
              {metric === 'operations' && (
                <button
                  type="button"
                  className="mt-2 block cursor-pointer text-xs font-medium text-blue-800 underline"
                  onClick={() =>
                    void navigate({
                      search: (p) => ({
                        ...p,
                        baseline: largest.before,
                        snapshot: largest.p.commit,
                        days: undefined,
                        operation: undefined,
                      }),
                    })
                  }
                >
                  Inspect this interval
                </button>
              )}
              <a
                className="mt-2 block text-xs underline underline-offset-4"
                href={`${repositoryUrl}/compare/${largest.before}...${largest.p.commit}`}
              >
                Compare Artemis changes
              </a>
            </div>
          )}
        </div>
      </div>
      {comparison && (
        <Cohort
          comparison={comparison}
          ids={archive.ids}
          key={start.commit + end.commit + moduleId}
        />
      )}
      {comparison && <Weekly points={points} />}
      <details
        key={metric + start.commit + commit}
        className="border-t px-4 py-3 text-sm sm:px-6"
      >
        <summary className="cursor-pointer font-medium">
          Inspect snapshots and changes ({points.length})
        </summary>
        <div className="mt-3 max-h-72 overflow-auto">
          <table className="w-full text-right text-xs tabular-nums">
            <caption className="sr-only">{title} by snapshot</caption>
            <thead className="sticky top-0 bg-card">
              <tr>
                <th className="text-left">Snapshot (UTC)</th>
                <th>Artemis</th>
                <th>Count</th>
                <th>Change</th>
                {comparison && <th>From start</th>}
              </tr>
            </thead>
            <tbody>
              {points
                .map((p, i) => {
                  const before = points[i - 1]?.[metric],
                    current = p[metric]
                  return (
                    <tr className="border-t" key={p.commit}>
                      <th scope="row" className="py-2 text-left font-normal">
                        {timestamp(p)}
                      </th>
                      <td>
                        <button
                          className="cursor-pointer font-mono underline"
                          onClick={() => select(p.commit)}
                        >
                          {p.commit.slice(0, 8)}
                        </button>
                      </td>
                      <td>{format(current)}</td>
                      <td>
                        {before != null && current !== null
                          ? signed(current - before)
                          : '—'}
                      </td>
                      {comparison && (
                        <td>{number(comparison.samples[i].original)}</td>
                      )}
                    </tr>
                  )
                })
                .reverse()}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  )
}
