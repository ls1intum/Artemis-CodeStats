import { useState } from 'react'
import { useSearch, useNavigate, Link } from '@tanstack/react-router'
import { ArrowRight, Download, FileCode2 } from 'lucide-react'
import { actions, actionFor, type Plan } from './plan'
import { hasManualUse } from './history'
import type { Snapshot, SourceLocation, Operation } from './model'
import { Section } from './presentation'
import { sourceUrl } from './source'
import { number } from '../migrations/format'

export function ShortSource({
  snapshot,
  location,
  label,
}: {
  snapshot: Snapshot
  location: SourceLocation
  label?: string
}) {
  const url = sourceUrl(snapshot.provenance, location)
  const title = label ?? location.path.split('/').at(-1) + ':' + location.line
  if (!url) return <span>{title}</span>
  return (
    <a
      href={url}
      className="inline-flex max-w-full items-center gap-1 text-xs text-blue-800 underline-offset-2 hover:underline"
      title={location.path + ' · Line ' + location.line}
    >
      <FileCode2 className="shrink-0" size={13} aria-hidden="true" />
      <span>{title}</span>
    </a>
  )
}

function ScanLink({ snapshot }: { snapshot: Snapshot }) {
  if (!snapshot.applicationScan) return null
  return (
    <ShortSource
      snapshot={snapshot}
      location={{
        inputId: 'gradle/openapi.gradle',
        path: 'gradle/openapi.gradle',
        line: snapshot.applicationScan.line,
      }}
      label="Check Gradle scan settings"
    />
  )
}

