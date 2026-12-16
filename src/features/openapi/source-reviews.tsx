import { Link } from '@tanstack/react-router'
import { ShortSource } from './backlog'
import { reviewedCases, traceGroups } from './reviews'
import type { Caller, Snapshot } from './model'
import { number } from '../migrations/format'

export function SourceReviews({
  snapshot,
  moduleId,
}: {
  snapshot: Snapshot
  moduleId?: string
}) {
  const reviews = reviewedCases(snapshot, moduleId)
  if (!reviews.length) return null
  return (
    <section
      aria-label="Source review"
      className="rounded-xl border bg-card p-5"
    >
      <h2 className="font-semibold">Source review</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        These notes explain gaps in the scan. They apply only while the
        supporting evidence matches and never change measured totals.
      </p>
      <div className="mt-4 grid items-start gap-2 lg:grid-cols-2">
        {reviews.map((r) => (
          <details
            key={r.title}
            className="min-w-0 rounded-lg border p-3 text-sm"
          >
            <summary className="cursor-pointer font-medium">
              {r.title}
              {r.ids.length > 0 && (
                <span className="ml-1 text-xs text-muted-foreground">
                  {' '}
                  · {r.ids.length}{' '}
                  {r.ids.length === 1 ? 'endpoint' : 'endpoints'}
                </span>
              )}
            </summary>
            <p className="mt-2 leading-relaxed text-muted-foreground">
              {r.description}
            </p>
            <div className="mt-2 grid gap-2">
              {r.locations.map((l) => (
                <ShortSource
                  key={l.path + l.line}
                  snapshot={snapshot}
                  location={l}
                />
              ))}
              {r.ids.map((id) => (
                <Link
                  className="font-mono text-xs text-blue-800 hover:underline"
                  key={id}
                  to="/openapi"
                  search={(p) => ({
                    ...p,
                    view: 'endpoints',
                    module: r.modules.length === 1 ? moduleId : undefined,
                    operation: id,
                    usage: undefined,
                  })}
                >
                  {id}
                </Link>
              ))}
            </div>
          </details>
        ))}
      </div>
    </section>
  )
}
export function TraceSummary({
  callers,
  snapshot,
}: {
  callers: Caller[]
  snapshot: Snapshot
}) {
  const groups = traceGroups(callers)
  if (!groups.length) return null
  return (
    <section
      aria-label="Shared source lines"
      className="rounded-xl border bg-card p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">
          {number(callers.length)} traces reach {number(groups.length)} distinct
          source lines
        </h2>
        <Link
          to="/openapi"
          search={(p) => ({ ...p, view: 'analysis', operation: undefined })}
          className="text-sm text-blue-800 hover:underline"
        >
          Review source notes →
        </Link>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        Several callers can end at the same helper. Start with the most common
        lines. Each can lead to more than one request.
      </p>
      <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {groups.slice(0, 6).map((g) => (
          <div
            key={g.location.path + g.location.line}
            className="flex min-w-0 items-center justify-between gap-3 rounded-md bg-muted px-3 py-2 text-sm"
          >
            <ShortSource location={g.location} snapshot={snapshot} />
            <strong>{g.count}</strong>
          </div>
        ))}
      </div>
    </section>
  )
}
