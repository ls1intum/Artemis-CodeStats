import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { Users, GitPullRequest, ArrowUpRight } from 'lucide-react'
import { day, number } from '../migrations/format'
import type { Activity, Comparison } from './comparison'
import type { Point } from './history'

export function Period({ points }: { points: Point[] }) {
  const { baseline, days } = useSearch({ from: '/openapi' })
  const navigate = useNavigate({ from: '/openapi' })
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
      <span className="text-muted-foreground">
        {points.length > 1
          ? day(new Date(points[0].time).toISOString(), true) +
            ' – ' +
            day(new Date(points.at(-1)!.time).toISOString(), true) +
            ' · ' +
            number(points.length) +
            ' snapshots'
          : 'No comparison in this range'}
      </span>
      <div
        role="group"
        aria-label="Comparison period"
        className="flex flex-wrap gap-1 rounded-lg bg-muted p-1"
      >
        {([7, 28, undefined] as const).map((d) => (
          <button
            type="button"
            key={d ?? 'all'}
            aria-pressed={!baseline && days === d}
            onClick={() =>
              void navigate({
                search: (p) => ({ ...p, baseline: undefined, days: d }),
                resetScroll: false,
              })
            }
            className="cursor-pointer rounded-md px-3 py-1 text-xs font-medium aria-pressed:bg-background aria-pressed:shadow-sm"
          >
            {d ? d + ' days' : 'All comparable'}
          </button>
        ))}
      </div>
    </div>
  )
}

function People({
  data,
  compact = false,
}: {
  data: Activity
  compact?: boolean
}) {
  return (
    <ul
      className={
        compact
          ? 'grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2'
          : 'grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
      }
    >
      {data.people.map((person) => (
        <li
          key={person.name}
          className={
            'flex min-w-0 items-center gap-2.5 ' +
            (compact ? '' : 'rounded-lg border bg-card p-4')
          }
        >
          <span
            aria-hidden="true"
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-teal-50 text-xs font-semibold text-teal-900 ring-1 ring-teal-700/20"
          >
            {person.name
              .split(/\s+/)
              .slice(0, 2)
              .map((s) => s[0])
              .join('')
              .toUpperCase()}
          </span>
          <div className="grid gap-0.5">
            {compact ? (
              <Link
                to="/openapi"
                search={(p) => ({
                  ...p,
                  view: 'contributors',
                  contributor: person.name,
                  operation: undefined,
                })}
                className="text-sm font-semibold hover:text-blue-800 hover:underline"
              >
                {person.name}
              </Link>
            ) : (
              <span className="text-sm font-semibold">{person.name}</span>
            )}
            {!compact && (
              <>
                <span className="text-xs font-medium text-teal-800">
                  {number(person.switched)} switched · {number(person.enabled)}{' '}
                  enabled
                </span>
                <span className="text-xs leading-relaxed text-muted-foreground">
                  {[...person.modules].sort().join(' · ')}
                </span>
              </>
            )}
          </div>
        </li>
      ))}
    </ul>
  )
}

