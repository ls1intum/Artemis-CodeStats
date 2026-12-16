import { seriesFor, windowStats, type Archive, type Point } from './history'
import { usage } from './plan'
import { ownersOf } from './scope'
import type { Manifest, Snapshot } from './model'

export function selectedPeriod(
  series: Point[],
  baseline?: string,
  days = Infinity,
) {
  const from = baseline
    ? series.slice(0, -1).findIndex((p) => p.commit === baseline)
    : -1
  const custom = from >= 0
  const points = custom
    ? series.slice(from)
    : series.length
      ? windowStats(series, 'operations', days).points
      : []
  return { custom, points }
}
export function activity(
  manifest: Manifest,
  points: Pick<Point, 'commit'>[],
  moduleId?: string,
) {
  const entries = new Map(manifest.snapshots.map((e) => [e.artemisCommit, e]))
  const pairs = new Map(
    points
      .slice(1)
      .map((p, i) => [
        entries.get(p.commit)?.sha256,
        { start: entries.get(points[i].commit), end: entries.get(p.commit) },
      ]),
  )
  const groups = (manifest.recognition ?? []).flatMap((r) => {
    const pair = pairs.get(r.to)
    if (
      !pair?.end ||
      pair.start?.sha256 !== r.from ||
      (moduleId && r.moduleId !== moduleId)
    )
      return []
    return [
      {
        ...r,
        start: pair.start.artemisCommit,
        end: pair.end.artemisCommit,
        date: pair.end.analyzedAt,
      },
    ]
  })
  const people = new Map<
    string,
    {
      name: string
      modules: Set<string>
      commits: Set<string>
      switched: number
      enabled: number
    }
  >()
  let switched = 0,
    enabled = 0,
    unassigned = 0
  for (const g of groups) {
    const count = g.operationIds.length
    if (g.kind === 'switch') switched += count
    else enabled += count
    if (!g.source) {
      unassigned += count
      continue
    }
    for (const name of g.source.people) {
      const person = people.get(name) ?? {
        name,
        modules: new Set<string>(),
        commits: new Set<string>(),
        switched: 0,
        enabled: 0,
      }
      person.modules.add(g.moduleId)
      person.commits.add(g.source.commit)
      if (g.kind === 'switch') person.switched += count
      else person.enabled += count
      people.set(name, person)
    }
  }
  return {
    groups,
    people: [...people.values()].sort((a, b) => a.name.localeCompare(b.name)),
    switched,
    enabled,
    unassigned,
  }
}
export type Activity = ReturnType<typeof activity>
export function moduleComparison(
  snapshot: Snapshot,
  manifest: Manifest,
  archive: Archive,
  points: Point[],
) {
  const start = points[0]?.commit
  const end = snapshot.provenance.artemisCommit
  return snapshot.modules.map((module) => {
    const ops = snapshot.operations.filter((o) =>
      ownersOf(o).includes(module.id),
    )
    const matches = usage(ops)
    const { uniqueOperations, manualCallSites, generatedCallSites } =
      module.measurements
    const measured =
      module.inventory.state !== 'no-rest' &&
      uniqueOperations.state === 'measured' &&
      manualCallSites.state === 'measured' &&
      generatedCallSites.state === 'measured'
    const series =
      measured && points.length >= 2
        ? seriesFor(archive, manifest, end, module.id)
        : []
    const first = series.find((p) => p.commit === start)
    const delta =
      first?.operations != null &&
      series.at(-1)?.operations === matches.manual.length
        ? matches.manual.length - first.operations
        : undefined
    const ready = matches.manual.filter(
      (o) =>
        o.ownership.state === 'resolved' &&
        o.specification.state === 'present' &&
        o.generatedTransport.state === 'available',
    ).length
    const state =
      !measured || !matches.observed
        ? 'outside'
        : !matches.manual.length
          ? 'generated'
          : matches.generated.length || matches.mixed
            ? 'mixed'
            : 'manual'
    return {
      id: module.id,
      state,
      measured,
      ready,
      delta,
      matched: matches.observed,
      generated: matches.generated.length,
      manual: matches.manual.length,
      other: matches.other,
      share:
        measured && matches.observed
          ? matches.generated.length / matches.observed
          : undefined,
    }
  })
}
export type Comparison = ReturnType<typeof moduleComparison>
