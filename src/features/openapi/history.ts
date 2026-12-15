import type { Manifest, Operation, Snapshot } from './model'
import { manualLocation } from './transport'
import { ownersOf } from './scope'

export const hasManualUse = (operation: Operation) =>
  operation.adoption.state === 'manual' || operation.adoption.state === 'mixed'

// Keep a small number of equally spaced integer labels, even on a flat series.
export function countAxis(min: number, max: number, zero: boolean) {
  if (!Number.isFinite(min) || !Number.isFinite(max))
    return { floor: 0, ceiling: 1, ticks: [0, 1] }
  const low = zero ? 0 : Math.max(0, min - 1)
  const high = max + 1
  const target = Math.max(1, (high - low) / 4)
  const unit = 10 ** Math.floor(Math.log10(target))
  const step = [1, 2, 2.5, 5, 10]
    .map((n) => n * unit)
    .find((n) => Number.isInteger(n) && n >= target)!
  const floor = Math.floor(low / step) * step
  const ceiling = Math.ceil(high / step) * step
  const ticks = Array.from(
    { length: 1 + (ceiling - floor) / step },
    (_, i) => floor + i * step,
  )
  return { floor, ceiling, ticks }
}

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
  | 'lines'
  | 'generated'
  | 'unresolved'
  | 'contracts'
  | 'transport'
type Counts = Record<Metric, number | null>
type Movement = { entered: number; left: number; generatedAfter: number }
type Members = { manual: number[]; generated: number[]; other: number[] }
type Observation = Counts & { movement: Movement | null; members: number }
type Entry = Manifest['snapshots'][number]
export type Archive = {
  ids: string[]
  sets: Members[]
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
  const byOperation = new Map<string, string[]>()
  for (const caller of snapshot.callers) {
    const line = manualLocation(caller)
    if (!line) continue
    const key = caller.operationIds[0]
    const lines = byOperation.get(key) ?? []
    lines.push(line.id)
    byOperation.set(key, lines)
  }
  const observations = new Map<
    string | undefined,
    {
      counts: Counts
      manual: Set<string>
      generated: Set<string>
      other: string[]
    }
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
    const lines = operations.flatMap((o) => byOperation.get(o.id) ?? [])
    const counts = {
      // Only derive a count if the trace population reconciles to the published total.
      lines:
        lines.length === count(m.manualCallSites) ? new Set(lines).size : null,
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
    const other = operations
      .map((o) => o.id)
      .filter((key) => !manual.has(key) && !generated.has(key))
    observations.set(id, { counts, manual, generated, other })
  }
  return observations
}

// Build in chronological order. Intern repeated module rows so unchanged scopes cost one index.
export function historyBuilder() {
  const archive: Archive = { ids: [], sets: [], rows: [], revisions: {} }
  // Store each distinct membership once. Reuse unchanged sets even when call counts move.
  const ids = new Map<string, number>()
  const sets = new Map<string, number>()
  function intern<T>(values: T[], indices: Map<string, number>, value: T) {
    const key = JSON.stringify(value)
    const existing = indices.get(key)
    if (existing !== undefined) return existing
    const index = values.push(value) - 1
    indices.set(key, index)
    return index
  }
  const op = (id: string) => intern(archive.ids, ids, id)
  const indices = new Map<string, number>()
  let previous: ReturnType<typeof inventory> | undefined
  let prior: Entry | undefined
  let priorScope: string | undefined
  function append(entry: Entry, snapshot: Snapshot) {
    const scope = JSON.stringify([
      snapshot.provenance.repositoryUrl,
      snapshot.provenance.moduleMapping.sha256,
      entry.analyzerVersion,
    ])
    const current = inventory(snapshot)
    const modules: Record<string, number> = Object.create(null)
    for (const [id, { counts, manual, generated, other }] of current) {
      const before = previous?.get(id)
      let movement: Movement | null = null
      if (
        before &&
        scope === priorScope &&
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
      const members = intern(archive.sets, sets, {
        manual: [...manual].map(op),
        generated: [...generated].map(op),
        other: other.map(op),
      })
      const index = intern(archive.rows, indices, {
        ...counts,
        movement,
        members,
      })
      if (id === undefined)
        archive.revisions[entry.sha256] = {
          all: index,
          modules,
          previous: scope === priorScope ? prior?.sha256 : undefined,
        }
      else modules[id] = index
    }
    previous = current
    prior = entry
    priorScope = scope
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
      members: archive.sets[row.members],
      global: archive.sets[archive.rows[revision.all].members],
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

// Compare endpoints of the window independently of gross movement between samples.
// A route that left and returned belongs to the original cohort only once.
export function compareCohort(points: Point[]) {
  if (points.length < 2 || points.some((p) => p.operations === null))
    return null
  const start = points[0].members
  const end = points.at(-1)!.members
  const original = new Set(start.manual)
  const current = new Set(end.manual)
  const known = (set: Members) =>
    new Set([...set.manual, ...set.generated, ...set.other])
  const knownEnd = known(end)
  const inventory = known(points.at(-1)!.global)
  const groups = {
    retained: start.manual.filter((id) => current.has(id)),
    generated: start.manual.filter((id) => end.generated.includes(id)),
    unconfirmed: start.manual.filter((id) => end.other.includes(id)),
    transferred: start.manual.filter(
      (id) => inventory.has(id) && !knownEnd.has(id),
    ),
    absent: start.manual.filter((id) => !inventory.has(id)),
    regressed: end.manual.filter((id) => start.generated.includes(id)),
    added: end.manual.filter(
      (id) => !original.has(id) && !start.generated.includes(id),
    ),
  }
  return {
    groups,
    samples: points.map((p) => ({
      ...p,
      original: p.members.manual.filter((id) => original.has(id)).length,
    })),
  }
}

// Group consecutive observations by the UTC week in which the change was detected.
// A skipped week contains no evidence. Never manufacture a zero for it.
export function weeklyMovement(points: Point[]) {
  const groups = new Map<
    number,
    {
      start: Point
      end: Point
      entered: number
      generated: number
      other: number
    }
  >()
  for (const [i, p] of points.entries()) {
    if (!i) continue
    if (
      !p.movement ||
      p.operations === null ||
      points[i - 1].operations === null
    )
      return []
    const day = new Date(p.time)
    const monday = Date.UTC(
      day.getUTCFullYear(),
      day.getUTCMonth(),
      day.getUTCDate() - ((day.getUTCDay() + 6) % 7),
    )
    const week = groups.get(monday) ?? {
      start: points[i - 1],
      end: p,
      entered: 0,
      generated: 0,
      other: 0,
    }
    week.end = p
    week.entered += p.movement.entered
    week.generated += p.movement.generatedAfter
    week.other += p.movement.left - p.movement.generatedAfter
    groups.set(monday, week)
  }
  return [...groups].map(([time, w]) => ({
    time,
    ...w,
    net: w.entered - w.generated - w.other,
  }))
}
