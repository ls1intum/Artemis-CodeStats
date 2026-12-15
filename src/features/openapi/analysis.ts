import {
  callSiteBucket,
  type Caller,
  type Operation,
  type SourceLocation,
  type Snapshot,
} from './model'
import { manualLocation } from './transport'
import { clientStep, hasManualUse } from './history'

export function webScope(o: Operation) {
  switch (o.webRelevance.state) {
    case 'relevant':
      return o.webRelevance.basis === 'production-caller'
        ? 'observed'
        : 'declared'
    case 'server-only':
      return 'server'
    default:
      return 'unknown'
  }
}

export function evidenceRows(
  operations: Operation[],
  measurements: Snapshot['measurements'],
) {
  const callsMeasured =
    measurements.generatedCallSites.state === 'measured' &&
    measurements.manualCallSites.state === 'measured'
  return (
    [
      {
        label: 'Contract present',
        kind: 'coverage',
        available: operations.some((o) =>
          ['present', 'missing', 'ambiguous'].includes(o.specification.state),
        ),
        matches: (o: Operation) => o.specification.state === 'present',
      },
      {
        label: 'Generated transport available',
        kind: 'coverage',
        available: operations.some((o) =>
          ['available', 'missing', 'ambiguous'].includes(
            o.generatedTransport.state,
          ),
        ),
        matches: (o: Operation) => o.generatedTransport.state === 'available',
      },
      {
        label: 'Generated calls, no handwritten match',
        kind: 'generated',
        available: callsMeasured,
        matches: (o: Operation) =>
          ['generated-only', 'generated-detected'].includes(o.adoption.state),
      },
      {
        label: 'Mixed calls',
        kind: 'mixed',
        available: callsMeasured,
        matches: (o: Operation) => o.adoption.state === 'mixed',
      },
      {
        label: 'Handwritten calls, no generated match',
        kind: 'manual',
        available: callsMeasured,
        matches: (o: Operation) => o.adoption.state === 'manual',
      },
      {
        label: 'No confirmed caller',
        kind: 'unknown',
        available: callsMeasured,
        matches: (o: Operation) =>
          !hasManualUse(o) &&
          !['generated-only', 'generated-detected'].includes(o.adoption.state),
      },
    ] as const
  ).map(({ matches, ...row }) => ({
    ...row,
    items: operations.filter(matches),
  }))
}

export function uncertainty(c: Caller) {
  if (callSiteBucket(c) !== 'unresolved') return
  if (c.transport !== 'unresolved') return 'unmapped'
  return c.via.length ? 'indirect' : 'unknown-transport'
}

export function manualLines(callers: Caller[], operations: Operation[]) {
  const ready = new Set(
    operations.filter((o) => clientStep(o) === 'replace').map((o) => o.id),
  )
  const groups = new Map<
    string,
    {
      id: string
      location: SourceLocation
      consumers: Caller[]
      operations: Set<string>
    }
  >()
  for (const c of callers) {
    const line = manualLocation(c)
    if (!line) continue
    const { id, location } = line
    const group = groups.get(id) ?? {
      id,
      location,
      consumers: [] as Caller[],
      operations: new Set<string>(),
    }
    group.consumers.push(c)
    group.operations.add(c.operationIds[0])
    groups.set(id, group)
  }
  return [...groups.values()]
    .map((g) => ({
      ...g,
      ready: [...g.operations].filter((op) => ready.has(op)).length,
    }))
    .sort(
      (a, b) =>
        b.consumers.length - a.consumers.length || a.id.localeCompare(b.id),
    )
}
