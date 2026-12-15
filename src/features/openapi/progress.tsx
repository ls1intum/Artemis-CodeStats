import { Link } from '@tanstack/react-router'
import { ArrowRight, ChevronRight, SearchCheck } from 'lucide-react'
import { number, percent } from '../migrations/format'
import { actions, usage, reviewTargets, type Plan } from './plan'
import type { ReportScope } from './summary'
import type { Snapshot } from './model'

export function Progress({
  scope,
  snapshot,
  plan,
}: {
  scope: ReportScope
  snapshot: Snapshot
  plan: Plan
}) {
  const { generated, manual, observed, mixed, other } = usage(scope.operations)
  const leads = reviewTargets(snapshot, scope)
  const matched = new Set([...manual, ...generated])
  const additional = scope.operations.filter(
    (o) => !matched.has(o) && leads.has(o.id),
  ).length
  const counts = (scope.modules.length === 1 ? scope.modules[0] : snapshot)
    .measurements
  if (
    !observed ||
    counts.manualCallSites.state !== 'measured' ||
    counts.generatedCallSites.state !== 'measured' ||
    counts.uniqueOperations.state !== 'measured'
  )
    return (
      <div className="rounded-xl border bg-card p-5 text-sm">
        There is no comparable web usage breakdown for this selection. Check the
        module inventory and caller evidence before drawing conclusions.
      </div>
    )
  return (
    <section
      aria-label="Web migration progress"
      className="grid min-w-0 overflow-hidden rounded-xl border bg-card shadow-xs lg:grid-cols-[1.25fr_1fr]"
    >
      <div className="min-w-0 p-5 sm:p-6">
        <h2 className="text-sm font-semibold">Web client progress</h2>
        <div className="mt-2 flex flex-wrap items-baseline gap-x-3">
          <strong className="text-[2.4rem] leading-tight font-semibold tracking-tight text-teal-800">
            {percent(generated.length, observed)}
          </strong>
          <span className="text-sm font-medium">
            {number(generated.length)} of {number(observed)} matched endpoints
            show only generated calls
          </span>
        </div>
        <div
          aria-hidden="true"
          className="mt-4 flex h-3 overflow-hidden rounded-sm bg-blue-600"
        >
          <div
            className="bg-teal-700"
            style={{ width: (100 * generated.length) / observed + '%' }}
          />
        </div>
        <div className="mt-2 flex flex-wrap justify-between gap-2 text-sm font-medium">
          <Link
            to="/openapi"
            search={(p) => ({
              ...p,
              view: 'endpoints',
              operation: undefined,
              usage: 'generated',
            })}
            className="text-teal-800 hover:underline"
          >
            {number(generated.length)} generated only ↗
          </Link>
          <Link
            to="/openapi"
            search={(p) => ({
              ...p,
              view: 'endpoints',
              operation: undefined,
              usage: 'manual',
            })}
            className="text-blue-800 hover:underline"
          >
            {number(manual.length)} still handwritten
            {mixed > 0 && ' (including ' + number(mixed) + ' mixed)'} ↗
          </Link>
        </div>
        <div className="mt-4 text-xs leading-relaxed text-muted-foreground">
          Each method and path counts once. This share covers matched web calls
          only.{' '}
          <Link
            className="underline underline-offset-2"
            to="/openapi"
            search={(p) => ({
              ...p,
              view: 'endpoints',
              operation: undefined,
              usage: 'other',
            })}
          >
            {number(other)} {other === 1 ? 'endpoint' : 'endpoints'} without a
            confirmed caller
          </Link>{' '}
          {other === 1 ? 'is' : 'are'} outside the calculation.{' '}
          {additional > 0 && (
            <Link
              className="font-medium text-blue-800 underline"
              to="/openapi"
              search={(p) => ({
                ...p,
                view: 'endpoints',
                operation: undefined,
                usage: 'leads',
              })}
            >
              Review {number(additional)} possible{' '}
              {additional === 1 ? 'match' : 'matches'}.
            </Link>
          )}{' '}
          Runtime use is unverified.
        </div>
      </div>
      <div className="flex min-w-0 flex-col justify-center border-t bg-slate-50/80 p-5 lg:border-t-0 lg:border-l sm:px-6">
        <h2 className="flex items-center justify-between gap-2 text-sm font-semibold">
          Remaining work{' '}
          <span className="text-xs font-normal text-muted-foreground">
            Endpoints
          </span>
        </h2>
        {plan.length ? (
          <div className="mt-1 divide-y">
            {plan.map(({ id, items }) => (
              <Link
                key={id}
                className="group flex items-center gap-2 py-2 text-sm hover:text-blue-800"
                to="/openapi"
                search={(p) => ({
                  ...p,
                  view: 'next',
                  action: id,
                  q: undefined,
                  batch: undefined,
                  operation: undefined,
                })}
              >
                <span className="grow group-hover:underline">
                  {actions[id][0]}
                </span>
                <b className="font-semibold tabular-nums">
                  {number(items.length)}
                </b>
                <ChevronRight
                  aria-hidden="true"
                  className="text-muted-foreground"
                  size={15}
                />
              </Link>
            ))}
          </div>
        ) : (
          <p className="py-3 text-sm">
            No handwritten matches. Verify the remaining evidence.
          </p>
        )}
        {counts.unresolvedCallSites.state === 'measured' &&
          counts.unresolvedCallSites.value > 0 && (
            <Link
              className="mt-2 flex items-center gap-2 border-t pt-3 text-xs font-medium text-amber-900 hover:underline"
              to="/openapi"
              search={(p) => ({
                ...p,
                view: 'callers',
                operation: undefined,
                caller: 'unresolved',
              })}
            >
              <SearchCheck size={16} aria-hidden="true" /> Review{' '}
              {number(counts.unresolvedCallSites.value)} unresolved call sites
              separately <ArrowRight size={14} aria-hidden="true" />
            </Link>
          )}
      </div>
    </section>
  )
}

