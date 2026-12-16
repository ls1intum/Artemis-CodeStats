import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { number } from '../migrations/format'
import { PagedList, Section, Source } from './presentation'
import { evidenceRows, manualLines, uncertainty, webScope } from './analysis'
import { callSiteBucket, type Snapshot } from './model'
import type { ReportScope } from './summary'

const cohorts = [
  ['observed', 'Observed web use'],
  ['declared', 'Declared web scope'],
  ['unknown', 'Web relevance uncertain'],
  ['server', 'Explicitly server-only'],
  ['all', 'All known operations'],
] as const

export function Analysis({
  scope,
  snapshot,
}: {
  scope: ReportScope
  snapshot: Snapshot
}) {
  const [cohort, setCohort] = useState<(typeof cohorts)[number][0]>('observed')
  const [row, setRow] = useState<number>()
  const groups = cohorts.map(([id, label]) => ({
    id,
    label,
    items: scope.operations.filter((o) => id === 'all' || webScope(o) === id),
  }))
  const active = groups.find((g) => g.id === cohort)!
  const measurements = (
    scope.modules.length === 1 ? scope.modules[0] : snapshot
  ).measurements
  const rows = evidenceRows(active.items, measurements)
  const colors = {
    coverage: 'bg-chart-3',
    generated: 'bg-chart-2',
    manual: 'bg-status-locked',
    mixed: 'bg-remaining',
    unknown: 'bg-muted-foreground',
  }
  const items = row === undefined ? active.items : rows[row].items
  const n = active.items.length
  const inventory = measurements.uniqueOperations.state === 'measured'
  return (
    <div className="grid min-w-0 gap-5">
      <Section
        title="Which operations belong in the migration?"
        description="Web use comes from production caller evidence. Declared scope comes from explicit metadata. A missing caller alone cannot establish server-only status."
      >
        {inventory ? (
          <>
            <div
              role="group"
              aria-label="Operation population"
              className="flex flex-wrap gap-2"
            >
              {groups.map((g) => (
                <button
                  type="button"
                  className="grid cursor-pointer gap-1 rounded-lg border px-3 py-2 text-left text-xs aria-pressed:bg-primary aria-pressed:text-primary-foreground"
                  aria-pressed={g === active}
                  key={g.id}
                  onClick={() => {
                    setCohort(g.id)
                    setRow(undefined)
                  }}
                >
                  {g.label}
                  <strong className="text-xl tabular-nums">
                    {number(g.items.length)}
                  </strong>
                </button>
              ))}
            </div>
            {n > 0 ? (
              <>
                <p className="text-sm text-muted-foreground">
                  Each bar uses the same {number(n)} operations. The first two
                  checks overlap with caller evidence. The last four divide the
                  population by observed use when both transports are measured.
                  These shares describe static evidence and cannot establish
                  completion.
                </p>
                <div className="grid gap-1">
                  {rows.map(({ label, kind, available, items }, index) =>
                    !available ? (
                      <p key={label} className="px-2 py-2 text-sm">
                        {label} · Unavailable
                      </p>
                    ) : (
                      <button
                        type="button"
                        key={label}
                        aria-pressed={row === index}
                        onClick={() =>
                          setRow(row === index ? undefined : index)
                        }
                        className={
                          'grid cursor-pointer items-center gap-x-4 gap-y-1 rounded-md border border-transparent px-2 py-2 text-left text-sm hover:bg-muted aria-pressed:border-primary aria-pressed:bg-muted sm:grid-cols-[18rem_1fr_9rem] ' +
                          (kind === 'generated' ? 'mt-3' : '')
                        }
                      >
                        <span>{label}</span>
                        <span className="h-2 overflow-hidden rounded-full bg-muted-foreground/15 max-sm:order-last max-sm:col-span-2">
                          <span
                            className={
                              'block h-full rounded-full ' + colors[kind]
                            }
                            style={{ width: (100 * items.length) / n + '%' }}
                          />
                        </span>
                        <span className="text-right tabular-nums whitespace-nowrap">
                          {number(items.length)} / {number(n)} ·{' '}
                          {((100 * items.length) / n).toFixed(1)}%
                        </span>
                      </button>
                    ),
                  )}
                </div>
                <details open={row !== undefined} key={active.id + row}>
                  <summary className="mb-3 cursor-pointer text-sm font-medium">
                    Inspect {number(items.length)} operations ·{' '}
                    {row === undefined ? active.label : rows[row].label}
                  </summary>
                  <PagedList
                    title="Population matches"
                    items={items}
                    text={(o) =>
                      o.id + ' ' + o.webRelevance.state + ' ' + o.adoption.state
                    }
                  >
                    {(o) => (
                      <>
                        <Link
                          className="font-mono text-xs underline underline-offset-4"
                          to="/openapi"
                          search={(previous) => ({
                            ...previous,
                            view: 'endpoints',
                            usage: undefined,
                            operation: o.id,
                          })}
                        >
                          {o.id}
                        </Link>
                        <span className="text-xs text-muted-foreground">
                          {o.webRelevance.state === 'relevant'
                            ? o.webRelevance.basis
                            : o.webRelevance.reason}{' '}
                          ·{' '}
                          {o.adoption.state === 'incomplete-analysis'
                            ? 'No confirmed caller'
                            : o.adoption.state}
                        </span>
                      </>
                    )}
                  </PagedList>
                </details>
              </>
            ) : (
              <p className="text-sm">
                No matching operations in the known inventory.
              </p>
            )}
          </>
        ) : (
          <p>
            Operation inventory {measurements.uniqueOperations.state}. No shares
            calculated.
          </p>
        )}
      </Section>
      {measurements.manualCallSites.state === 'measured' && (
        <ClientLines scope={scope} snapshot={snapshot} />
      )}
      {measurements.unresolvedCallSites.state === 'measured' && (
        <Section
          title="What remains unresolved?"
          description="These records flag uncertainty. An indirect trace can overlap concrete calls already counted elsewhere. Adding these records to the handwritten total would overstate the backlog."
        >
          <div className="grid gap-3 md:grid-cols-3">
            {(
              [
                [
                  'unmapped',
                  'Transport identified',
                  'The transport is known, but the traffic or operation binding remains uncertain.',
                ],
                [
                  'indirect',
                  'Indirect traces',
                  'A source chain was found without a unique transport. Inspect branching and callbacks.',
                ],
                [
                  'unknown-transport',
                  'Other unknown transport',
                  'No supported transport or source chain could be assigned.',
                ],
              ] as const
            ).map(([id, label, hint]) => (
              <Link
                className="grid content-start gap-1 rounded-lg border p-4 hover:bg-muted"
                key={id}
                to="/openapi"
                search={(previous) => ({
                  ...previous,
                  view: 'callers',
                  operation: undefined,
                  caller: id,
                })}
              >
                <strong className="text-2xl tabular-nums">
                  {number(
                    scope.callers.filter((c) => uncertainty(c) === id).length,
                  )}
                </strong>
                <span className="text-sm font-medium">{label} ↗</span>
                <span className="text-xs text-muted-foreground">{hint}</span>
              </Link>
            ))}
          </div>
          {!!scope.unscopedCallers.length && (
            <p className="text-sm">
              {number(scope.unscopedCallers.length)} additional records have no
              candidate owner and appear separately in Callers.
            </p>
          )}
        </Section>
      )}
    </div>
  )
}

