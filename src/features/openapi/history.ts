import type { Manifest, Operation, Snapshot } from './model'
import { ownersOf } from './scope'

export const hasManualUse = (operation: Operation) =>
  operation.adoption.state === 'manual' || operation.adoption.state === 'mixed'

export function clientStep(operation: Operation) {
  if (operation.specification.state === 'missing') return 'contract'
  if (operation.specification.state !== 'present') return 'review'
  if (operation.generatedTransport.state === 'missing') return 'generate'
  if (
    operation.generatedTransport.state !== 'available' ||
    operation.ownership.state !== 'resolved'
  )
    return 'review'
  return 'replace'
}

export type Metric =
  | 'operations'
  | 'manual'
  | 'generated'
  | 'unresolved'
  | 'contracts'
  | 'transport'
type Counts = Record<Metric, number | null>
type Movement = { entered: number; left: number; generatedAfter: number }
type Observation = Counts & { movement: Movement | null }
type Entry = Manifest['snapshots'][number]
export type Archive = {
  rows: Observation[]
  revisions: Record<
    string,
    { all: number; modules: Record<string, number>; previous?: string }
  >
}

// Compare identities, never lines or counts. Renames and lost bindings can also remove an identity.
function inventory(snapshot: Snapshot) {
  const scopes = new Map<string | undefined, Operation[]>([
    [undefined, snapshot.operations],
  ])
  for (const module of snapshot.modules) scopes.set(module.id, [])
  for (const operation of snapshot.operations)
    for (const id of ownersOf(operation)) scopes.get(id)?.push(operation)
  const observations = new Map<
    string | undefined,
    { counts: Counts; manual: Set<string>; generated: Set<string> }
  >()
  const count = (m: Snapshot['measurements']['uniqueOperations']) =>
    m.state === 'measured' ? m.value : null
  for (const [id, operations] of scopes) {
    const module = snapshot.modules.find((m) => m.id === id)
    if (module?.inventory.state === 'no-rest') continue
    const m = module?.measurements ?? snapshot.measurements
    const manual = new Set(operations.filter(hasManualUse).map((o) => o.id))
    const generated = new Set(
      operations
        .filter(
          (o) =>
            o.adoption.state === 'generated-detected' ||
            o.adoption.state === 'generated-only',
        )
        .map((o) => o.id),
    )
    const counts = {
      operations:
        count(m.uniqueOperations) === null || count(m.manualCallSites) === null
          ? null
          : manual.size,
      manual: count(m.manualCallSites),
      generated: count(m.generatedCallSites),
      unresolved: count(m.unresolvedCallSites),
      contracts: m.specificationCounts
        ? count(m.specificationCounts.missing)
        : null,
      transport: m.generatedTransportCounts
        ? count(m.generatedTransportCounts.missing)
        : null,
    }
    observations.set(id, { counts, manual, generated })
  }
  return observations
}

// Build in chronological order. Intern repeated module rows so unchanged scopes cost one index.
export function historyBuilder() {
  const archive: Archive = { rows: [], revisions: {} }
  const indices = new Map<string, number>()
  let previous: ReturnType<typeof inventory> | undefined
  let prior: Entry | undefined
  function append(entry: Entry, snapshot: Snapshot) {
    const current = inventory(snapshot)
    const modules: Record<string, number> = Object.create(null)
    for (const [id, { counts, manual, generated }] of current) {
      const before = previous?.get(id)
      let movement: Movement | null = null
      if (
        before &&
        prior?.analyzerVersion === entry.analyzerVersion &&
        before.counts.operations !== null &&
        counts.operations !== null
      ) {
        const exits = [...before.manual].filter((key) => !manual.has(key))
        movement = {
          entered: [...manual].filter((key) => !before.manual.has(key)).length,
          left: exits.length,
          generatedAfter: exits.filter((key) => generated.has(key)).length,
        }
      }
      const row = { ...counts, movement }
      const key = JSON.stringify(row)
      let index = indices.get(key)
      if (index === undefined) {
        index = archive.rows.push(row) - 1
        indices.set(key, index)
      }
      if (id === undefined)
        archive.revisions[entry.sha256] = {
          all: index,
          modules,
          previous: prior?.sha256,
        }
      else modules[id] = index
    }
    previous = current
    prior = entry
  }
  return { archive, append }
}

export const chronological = (manifest: Manifest) =>
  [...manifest.snapshots].sort(
    (a, b) => Date.parse(a.analyzedAt) - Date.parse(b.analyzedAt),
  )

export function seriesFor(
  archive: Archive,
  manifest: Manifest,
  commit: string,
  moduleId?: string,
) {
  const entries = chronological(manifest)
  const end = entries.findIndex((e) => e.artemisCommit === commit)
  if (end < 0) return []
  // Restrict deltas to an uninterrupted run of the same analyzer and server scope.
  const series = []
  for (let i = end; i >= 0; i--) {
    const entry = entries[i]
    const revision = archive.revisions[entry.sha256]
    if (!revision || entry.analyzerVersion !== entries[end].analyzerVersion)
      break
    const index =
      moduleId === undefined ? revision.all : revision.modules[moduleId]
    const row = archive.rows[index]
    if (!row) break
    series.push({
      ...row,
      time: Date.parse(entry.analyzedAt),
      commit: entry.artemisCommit,
    })
    if (revision.previous !== entries[i - 1]?.sha256) break
  }
  return series.reverse()
}

export type Point = ReturnType<typeof seriesFor>[number]

export function windowStats(series: Point[], metric: Metric, days: number) {
  const cutoff = series.at(-1)!.time - days * 86_400_000
  const points = series.filter((point) => point.time >= cutoff)
  const first = points[0][metric]
  const last = points.at(-1)![metric]
  const steps = points.slice(1)
  const delta =
    steps.length && first !== null && last !== null ? last - first : null
  const movement =
    steps.length && steps.every((p) => p.movement)
      ? steps.reduce(
          (sum, p) => ({
            entered: sum.entered + p.movement!.entered,
            left: sum.left + p.movement!.left,
            generatedAfter: sum.generatedAfter + p.movement!.generatedAfter,
          }),
          { entered: 0, left: 0, generatedAfter: 0 },
        )
      : null
  return { points, first, last, delta, movement }
}