export function Priorities({ plan }: { plan: Plan }) {
  const batches = plan.flatMap(({ id, items }) => {
    const grouped = new Map<string, typeof items>()
    for (const item of items) {
      const key = item.batch
      const group = grouped.get(key) ?? []
      group.push(item)
      grouped.set(key, group)
    }
    return [...grouped]
      .map(([key, rows]) => ({ key, rows, id }))
      .sort(
        (a, b) => b.rows.length - a.rows.length || a.key.localeCompare(b.key),
      )
      .slice(0, 3)
  })
  if (!batches.length) return null
  return (
    <section className="rounded-xl border bg-card p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Pick up a group of endpoints</h2>
        <Link
          to="/openapi"
          search={(p) => ({
            ...p,
            view: 'next',
            operation: undefined,
            action: undefined,
            q: undefined,
            batch: undefined,
          })}
          className="text-sm font-medium text-blue-800 hover:underline"
        >
          All next steps →
        </Link>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        Largest groups for each action. Start with a shared client file or a
        server package.
      </p>
      <div className="mt-4 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {plan.map(({ id }) => (
          <div key={id} className="min-w-0">
            <h3 className="text-sm font-medium">{actions[id][0]}</h3>
            {batches
              .filter((b) => b.id === id)
              .map(({ key, rows }) => (
                <Link
                  key={key}
                  className="mt-2 flex items-center justify-between gap-2 rounded-md border bg-slate-50 px-3 py-2 text-xs hover:border-blue-400 hover:bg-blue-50"
                  to="/openapi"
                  search={(p) => ({
                    ...p,
                    view: 'next',
                    operation: undefined,
                    action: id,
                    batch: key,
                    q: undefined,
                  })}
                >
                  <span className="font-mono">
                    {key
                      .split('/')
                      .at(-1)
                      ?.replace('de.tum.cit.aet.artemis.', '')}
                  </span>
                  <strong>{rows.length}</strong>
                </Link>
              ))}
          </div>
        ))}
      </div>
    </section>
  )
}
