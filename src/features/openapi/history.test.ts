import { test } from 'node:test'
import assert from 'node:assert/strict'
import { openApiFixture } from '../../../tests/fixtures/openapi'
import { clientStep, historyBuilder, seriesFor, windowStats } from './history'
import type { Manifest } from './model'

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
