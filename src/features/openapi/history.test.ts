import { test } from 'node:test'
import assert from 'node:assert/strict'
import { openApiFixture } from '../../../tests/fixtures/openapi'
import {
  compareCohort,
  countAxis,
  clientStep,
  historyBuilder,
  seriesFor,
  windowStats,
  weeklyMovement,
} from './history'
import type { Manifest } from './model'

test('count axis uses whole, evenly spaced labels for the backlog, flat and zero-based views', () => {
  assert.deepEqual(countAxis(624, 785, false).ticks, [600, 650, 700, 750, 800])
  assert.deepEqual(countAxis(705, 705, false).ticks, [704, 705, 706])
  assert.deepEqual(countAxis(0, 0, false).ticks, [0, 1])
  assert.deepEqual(countAxis(624, 785, true).ticks, [0, 200, 400, 600, 800])
})

function entry(day: number, analyzerVersion = 'v1') {
  return {
    analyzedAt: new Date(Date.UTC(2026, 10, day)).toISOString(),
    analyzerVersion,
    sha256: String(day),
    artemisCommit: 'commit' + day,
    file: day + '.json',
  }
}
function history() {
  const { append, archive } = historyBuilder()
  const manifest: Manifest = {
    schemaVersion: 1,
    generatedAt: entry(30).analyzedAt,
    snapshots: [],
  }
  const add = (
    day: number,
    snapshot: ReturnType<typeof openApiFixture>,
    version?: string,
  ) => {
    const revision = entry(day, version)
    append(revision, snapshot)
    manifest.snapshots.unshift(revision)
  }
  return {
    add,
    manifest,
    series: (day: number, id?: string) =>
      seriesFor(archive, manifest, entry(day).artemisCommit, id),
  }
}

test('backlog tracks mixed use once and distinguishes generated transitions, churn and lost identities', () => {
  const { add, series } = history()
  const snapshot = openApiFixture(true)
  add(1, snapshot)
  const [alpha, beta] = snapshot.operations
  const mixed = alpha.adoption
  alpha.adoption = beta.adoption
  beta.adoption = mixed
  add(3, snapshot)
  snapshot.operations.splice(1, 1)
  add(4, snapshot)
  const points = series(4)
  assert.deepEqual(
    points.map((p) => p.operations),
    [1, 1, 0],
  )
  assert.deepEqual(points[1].movement, {
    entered: 1,
    left: 1,
    generatedAfter: 1,
  })
  assert.deepEqual(windowStats(points, 'operations', Infinity).movement, {
    entered: 1,
    left: 2,
    generatedAfter: 1,
  })
  assert.equal(windowStats(points, 'operations', Infinity).delta, -1)
  assert.deepEqual(
    series(3, 'alpha').map((p) => p.operations),
    [1, 0],
  )
  assert.deepEqual(
    series(3, 'beta').map((p) => p.operations),
    [0, 1],
  )
  assert.deepEqual(series(4, 'shared-ui'), [])
  assert.equal(points[0].unresolved, 1)
  assert.equal(series(4, 'alpha')[0].unresolved, 0)
})

test('history stops at version, digest and scope boundaries and never includes later snapshots', () => {
  const { add, series, manifest } = history()
  const snapshot = openApiFixture()
  add(1, snapshot, 'old')
  add(2, snapshot)
  add(3, snapshot)
  add(15, snapshot)
  assert.deepEqual(
    series(3).map((p) => p.commit),
    ['commit2', 'commit3'],
  )
  assert.equal(windowStats(series(15), 'manual', 7).delta, null)
  assert.equal(series(15, 'limited')[0].operations, null)
  assert.equal(series(15)[0].contracts, null)
  manifest.snapshots[1].sha256 = 'recollected'
  assert.equal(series(15).length, 1)
  assert.deepEqual(series(3), [])
  manifest.snapshots.splice(1, 1)
  assert.equal(series(15).length, 1)
  assert.deepEqual(series(99), [])
})

test('an unavailable measurement is a gap and cannot generate movement', () => {
  const { add, series } = history()
  const snapshot = openApiFixture()
  add(1, snapshot)
  add(2, {
    ...snapshot,
    measurements: {
      ...snapshot.measurements,
      manualCallSites: { state: 'unknown', reason: 'unavailable' },
    },
  })
  add(3, snapshot)
  const points = series(3)
  assert.deepEqual(
    points.map((p) => p.operations),
    [1, null, 1],
  )
  assert.equal(windowStats(points, 'operations', 28).movement, null)
  assert.equal(compareCohort(points), null)
  assert.equal(points[1].lines, null)
  assert.equal(windowStats(points.slice(0, 2), 'manual', 28).delta, null)
})

