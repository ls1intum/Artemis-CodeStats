import { useState } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { Link } from '@tanstack/react-router'
import { clientStep, hasManualUse } from './history'
import { callSiteBucket, type Operation } from './model'
import { Section } from './presentation'
import type { ReportScope } from './summary'
import { number } from '../migrations/format'

const stages = [
  [
    'replace',
    'Use generated client',
    'Check the generated signature, request options and response headers before replacing each handwritten caller.',
  ],
  [
    'contract',
    'Review missing contracts',
    'Check DTO eligibility, profile selection and pruning before adding a contract. Some exclusions are intentional.',
  ],
  [
    'generate',
    'Generate transport',
    'A contract exists. Check generator inputs and output for this operation.',
  ],
  [
    'review',
    'Resolve mappings',
    'Reconcile ownership, contracts and generated method identities before changing callers.',
  ],
] as const

export function Backlog({
  scope,
  onSelect,
}: {
  scope: ReportScope
  onSelect: (id: string) => void
}) {
  const [selected, setSelected] =
    useState<ReturnType<typeof clientStep>>('replace')
  const [query, setQuery] = useState('')
  const [limit, setLimit] = useState(6)
  const manual = scope.operations.filter(hasManualUse)
  const groups = stages
    .map(([id, label, hint]) => ({
      id,
      label,
      hint,
      items: manual.filter((o) => clientStep(o) === id),
    }))
    .filter((group) => group.items.length)
  const active = groups.find((group) => group.id === selected) ?? groups[0]
  if (!active)
    return (
      <p className="rounded-lg border p-4 text-sm">
        No operations with confirmed handwritten use in this scope. Check
        unresolved calls and coverage before claiming completion.
      </p>
    )
  const sites = new Map<string, number>()
  for (const caller of scope.callers)
    if (callSiteBucket(caller) === 'manual') {
      const id = caller.operationIds[0]
      sites.set(id, (sites.get(id) ?? 0) + 1)
    }
  const owner = (o: Operation) =>
    o.ownership.state === 'resolved' ? o.ownership.moduleId : o.ownership.state
  const rows = active.items
    .filter((o) =>
      `${owner(o)} ${o.id}`.toLowerCase().includes(query.trim().toLowerCase()),
    )
    .sort(
      (a, b) =>
        (sites.get(b.id) ?? 0) - (sites.get(a.id) ?? 0) ||
        a.id.localeCompare(b.id),
    )
  const owners = new Map<string, number>()
  for (const op of active.items)
    if (op.ownership.state === 'resolved')
      owners.set(
        op.ownership.moduleId,
        (owners.get(op.ownership.moduleId) ?? 0) + 1,
      )
  return (
    <Section
      title="Where to start"
      description={`${number(manual.length)} operations with handwritten calls, grouped by the first step to investigate. Mixed use counts once.`}
    >
      <div
        role="group"
        aria-label="Client work"
        className="flex flex-wrap gap-2"
      >
        {groups.map((g) => (
          <button
            key={g.id}
            type="button"
            aria-pressed={g === active}
            className="flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 text-sm aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground"
            onClick={() => {
              setSelected(g.id)
              setQuery('')
              setLimit(6)
            }}
          >
            {g.label}{' '}
            <strong className="tabular-nums">{number(g.items.length)}</strong>
          </button>
        ))}
      </div>
      <div className="grid min-w-0 items-start gap-5 lg:grid-cols-[17rem_minmax(0,1fr)]">
        <div className="grid gap-3 text-sm">
          <p>{active.hint}</p>
          {scope.modules.length > 1 && owners.size > 0 && (
            <div className="grid gap-2 rounded-lg bg-muted/50 p-4">
              <h3 className="text-xs font-medium text-muted-foreground">
                Top server owners · operations
              </h3>
              {[...owners]
                .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
                .slice(0, 5)
                .map(([id, count]) => (
                  <Link
                    key={id}
                    to="/openapi"
                    search={(previous) => ({
                      ...previous,
                      module: id,
                      operation: undefined,
                      view: 'overview',
                    })}
                    className="grid gap-1 hover:underline"
                  >
                    <span className="flex justify-between gap-2">
                      <span>{id}</span>
                      <strong>{count}</strong>
                    </span>
                    <span className="h-1 overflow-hidden rounded-full bg-border">
                      <span
                        className="block h-full bg-chart-2"
                        style={{
                          width: (100 * count) / active.items.length + '%',
                        }}
                      />
                    </span>
                  </Link>
                ))}
            </div>
          )}
        </div>
        <div className="min-w-0">
          <input
            aria-label="Find client work"
            type="search"
            className="mb-2 h-9 w-full rounded-md border bg-background px-3 text-sm"
            placeholder="Find a server owner, method or path"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setLimit(6)
            }}
          />
          <p className="text-xs text-muted-foreground" aria-live="polite">
            {number(rows.length)} matches · Most handwritten sites first
          </p>
          <ul className="mt-2 divide-y border-y">
            {rows.slice(0, limit).map((o) => (
              <li key={o.id}>
                <button
                  type="button"
                  className="flex w-full cursor-pointer items-center gap-3 py-2 text-left text-sm hover:bg-muted"
                  onClick={() => onSelect(o.id)}
                >
                  <span className="grid min-w-0 flex-1 gap-1">
                    <span className="font-mono text-xs font-medium">
                      {o.id}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {owner(o)}
                      {o.adoption.state === 'mixed' ? ' · Mixed use' : ''}
                    </span>
                  </span>
                  <span className="text-xs tabular-nums">
                    {sites.get(o.id) ?? '—'}{' '}
                    {sites.get(o.id) === 1 ? 'site' : 'sites'}
                  </span>
                  <ArrowUpRight aria-hidden="true" size={16} />
                </button>
              </li>
            ))}
          </ul>
          {rows.length > limit && (
            <button
              className="mt-3 cursor-pointer text-sm underline"
              onClick={() => setLimit(limit + 20)}
            >
              Show more operations
            </button>
          )}
        </div>
      </div>
    </Section>
  )
}