export function Recommendation({
  snapshot,
  operation,
  plan,
}: {
  snapshot: Snapshot
  operation: Operation
  plan: Plan
}) {
  const action = actionFor(operation, snapshot.applicationScan)
  const row = plan
    .find((g) => g.id === action)
    ?.items.find((r) => r.o.id === operation.id)
  if (!hasManualUse(operation) || !row) return null
  return (
    <aside className="grid gap-2 rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm">
      <h3 className="font-semibold text-blue-950">{actions[action][0]}</h3>
      <p>{actions[action][1]}</p>
      {['inspect', 'excluded', 'expand'].includes(action) && (
        <ScanLink snapshot={snapshot} />
      )}
      {row.packages.length > 0 && (
        <p className="font-mono text-xs">{row.packages.join(', ')}</p>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid content-start gap-1">
          <strong className="text-xs">
            Handwritten HTTP · {row.callers.length}{' '}
            {row.callers.length === 1 ? 'call site' : 'call sites'}
          </strong>
          {row.files.map((l) => (
            <ShortSource
              key={l.path + l.line}
              location={l}
              snapshot={snapshot}
            />
          ))}
        </div>
        {action === 'replace' && (
          <div className="grid content-start gap-1">
            <strong className="text-xs">Generated candidates</strong>
            {row.generated.map((m) => (
              <ShortSource
                key={m.id}
                snapshot={snapshot}
                location={m.location}
                label={m.symbol}
              />
            ))}
          </div>
        )}
      </div>
      <Link
        to="/openapi"
        search={(p) => ({
          ...p,
          view: 'next',
          operation: undefined,
          action,
          batch: p.action === action ? p.batch : undefined,
          q: p.action === action ? p.q : undefined,
        })}
        className="w-fit text-xs font-medium text-blue-900 underline underline-offset-2"
      >
        View related work
      </Link>
    </aside>
  )
}

function download(snapshot: Snapshot, rows: Plan[number]['items']) {
  const data = rows.map(({ o, owner, action, files, generated, callers }) => ({
    operation: o.id,
    owner,
    action: actions[action][0],
    mixed: o.adoption.state === 'mixed',
    callers: callers.length,
    handwritten: files.map((l) => sourceUrl(snapshot.provenance, l)),
    handlers: o.variants.map((v) => sourceUrl(snapshot.provenance, v.handler)),
    candidates: generated.map((m) => ({
      method: m.symbol,
      source: sourceUrl(snapshot.provenance, m.location),
    })),
  }))
  const commit = snapshot.provenance.artemisCommit
  const url = URL.createObjectURL(
    new Blob([JSON.stringify({ commit, operations: data }, null, 2)], {
      type: 'application/json',
    }),
  )
  const a = document.createElement('a')
  a.href = url
  a.download = 'openapi-work-' + commit.slice(0, 8) + '.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function Backlog({
  plan,
  snapshot,
  onSelect,
}: {
  plan: Plan
  snapshot: Snapshot
  onSelect: (id: string) => void
}) {
  const { action, q = '', batch } = useSearch({ from: '/openapi' })
  const navigate = useNavigate({ from: '/openapi' })
  const [limit, setLimit] = useState(10)
  const active = plan.find((g) => g.id === action) ?? plan[0]
  if (!active)
    return (
      <p className="rounded-lg border bg-card p-5 text-sm">
        No endpoint has a confirmed handwritten caller here. Check unresolved
        calls before closing this module.
      </p>
    )
  const groups = new Map<string, number>()
  for (const item of active.items)
    groups.set(item.batch, (groups.get(item.batch) ?? 0) + 1)
  const batches = [...groups].sort(
    (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
  )
  const query = q.toLowerCase().trim().split(/\s+/)
  const rows = active.items.filter(
    (row) =>
      (!batch || row.batch === batch) &&
      query.every((word) => row.search.includes(word)),
  )
  const lines = new Set(
    rows.flatMap((r) => r.files.map((l) => l.path + ':' + l.line)),
  ).size
  const update = (
    patch: { action?: string; q?: string; batch?: string },
    replace = false,
  ) => {
    setLimit(10)
    void navigate({
      replace,
      resetScroll: false,
      search: (p) => ({
        ...p,
        operation: undefined,
        action: active.id,
        ...patch,
      }),
    })
  }
  return (
    <Section
      title="Where to start"
      description="One next action per endpoint with a handwritten call. Mixed use comes first, then the endpoints with the most callers."
    >
      <div
        className="flex flex-wrap gap-2"
        role="group"
        aria-label="Client work"
      >
        {plan.map((g) => (
          <button
            type="button"
            className="cursor-pointer rounded-lg border px-3 py-2 text-sm aria-pressed:border-blue-800 aria-pressed:bg-blue-800 aria-pressed:text-white"
            aria-pressed={g === active}
            key={g.id}
            onClick={() =>
              update({ action: g.id, batch: undefined, q: undefined })
            }
          >
            {actions[g.id][0]} · {number(g.items.length)}
          </button>
        ))}
      </div>
      {action && action !== active.id && (
        <p role="status" className="text-sm">
          The selected action is unavailable here. Showing{' '}
          {actions[active.id][0]}.
        </p>
      )}
      <div className="grid min-w-0 items-start gap-5 lg:grid-cols-[17rem_minmax(0,1fr)]">
        <div className="grid min-w-0 gap-3 rounded-lg bg-slate-50 p-4 text-sm">
          <h3 className="font-semibold">{actions[active.id][0]}</h3>
          <p className="leading-relaxed">{actions[active.id][1]}</p>
          {['expand', 'inspect', 'excluded'].includes(active.id) && (
            <ScanLink snapshot={snapshot} />
          )}
          <label className="grid min-w-0 gap-2 text-xs font-medium">
            Work group
            <select
              className="h-10 w-full min-w-0 rounded-md border bg-background px-2"
              value={batch ?? ''}
              onChange={(e) => update({ batch: e.target.value || undefined })}
            >
              <option value="">All groups ({batches.length})</option>
              {batch && !groups.has(batch) && (
                <option value={batch}>Unavailable group</option>
              )}
              {batches.map(([key, n]) => (
                <option key={key} value={key}>
                  {key
                    .split('/')
                    .at(-1)
                    ?.replace('de.tum.cit.aet.artemis.', '')}{' '}
                  ({n})
                </option>
              ))}
            </select>
          </label>
          {batch && (
            <p className="font-mono text-xs text-muted-foreground">{batch}</p>
          )}
          <button
            type="button"
            disabled={!rows.length}
            className="flex cursor-pointer items-center justify-center gap-2 rounded-md border bg-card px-2 py-2 text-xs font-medium hover:border-blue-400 disabled:opacity-50"
            onClick={() => download(snapshot, rows)}
          >
            <Download size={14} aria-hidden="true" />
            Download results · JSON
          </button>
        </div>
        <div className="grid min-w-0 gap-2">
          <input
            aria-label="Find client work"
            type="search"
            className="h-10 w-full min-w-0 rounded-md border bg-background px-3 text-sm"
            placeholder="Find a path, owner, file or method"
            value={q}
            onChange={(e) => update({ q: e.target.value || undefined }, true)}
          />
          <div className="flex justify-between gap-2 text-xs text-muted-foreground">
            <span aria-live="polite">
              {number(rows.length)} {rows.length === 1 ? 'match' : 'matches'} ·{' '}
              {number(lines)} handwritten source{' '}
              {lines === 1 ? 'line' : 'lines'}
            </span>
            {(batch || q) && (
              <button
                type="button"
                className="cursor-pointer underline"
                onClick={() => update({ batch: undefined, q: undefined })}
              >
                Clear filters
              </button>
            )}
          </div>
          <ul className="divide-y border-y">
            {rows
              .slice(0, limit)
              .map(({ o, owner, files, generated, callers }) => (
                <li key={o.id} className="grid gap-1.5 py-3">
                  <button
                    className="flex w-full cursor-pointer items-center justify-between gap-2 text-left text-sm hover:text-blue-800"
                    type="button"
                    onClick={() => onSelect(o.id)}
                  >
                    <span className="font-mono text-xs font-semibold">
                      {o.id}
                    </span>
                    <ArrowRight
                      aria-hidden="true"
                      size={16}
                      className="shrink-0"
                    />
                  </button>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                    <span>
                      {owner} · {callers.length}{' '}
                      {callers.length === 1 ? 'caller' : 'callers'}
                      {o.adoption.state === 'mixed' ? ' · Mixed use' : ''}
                    </span>
                    {files[0] && (
                      <ShortSource snapshot={snapshot} location={files[0]} />
                    )}
                    {files.length > 1 && <span>+{files.length - 1} lines</span>}
                    {active.id === 'replace' && generated[0] ? (
                      <ShortSource
                        snapshot={snapshot}
                        location={generated[0].location}
                        label={generated[0].symbol}
                      />
                    ) : (
                      o.variants[0] && (
                        <ShortSource
                          snapshot={snapshot}
                          location={o.variants[0].handler}
                        />
                      )
                    )}
                  </div>
                </li>
              ))}
          </ul>
          {rows.length > limit && (
            <button
              type="button"
              className="cursor-pointer py-2 text-sm underline"
              onClick={() => setLimit(limit + 20)}
            >
              Show more endpoints
            </button>
          )}
        </div>
      </div>
    </Section>
  )
}