export function Highlights({
  rows,
  data,
  scoped,
}: {
  rows: Comparison
  data: Activity
  scoped: boolean
}) {
  const active = rows.filter((r) => r.state !== 'outside')
  if (!data.people.length && (scoped || !active.length)) return null
  return (
    <div
      className={
        'grid min-w-0 gap-4 ' +
        (!scoped && data.people.length ? 'lg:grid-cols-[1fr_1.3fr]' : '')
      }
    >
      {!scoped && active.length > 0 && (
        <section
          aria-label="Module overview"
          className="grid content-center gap-3 rounded-xl border bg-card px-5 py-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">
              {active.length} modules with matched calls
            </h2>
            <Link
              to="/openapi"
              search={(p) => ({
                ...p,
                view: 'modules',
                group: undefined,
                operation: undefined,
              })}
              className="text-xs font-medium text-blue-800 hover:underline"
            >
              Compare modules →
            </Link>
          </div>
          <div className="grid grid-cols-3 divide-x">
            {(
              [
                ['generated', 'Generated only'],
                ['mixed', 'Both types'],
                ['manual', 'Handwritten only'],
              ] as const
            ).map(([state, title]) => (
              <Link
                key={state}
                className="grid content-start gap-1 px-2 first:pl-0 last:pr-0 hover:underline sm:px-4"
                to="/openapi"
                search={(p) => ({
                  ...p,
                  view: 'modules',
                  group: state,
                  operation: undefined,
                })}
              >
                <span
                  className={
                    'text-xl font-semibold ' +
                    (state === 'generated'
                      ? 'text-teal-800'
                      : state === 'mixed'
                        ? 'text-indigo-800'
                        : 'text-blue-800')
                  }
                >
                  {active.filter((r) => r.state === state).length}
                </span>
                <span className="text-xs text-muted-foreground">{title}</span>
              </Link>
            ))}
          </div>
        </section>
      )}
      {!!data.people.length && (
        <section
          aria-label="Contributor highlights"
          className="grid content-center gap-3 rounded-xl border bg-card px-5 py-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-1">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <Users size={16} aria-hidden="true" />
              Migration contributors
            </h2>
            <Link
              to="/openapi"
              search={(p) => ({
                ...p,
                view: 'contributors',
                contributor: undefined,
                operation: undefined,
              })}
              className="text-xs font-medium text-blue-800 hover:underline"
            >
              See the changes →
            </Link>
          </div>
          <People data={data} compact />
        </section>
      )}
    </div>
  )
}

