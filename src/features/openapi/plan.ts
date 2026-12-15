import { clientStep, hasManualUse } from './history'
import type { Caller, Operation, Snapshot, SourceLocation } from './model'
import { callSiteBucket } from './model'
import { manualLocation } from './transport'
import type { ReportScope } from './summary'

export const actions = {
  replace: [
    'Switch web calls',
    'Compare the generated method with the handwritten request. Check parameters, headers, response type and error handling before switching callers.',
  ],
  expand: [
    'Include server packages',
    'The application scan skips these Java packages. Review DTOs and profiles, then add eligible packages to the Gradle scan and regenerate the contract.',
  ],
  inspect: [
    'Investigate missing routes',
    'The package is scanned. Compare the raw and published specs, then check profiles, hidden handlers and pruning.',
  ],
  excluded: [
    'Review path exclusions',
    'The route matches a configured exclusion. Check whether it is an intentional alias or an internal endpoint before changing the scan.',
  ],
  contract: [
    'Check contract scope',
    'The route is missing from the specification. This snapshot cannot establish whether the generator scans its handlers.',
  ],
  generate: [
    'Generate client methods',
    'The route has a contract but no generated implementation. Check the generator input and regenerate the TypeScript client.',
  ],
  review: [
    'Check mapping evidence',
    'Check the handler, specification and generated method for conflicting or incomplete matches.',
  ],
} as const
export type Action = keyof typeof actions
export const actionIds = Object.keys(actions) as Action[]

export function packageName(handler: SourceLocation) {
  const file = handler.path.match(/(?:^|\/)src\/main\/java\/(.+)\/[^/]+\.java$/)
  const pkg = file?.[1].replaceAll('/', '.')
  return pkg && handler.symbol?.startsWith(pkg + '.') ? pkg : undefined
}
function excluded(path: string, pattern: string) {
  const parts = pattern.split('/'),
    segments = path.split('/')
  if (parts.at(-1) === '**')
    return (
      segments.length >= parts.length - 1 &&
      parts
        .slice(0, -1)
        .every((part, i) => part === '*' || part === segments[i])
    )
  return (
    segments.length === parts.length &&
    parts.every((part, i) => part === '*' || part === segments[i])
  )
}
export function actionFor(
  o: Operation,
  scan: Snapshot['applicationScan'],
): Action {
  const step = clientStep(o)
  if (step !== 'contract' || !scan) return step
  if (scan.exclusions.some((p) => excluded(o.path, p))) return 'excluded'
  const packages = o.variants.map((v) => packageName(v.handler))
  if (!packages.length || packages.some((p) => !p)) return 'contract'
  const included = packages.map((pkg) =>
    scan.packages.some((p) => p === pkg || pkg?.startsWith(p + '.')),
  )
  if (included.every(Boolean)) return 'inspect'
  return included.some(Boolean) ? 'contract' : 'expand'
}

export function usage(operations: Operation[]) {
  const manual = operations.filter(hasManualUse)
  const generated = operations.filter((o) =>
    ['generated-detected', 'generated-only'].includes(o.adoption.state),
  )
  const mixed = manual.filter((o) => o.adoption.state === 'mixed').length
  const observed = manual.length + generated.length
  return {
    manual,
    generated,
    mixed,
    observed,
    other: operations.length - observed,
  }
}

export function workPlan(
  scope: ReportScope,
  scan: Snapshot['applicationScan'],
) {
  const byId = new Map<string, Caller[]>()
  for (const c of scope.callers) {
    if (callSiteBucket(c) !== 'manual') continue
    const id = c.operationIds[0],
      records = byId.get(id) ?? []
    records.push(c)
    byId.set(id, records)
  }
  const methods = new Map(scope.generatedMethods.map((m) => [m.id, m]))
  const rows = scope.operations
    .filter(hasManualUse)
    .map((o) => {
      const action = actionFor(o, scan)
      const callers = byId.get(o.id) ?? []
      const locations = new Map<string, SourceLocation>()
      for (const c of callers) {
        const line = manualLocation(c)
        if (line) locations.set(line.id, line.location)
      }
      const generated = (
        'methodIds' in o.generatedTransport
          ? o.generatedTransport.methodIds
          : []
      ).flatMap((id) => (methods.has(id) ? [methods.get(id)!] : []))
      const owner =
        o.ownership.state === 'resolved'
          ? o.ownership.moduleId
          : o.ownership.state
      const files = [...locations.values()]
      const packages = [
        ...new Set(
          o.variants
            .map((v) => packageName(v.handler))
            .filter((p): p is string => !!p),
        ),
      ]
      const search = [
        owner,
        o.id,
        ...packages,
        ...files.map((l) => l.path),
        ...generated.map((m) => m.symbol),
        ...callers.map((c) => c.symbol),
        ...o.variants.map((v) => v.handler.symbol),
      ]
        .join(' ')
        .toLowerCase()
      const batch =
        action === 'replace' && files.length === 1
          ? files[0].path
          : action === 'expand' && packages.length === 1
            ? packages[0]
            : owner
      return {
        o,
        action,
        owner,
        callers,
        files,
        generated,
        packages,
        search,
        batch,
      }
    })
    .sort(
      (a, b) =>
        Number(b.o.adoption.state === 'mixed') -
          Number(a.o.adoption.state === 'mixed') ||
        b.callers.length - a.callers.length ||
        a.o.id.localeCompare(b.o.id),
    )
  return actionIds
    .map((id) => ({ id, items: rows.filter((r) => r.action === id) }))
    .filter((g) => g.items.length)
}
export type Plan = ReturnType<typeof workPlan>

export function issueType(c: Caller) {
  if (callSiteBucket(c) !== 'unresolved') return
  if (c.review) return c.review.kind
  if (c.transport !== 'unresolved')
    return c.operationIds.length ? 'ambiguous-route' : 'unmatched'
  if (/Transport chain reaches 0 terminal calls\b/.test(c.reason))
    return 'callback'
  return 'dispatch'
}
export const issues = {
  branches: [
    'Multiple mapped requests',
    'Each request has a match. The outer function may choose among them or call several, so we count it once as unresolved.',
  ],
  helper: [
    'URL builder matches',
    'The private helper returns a URL that fits one server route. Confirm the runtime arguments before counting it.',
  ],
  unmatched: [
    'No matching route',
    'Check dynamic URLs and HTTP methods. Some requests may target assets or a different API.',
  ],
  'ambiguous-route': [
    'Competing routes',
    'Several server routes fit the same request. Check path parameters against the handler conditions.',
  ],
  callback: [
    'No request reached',
    'The trace stops before a request, often at a callback. Check the nested function before treating this as additional work.',
  ],
  dispatch: [
    'Other indirect calls',
    'Check branches, callbacks and dispatch where the analyzer could not map every request.',
  ],
} as const
export const issueIds = Object.keys(issues) as (keyof typeof issues)[]

// These can point into an owner even when the original caller is global.
// Keep them out of scopeReport, primary counts, and the historical series.
export function reviewTargets(snapshot: Snapshot, scope: ReportScope) {
  const ids = new Set(scope.operations.map((o) => o.id))
  const result = new Map<string, Caller[]>()
  for (const c of snapshot.callers) {
    if (!c.review || callSiteBucket(c) !== 'unresolved') continue
    const targets =
      c.review.kind === 'helper'
        ? [c.review.operationId]
        : c.review.requests.map((r) => r.operationId)
    for (const id of new Set(targets)) {
      if (!ids.has(id)) continue
      const rows = result.get(id) ?? []
      rows.push(c)
      result.set(id, rows)
    }
  }
  return result
}