function ClientLines({
  scope,
  snapshot,
}: {
  scope: ReportScope
  snapshot: Snapshot
}) {
  const [area, setArea] = useState('')
  const [filter, setFilter] = useState('all')
  const manual = scope.callers.filter((c) => callSiteBucket(c) === 'manual')
  const areas = [...new Set(manual.map((c) => c.area))].sort()
  const consumers = manual.filter((c) => !area || c.area === area)
  const lines = manualLines(consumers, scope.operations)
  const shown = lines.filter(
    (g) =>
      filter === 'all' ||
      (filter === 'shared'
        ? g.operations.size > 1
        : g.ready === g.operations.size),
  )
  const direct = consumers.filter((c) => !c.via.length).length
  return (
    <Section
      title="Where handwritten HTTP lives"
      description="Follow each production consumer to the last source line in its resolved chain. Multiple callers or operations can share a line. Review each group before estimating edits."
    >
      <div className="flex flex-wrap gap-3 text-sm">
        <label className="flex flex-wrap items-center gap-2">
          Client area{' '}
          <select
            className="h-9 rounded-md border bg-background px-2"
            value={area}
            onChange={(e) => setArea(e.target.value)}
          >
            <option value="">All client areas</option>
            {areas.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-wrap items-center gap-2">
          Show lines{' '}
          <select
            className="h-9 rounded-md border bg-background px-2"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            <option value="all">All lines</option>
            <option value="shared">Multiple operations</option>
            <option value="ready">All have generated replacements</option>
          </select>
        </label>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {(
          [
            ['Consumer sites', consumers.length],
            ['Through wrappers', consumers.length - direct],
            ['Direct', direct],
            ['Distinct source lines', lines.length],
          ] as const
        ).map(([label, count]) => (
          <div key={label} className="grid gap-1 rounded-lg bg-muted/50 p-3">
            <span className="text-xs text-muted-foreground">{label}</span>
            <strong className="text-xl tabular-nums">{number(count)}</strong>
          </div>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        Totals reflect the selected client area and server owner. Line filters
        apply to the list below. Other areas or owners may also use these lines.
      </p>
      <PagedList
        key={area + ':' + filter}
        title="Handwritten source lines"
        items={shown}
        text={(g) =>
          [
            g.id,
            ...g.operations,
            ...g.consumers.map((c) => c.symbol + ' ' + c.location.path),
          ].join(' ')
        }
      >
        {(g) => (
          <>
            <Source location={g.location} provenance={snapshot.provenance} />
            <details className="text-sm">
              <summary className="cursor-pointer">
                {number(g.consumers.length)}{' '}
                {g.consumers.length === 1 ? 'consumer site' : 'consumer sites'}{' '}
                · {g.operations.size}{' '}
                {g.operations.size === 1 ? 'operation' : 'operations'} ·{' '}
                {g.ready} with generated replacements
              </summary>
              <div className="mt-3 grid gap-2">
                {[...g.operations].map((id) => (
                  <Link
                    className="font-mono text-xs underline"
                    key={id}
                    to="/openapi"
                    search={(previous) => ({
                      ...previous,
                      view: 'endpoints',
                      usage: undefined,
                      operation: id,
                    })}
                  >
                    {id}
                  </Link>
                ))}
                <h3 className="mt-2 font-medium">Consumers</h3>
                {g.consumers.map((c) => (
                  <Source
                    key={c.id}
                    location={c.location}
                    provenance={snapshot.provenance}
                  />
                ))}
              </div>
            </details>
          </>
        )}
      </PagedList>
    </Section>
  )
}
