import { useMemo, useState } from 'react'
import { Link, useSearch, useNavigate } from '@tanstack/react-router'
import { number, percent } from '../migrations/format'
import { Section } from './presentation'
import { moduleRows } from './summary'
import type { ModuleAssessment, Snapshot } from './model'
import type { Activity, Comparison } from './comparison'

const groups = [
  ['all', 'All areas'],
  ['mixed', 'Both types'],
  ['generated', 'Generated only'],
  ['manual', 'Handwritten only'],
  ['ready', 'Ready to switch'],
  ['outside', 'No matched scope'],
] as const
const columns = [
  ['id', 'Module'],
  ['share', 'Generated share'],
  ['backlog', 'Handwritten'],
  ['delta', 'Change'],
  ['ready', 'Switchable'],
  ['other', 'No match'],
  ['operations', 'Unique operations'],
  ['missing', 'Missing contracts'],
  ['manual', 'Handwritten calls'],
] as const
type SortKey = (typeof columns)[number][0]

function Meter({ row }: { row: Comparison[number] }) {
  if (row.share === undefined)
    return <span className="text-muted-foreground">—</span>
  return (
    <div className="grid gap-1">
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
        <strong className={row.generated ? 'text-teal-800' : ''}>
          {percent(row.generated, row.matched)}
        </strong>
        <span className="text-xs text-muted-foreground">
          {row.generated} / {row.matched}
        </span>
      </div>
      <div
        aria-hidden="true"
        className="h-1.5 overflow-hidden rounded-sm bg-blue-100"
      >
        <div
          className="h-full bg-teal-700"
          style={{ width: row.share * 100 + '%' }}
        />
      </div>
    </div>
  )
}

export function ModuleMap({ rows }: { rows: Comparison }) {
  const active = rows
    .filter((r) => r.share !== undefined)
    .sort(
      (a, b) =>
        b.share! - a.share! ||
        b.matched - a.matched ||
        a.id.localeCompare(b.id),
    )
  if (!active.length) return null
  return (
    <section
      aria-label="Progress by module"
      className="rounded-xl border bg-card p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Progress by module</h2>
        <Link
          to="/openapi"
          search={(p) => ({
            ...p,
            view: 'modules',
            group: undefined,
            operation: undefined,
          })}
          className="text-sm font-medium text-blue-800 hover:underline"
        >
          Compare all {rows.length} areas →
        </Link>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        Generated only / matched endpoints. Select a module to see its burndown
        and next steps.
      </p>
      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6">
        {active.map((r) => (
          <Link
            className="grid content-between gap-1.5 rounded-lg border p-2.5 hover:border-blue-500 hover:bg-blue-50"
            key={r.id}
            to="/openapi"
            search={(p) => ({
              ...p,
              module: r.id,
              operation: undefined,
              view: undefined,
              action: undefined,
              group: undefined,
              q: undefined,
              batch: undefined,
              usage: undefined,
            })}
          >
            <span className="text-sm font-medium">{r.id}</span>
            <div className="text-xs">
              <Meter row={r} />
            </div>
          </Link>
        ))}
      </div>
    </section>
  )
}