test('client work separates missing contracts, generation, replacement and uncertainty', () => {
  const [op] = openApiFixture().operations
  assert.equal(clientStep(op), 'replace')
  const evidence = op.ownership.evidence
  op.generatedTransport = {
    state: 'missing',
    reason: 'no output',
    evidence,
    methodIds: [],
  }
  assert.equal(clientStep(op), 'generate')
  op.specification = { state: 'missing', reason: 'absent', evidence }
  assert.equal(clientStep(op), 'contract')
  op.specification = { state: 'unknown', reason: 'unavailable' }
  assert.equal(clientStep(op), 'review')
})

test('fixed starting membership survives temporary exits while gross movement counts returns', () => {
  const { add, series } = history()
  const snapshot = openApiFixture(true)
  add(1, snapshot)
  const [a, b] = snapshot.operations
  const mixed = a.adoption
  a.adoption = b.adoption
  b.adoption = mixed
  add(2, snapshot)
  const changed = compareCohort(series(2))!
  assert.equal(changed.groups.regressed.length, 1)
  assert.equal(changed.groups.generated.length, 1)
  assert.equal(changed.groups.added.length, 0)
  b.adoption = a.adoption
  a.adoption = mixed
  add(3, snapshot)
  const returned = compareCohort(series(3))!
  assert.deepEqual(
    returned.samples.map((p) => p.original),
    [1, 0, 1],
  )
  assert.equal(returned.groups.retained.length, 1)
  assert.equal(returned.groups.added.length, 0)
  assert.equal(
    windowStats(series(3), 'operations', Infinity).movement?.entered,
    2,
  )
})

test('cohort distinguishes reassignment, lost evidence and disappearance across comparable snapshots', () => {
  const { add, series } = history()
  const snapshot = openApiFixture()
  const [a, b] = snapshot.operations
  add(1, snapshot)
  a.ownership = b.ownership
  add(2, snapshot)
  assert.equal(compareCohort(series(2, 'alpha'))!.groups.transferred.length, 1)
  assert.equal(compareCohort(series(2, 'beta'))!.groups.added.length, 1)
  assert.equal(compareCohort(series(2))!.groups.retained.length, 1)
  a.adoption = { state: 'incomplete-analysis', reason: 'lost binding' }
  add(3, snapshot)
  assert.equal(compareCohort(series(3))!.groups.unconfirmed.length, 1)
  snapshot.operations.shift()
  add(4, snapshot)
  assert.equal(compareCohort(series(4))!.groups.absent.length, 1)
  snapshot.provenance.moduleMapping.sha256 = 'f'.repeat(64)
  add(5, snapshot)
  assert.equal(series(5).length, 1)
  assert.equal(compareCohort(series(5)), null)
  snapshot.provenance.repositoryUrl = 'https://github.com/test/other'
  add(6, snapshot)
  assert.equal(series(6).length, 1)
})

test('source lines deduplicate consumers and are unavailable when the site population cannot reconcile', () => {
  const { add, series } = history()
  const snapshot = openApiFixture(true)
  add(1, snapshot)
  assert.equal(series(1)[0].lines, 1)
  assert.equal(series(1, 'beta')[0].lines, 0)
  assert.equal(series(1, 'limited')[0].lines, 0)
  snapshot.callers.push({ ...snapshot.callers[1], id: 'another caller' })
  add(2, snapshot)
  assert.equal(series(2)[1].lines, null)
  if (snapshot.measurements.manualCallSites.state === 'measured')
    snapshot.measurements.manualCallSites.value = 2
  add(3, snapshot)
  assert.equal(series(3)[2].lines, 1)
})

test('weekly activity counts each transition once and omits weeks with no observations', () => {
  const { add, series } = history()
  const snapshot = openApiFixture()
  add(1, snapshot)
  const [a, b] = snapshot.operations
  const mixed = a.adoption
  a.adoption = b.adoption
  add(2, snapshot)
  a.adoption = mixed
  add(24, snapshot)
  const points = series(24)
  const rows = weeklyMovement(points)
  assert.deepEqual(
    rows.map((w) => [w.net, w.generated, w.entered]),
    [
      [-1, 1, 0],
      [1, 0, 1],
    ],
  )
  assert.equal(rows[1].start.commit, points[1].commit)
  points[1].movement = null
  assert.deepEqual(weeklyMovement(points), [])
})