export function Contributors({
  data,
  points,
  repositoryUrl,
}: {
  data: Activity
  points: Point[]
  repositoryUrl: string
}) {
  const { contributor } = useSearch({ from: '/openapi' })
  const navigate = useNavigate({ from: '/openapi' })
  const selected = data.people.some((p) => p.name === contributor)
    ? contributor
    : undefined
  const changes = new Map<string, Activity['groups']>()
  for (const g of data.groups) {
    if (selected && !g.source?.people.includes(selected)) continue
    const key = g.to + '/' + (g.source?.commit ?? 'unassigned')
    const rows = changes.get(key) ?? []
    rows.push(g)
    changes.set(key, rows)
  }
  return (
    <section aria-label="Migration contributors" className="grid min-w-0 gap-5">
      <Period points={points} />
      <div className="grid min-w-0 gap-3">
        <h2 className="text-lg font-semibold">Migration contributors</h2>
        {!data.groups.length ? (
          <p className="rounded-xl border bg-card p-5 text-sm">
            No comparable switches or new generated methods for existing
            handwritten endpoints were recorded in this selection. Try a wider
            period or all modules.
          </p>
        ) : (
          <>
            <div className="grid gap-3 rounded-xl border bg-card p-5 text-sm sm:grid-cols-2">
              <div>
                <strong className="mr-2 text-2xl text-teal-800">
                  {number(data.switched)}
                </strong>{' '}
                endpoint switches
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  Generated calls replaced the last observed handwritten use.
                </p>
              </div>
              <div>
                <strong className="mr-2 text-2xl text-blue-800">
                  {number(data.enabled)}
                </strong>{' '}
                endpoints enabled
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  A generated method became available for an existing
                  handwritten endpoint.
                </p>
              </div>
            </div>
            <People data={data} />
            <p className="text-xs leading-relaxed text-muted-foreground">
              Each change counts once above. Co-authors share the same change,
              so individual numbers overlap. An endpoint can be enabled and
              switched in separate steps or in the same change.{' '}
              {data.unassigned > 0 &&
                number(data.unassigned) +
                  ' changes have no unique source credit.'}
            </p>
            <details className="text-sm">
              <summary className="cursor-pointer font-medium">
                How we identify contributors
              </summary>
              <p className="mt-2 max-w-3xl leading-relaxed text-muted-foreground">
                We follow the same method, path and server owner between
                consecutive snapshots. We look for a single non-merge commit
                touching the relevant request files and a changed line at a
                recorded call or generated method. Author and co-author names
                come from Git. Dates show when the change was first observed. A
                regeneration can enable methods in several modules. We leave
                ambiguous changes uncredited. These counts describe the changes
                we can trace. Reviews, design work and changes before this
                period may be missing.
              </p>
            </details>
          </>
        )}
      </div>
      {!!data.groups.length && (
        <div className="min-w-0 rounded-xl border bg-card">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b p-4">
            <h3 className="font-semibold">Source changes</h3>
            <select
              aria-label="Filter contributions"
              className="h-9 rounded-md border bg-background px-2 text-sm"
              value={selected ?? ''}
              onChange={(e) => {
                const value = e.target.value
                void navigate({
                  search: (p) => ({ ...p, contributor: value || undefined }),
                  resetScroll: false,
                })
              }}
            >
              <option value="">All contributors</option>
              {data.people.map((p) => (
                <option key={p.name}>{p.name}</option>
              ))}
            </select>
          </div>
          <ul className="divide-y">
            {[...changes].map(([key, rows]) => {
              const g = rows[0]
              const counts = (kind: 'switch' | 'enable') =>
                rows.reduce(
                  (total, row) =>
                    total + (row.kind === kind ? row.operationIds.length : 0),
                  0,
                )
              const switched = counts('switch'),
                enabled = counts('enable')
              const pr = g.source?.title.match(/\(#(\d+)\)$/)?.[1]
              return (
                <li
                  key={key}
                  className="grid min-w-0 gap-2 px-4 py-4 text-sm sm:grid-cols-[7rem_1fr_auto] sm:px-5"
                >
                  <span className="text-xs text-muted-foreground">
                    {day(g.date, true)}
                  </span>
                  <div className="grid min-w-0 gap-1.5">
                    <div className="flex flex-wrap gap-2">
                      <strong>
                        {g.source?.people.join(' & ') ?? 'Unassigned'}
                      </strong>
                      <span className="text-muted-foreground">
                        · {[...new Set(rows.map((r) => r.moduleId))].join(', ')}
                      </span>
                    </div>
                    {g.source ? (
                      <a
                        className="inline-flex w-fit items-center gap-1 font-medium text-blue-800 hover:underline"
                        href={repositoryUrl + '/commit/' + g.source.commit}
                      >
                        {g.source.title
                          .replace(/^Development: /, '')
                          .replace(/ \(#\d+\)$/, '')}{' '}
                        <ArrowUpRight
                          size={14}
                          className="shrink-0"
                          aria-hidden="true"
                        />
                      </a>
                    ) : (
                      <a
                        className="text-blue-800 underline"
                        href={
                          repositoryUrl + '/compare/' + g.start + '...' + g.end
                        }
                      >
                        Inspect this interval
                      </a>
                    )}
                    <details>
                      <summary className="cursor-pointer text-xs font-medium text-muted-foreground">
                        Inspect endpoints
                      </summary>
                      <div className="mt-2 grid gap-2">
                        {rows.map((row) => (
                          <div
                            className="grid gap-1"
                            key={row.moduleId + row.kind}
                          >
                            <strong className="mt-1 text-xs">
                              {row.moduleId} ·{' '}
                              {row.kind === 'switch' ? 'Switched' : 'Enabled'}
                            </strong>
                            {row.operationIds.map((id) => (
                              <Link
                                className="font-mono text-xs text-blue-800 hover:underline"
                                to="/openapi"
                                key={id}
                                search={{
                                  module: row.moduleId,
                                  view: 'endpoints',
                                  snapshot: g.end,
                                  operation: id,
                                }}
                              >
                                {id}
                              </Link>
                            ))}
                          </div>
                        ))}
                      </div>
                    </details>
                  </div>
                  <div className="flex items-start gap-2 sm:flex-col sm:items-end">
                    {switched > 0 && (
                      <span className="rounded-md bg-teal-50 px-2 py-1 text-xs font-semibold text-teal-900">
                        {switched} switched
                      </span>
                    )}
                    {enabled > 0 && (
                      <span className="rounded-md bg-blue-50 px-2 py-1 text-xs font-semibold text-blue-900">
                        {enabled} enabled
                      </span>
                    )}
                    {pr && (
                      <a
                        href={repositoryUrl + '/pull/' + pr}
                        className="inline-flex items-center gap-1 text-xs text-blue-800 hover:underline"
                      >
                        <GitPullRequest size={13} aria-hidden="true" />#{pr}
                      </a>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </section>
  )
}
