import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { openApiFixture } from '../../../tests/fixtures/openapi'
import { readManifest, readSnapshot } from '../../../report/openapi/artifacts'
import { scopeReport } from './scope'
import { usage, actionFor, workPlan, reviewTargets, issueType } from './plan'
import { callSiteBucket, snapshotSchema } from './model'

test('package boundaries, path exclusions and absent metadata never imply generation success', () => {
  const o = openApiFixture().operations[0]
  o.specification = {
    state: 'missing',
    reason: 'absent',
    evidence: [o.variants[0].handler],
  }
  o.variants = [o.variants[0]]
  o.variants[0].handler = {
    inputId: 'server',
    path: 'src/main/java/a/alpha/web/Test.java',
    symbol: 'a.alpha.web.Test.read',
    line: 9,
  }
  const scan = { packages: ['a.al'], line: 1, exclusions: [] as string[] }
  assert.equal(actionFor(o, undefined), 'contract')
  assert.equal(actionFor(o, scan), 'expand')
  scan.packages = ['a.alpha']
  assert.equal(actionFor(o, scan), 'inspect')
  scan.exclusions = ['/api/*']
  assert.equal(actionFor(o, scan), 'excluded')
})

test('pinned work queue conserves mixed endpoints, separates scope from missing contracts and keeps leads out of confirmed usage', async () => {
  const root = fileURLToPath(
    new URL('../../../public/openapi/', import.meta.url),
  )
  const rev = 'f242e0d7c77c67a1e60f849f733ce946df88e6e6'
  const { snapshot } = await readSnapshot(
    root,
    (await readManifest(root)).snapshots.find((s) => s.artemisCommit === rev)!,
  )
  const scope = scopeReport(snapshot)
  const { mixed, manual, generated, observed, other } = usage(scope.operations)
  assert.deepEqual(
    [mixed, manual.length, generated.length, observed, other],
    [1, 705, 192, 897, 309],
  )
  const plan = workPlan(scope, snapshot.applicationScan)
  assert.deepEqual(
    plan.map((g) => [g.id, g.items.length]),
    [
      ['replace', 32],
      ['expand', 671],
      ['inspect', 2],
    ],
  )
  assert.equal(
    new Set(plan.flatMap((g) => g.items.map((r) => r.o.id))).size,
    manual.length,
  )
  assert.equal(snapshot.applicationScan?.packages.length, 9)
  assert.equal(snapshot.applicationScan?.exclusions.length, 4)
  const pending = scope.callers.filter(
    (c) => callSiteBucket(c) === 'unresolved',
  )
  assert.equal(pending.filter((c) => issueType(c) === 'branches').length, 189)
  assert.equal(pending.filter((c) => issueType(c) === 'helper').length, 30)
  assert.ok(pending.every(issueType))
  const targets = reviewTargets(snapshot, scope)
  const known = new Set([...manual, ...generated].map((o) => o.id))
  assert.equal([...targets.keys()].filter((id) => !known.has(id)).length, 9)
  const branch = pending.find((c) => c.review?.kind === 'branches')!
  if (branch.review?.kind === 'branches')
    branch.review.requests[0].operationId = 'GET /wrong'
  assert.equal(snapshotSchema.safeParse(snapshot).success, false)
})