export function Modules({
  snapshot,
  modules,
  comparison,
  activity,
  onSelect,
}: {
  snapshot: Snapshot
  modules: ModuleAssessment[]
  comparison: Comparison
  activity: Activity
  onSelect: (id: string) => void
}) {
  const [sort, setSort] = useState<SortKey>('ready')
  const [metric, setMetric] = useState<SortKey>('share')
  const column = (key: SortKey) =>
    key === 'id' || key === metric ? 'p-2' : 'hidden p-2 sm:table-cell'
  const [descending, setDescending] = useState(true)
  const [query, setQuery] = useState('')
  const { group = 'all' } = useSearch({ from: '/openapi' })
  const navigate = useNavigate({ from: '/openapi' })
  const rows = useMemo(
    () =>
      moduleRows(snapshot, modules).map((row) => {
        const match = comparison.find((c) => c.id === row.module.id)!
        return {
          ...row,
          id: row.module.id,
          match,
          share: match.share,
          delta: match.delta,
          ready: match.measured ? match.ready : undefined,
          other: match.measured ? match.other : undefined,
        }
      }),
    [snapshot, modules, comparison],
  )
  const sorted = rows
    .filter(
      (r) =>
        r.id.toLowerCase().includes(query.trim().toLowerCase()) &&
        (group === 'all' ||
          (group === 'ready' ? r.ready : r.match.state === group)),
    )
    .sort((a, b) => {
      const nameOrder = a.id.localeCompare(b.id)
      const tie =
        sort === 'ready'
          ? (b.backlog ?? -1) - (a.backlog ?? -1) || nameOrder
          : nameOrder
      if (sort === 'id') return descending ? -tie : tie
      const left = a[sort],
        right = b[sort]
      if (left === undefined) return right === undefined ? tie : 1
      if (right === undefined) return -1
      return (descending ? right - left : left - right) || tie
    })
  return (
    <Section
      title="All module assessments"
      description="Generated share uses matched endpoints. Handwritten includes mixed use. Change is the net change in handwritten endpoints over the selected period. Switchable endpoints already have a generated method."
    >
      {modules.length > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            aria-label="Filter modules"
            className="h-9 w-full rounded-md border px-3 text-sm sm:w-56"
            placeholder="Find a server module"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <select
            aria-label="Module group"
            className="h-9 rounded-md border px-2 text-sm"
            value={group}
            onChange={(e) => {
              const value = e.target.value as typeof group
              void navigate({
                search: (p) => ({
                  ...p,
                  group: value === 'all' ? undefined : value,
                }),
                resetScroll: false,
              })
            }}
          >
            {groups.map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
          <span role="status" className="text-xs text-muted-foreground">
            {sorted.length} of {rows.length} areas
          </span>
        </div>
      )}
      <label className="flex items-center justify-between gap-2 text-sm sm:hidden">
        Compare by
        <select
          className="h-10 min-w-0 rounded-md border bg-background px-2"
          value={metric}
          onChange={(event) => {
            const key = event.target.value as SortKey
            setMetric(key)
            setSort(key)
            setDescending(true)
          }}
        >
          {columns.slice(1).map(([key, title]) => (
            <option key={key} value={key}>
              {title}
            </option>
          ))}
        </select>
      </label>
      {!sorted.length && <p>No module matches this search.</p>}
      <div className="relative max-h-[42rem] overflow-auto">
        <table className="w-full table-fixed text-left text-sm sm:min-w-[1010px] sm:table-auto">
          <caption className="sr-only">OpenAPI module inventory</caption>
          <thead className="sticky top-0 z-10 bg-slate-50 text-xs shadow-xs [overflow-wrap:normal]">
            <tr>
              {columns.map(([key, title]) => (
                <th
                  key={key}
                  scope="col"
                  aria-sort={
                    sort === key
                      ? descending
                        ? 'descending'
                        : 'ascending'
                      : 'none'
                  }
                  className={
                    column(key) +
                    ' ' +
                    (key === 'id'
                      ? 'sticky left-0 bg-slate-50 max-sm:w-[45%]'
                      : key === 'share'
                        ? 'sm:min-w-40'
                        : '')
                  }
                >
                  <button
                    className="flex cursor-pointer items-center gap-1 py-1 text-left hover:text-blue-800 [overflow-wrap:normal]"
                    type="button"
                    onClick={() => {
                      if (key !== 'id') setMetric(key)
                      setSort(key)
                      setDescending(key === sort ? !descending : key !== 'id')
                    }}
                  >
                    <span>{title}</span>
                    <span aria-hidden="true">
                      {key === sort ? (descending ? '↓' : '↑') : '↕'}
                    </span>
                    {key === 'missing' && (
                      <span className="sr-only">
                        sort by missing specification operations
                      </span>
                    )}
                    {key === 'manual' && (
                      <span className="sr-only">sort by handwritten calls</span>
                    )}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sorted.map((r) => {
              const recent = activity.groups.find(
                (g) => g.moduleId === r.id && g.kind === 'switch' && g.source,
              )
              return (
                <tr key={r.id} className="border-t">
                  <th
                    scope="row"
                    className="sticky left-0 w-44 max-w-44 bg-card p-2 text-left font-medium max-sm:w-auto max-sm:max-w-none"
                  >
                    <button
                      className="cursor-pointer text-blue-800 hover:underline"
                      type="button"
                      onClick={() => onSelect(r.id)}
                    >
                      {r.id}
                    </button>
                    {recent?.source && (
                      <Link
                        className="mt-0.5 block text-xs font-normal text-muted-foreground hover:underline"
                        to="/openapi"
                        search={(p) => ({
                          ...p,
                          view: 'contributors',
                          module: r.id,
                          operation: undefined,
                          contributor: undefined,
                          group: undefined,
                        })}
                      >
                        {recent.source.people.join(' & ')}
                      </Link>
                    )}
                    {r.module.inventory.state === 'no-rest' && (
                      <span className="block text-xs font-normal text-muted-foreground">
                        No owned routes
                      </span>
                    )}
                  </th>
                  <td className={column('share')}>
                    <Meter row={r.match} />
                  </td>
                  <td className={column('backlog')}>
                    {r.backlog ? (
                      <Link
                        className="font-semibold text-blue-800 underline"
                        to="/openapi"
                        search={(p) => ({
                          ...p,
                          view: 'next',
                          module: r.id,
                          operation: undefined,
                          action: undefined,
                          q: undefined,
                          batch: undefined,
                          group: undefined,
                        })}
                      >
                        {number(r.backlog)}
                      </Link>
                    ) : (
                      (r.backlog ?? '—')
                    )}
                    {r.mixed > 0 && (
                      <span className="block text-xs text-muted-foreground">
                        {r.mixed} mixed{' '}
                        {r.mixed === 1 ? 'operation' : 'operations'}
                      </span>
                    )}
                  </td>
                  <td
                    className={
                      column('delta') +
                      ' font-medium ' +
                      (r.delta && r.delta < 0
                        ? 'text-teal-800'
                        : r.delta
                          ? 'text-amber-900'
                          : 'text-muted-foreground')
                    }
                  >
                    {r.delta === undefined
                      ? '—'
                      : (r.delta > 0 ? '+' : '') + number(r.delta)}
                  </td>
                  <td className={column('ready')}>
                    {r.ready ? (
                      <Link
                        className="rounded-md bg-blue-50 px-2 py-1 font-semibold text-blue-800 underline"
                        to="/openapi"
                        search={(p) => ({
                          ...p,
                          view: 'next',
                          module: r.id,
                          action: 'replace',
                          operation: undefined,
                          batch: undefined,
                          q: undefined,
                          group: undefined,
                        })}
                      >
                        {r.ready}
                      </Link>
                    ) : (
                      (r.ready ?? '—')
                    )}
                  </td>
                  <td className={column('other')}>
                    {r.other ? (
                      <Link
                        className="text-blue-800 underline"
                        to="/openapi"
                        search={(p) => ({
                          ...p,
                          view: 'endpoints',
                          module: r.id,
                          usage: 'other',
                          operation: undefined,
                          group: undefined,
                        })}
                      >
                        {r.other}
                      </Link>
                    ) : (
                      (r.other ?? '—')
                    )}
                  </td>
                  <td className={column('operations')}>
                    {r.operations ?? '—'}
                  </td>
                  <td className={column('missing')}>{r.missing ?? '—'}</td>
                  <td className={column('manual')}>{r.manual ?? '—'}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">
        Names link to the latest credited switch in the period. No match means
        no confirmed web caller. A dash means no comparable measurement. See
        Scope &amp; sources for contract and generated method coverage.
      </p>
    </Section>
  )
}
