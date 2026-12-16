import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { readManifest, readSnapshot } from './artifacts'
import { hunks, matchChange, people } from './recognition'
import { reviewedCases, traceGroups } from '../../src/features/openapi/reviews'
import {
  moduleComparison,
  activity,
  selectedPeriod,
} from '../../src/features/openapi/comparison'
import {
  chronological,
  historyBuilder,
  seriesFor,
} from '../../src/features/openapi/history'

test('a touched file alone cannot earn credit, nor can a merge or competing changes', () => {
  const change = {
    kind: 'switch' as const,
    moduleId: 'quiz',
    id: 'GET /quiz',
    old: [{ path: 'old.ts', line: 15, inputId: 'client' }],
    next: [{ path: 'new.ts', line: 40, inputId: 'client' }],
  }
  const candidate = { commit: 'a', merge: false, files: new Set(['old.ts']) }
  const before = hunks('@@ -15 +14,0 @@ method\n-removed')
  const after = hunks('@@ -29,0 +38,3 @@ method')
  assert.equal(
    matchChange(change, [candidate], () => before),
    'a',
  )
  assert.equal(
    matchChange(change, [candidate], () => hunks('@@ -10,5 +30,0 @@')),
    undefined,
  )
  assert.equal(
    matchChange(
      change,
      [{ ...candidate, files: new Set(['new.ts']) }],
      () => after,
    ),
    'a',
  )
  assert.equal(
    matchChange(
      change,
      [candidate, { ...candidate, commit: 'b' }],
      () => before,
    ),
    undefined,
  )
  assert.equal(
    matchChange(change, [{ ...candidate, merge: true }], () => before),
    undefined,
  )
  assert.equal(
    matchChange(change, [], () => before),
    undefined,
  )
  assert.deepEqual(
    people(
      'Alex',
      'Alex <x@example.org>\nBea <y@example.org>\ndependabot[bot] <bot@example.org>\naddress@example.org',
    ),
    ['Alex', 'Bea'],
  )
})

test('pinned contributions reconcile across sampled commit gaps, ownership, periods and co-authors', async () => {
  const output = fileURLToPath(
    new URL('../../public/openapi/', import.meta.url),
  )
  const manifest = await readManifest(output)
  const commit = 'b8e4129e818b6c4a24e193f44522b255e9ffbc21'
  const entries = chronological(manifest)
  const { snapshot } = await readSnapshot(
    output,
    entries.find((e) => e.artemisCommit === commit)!,
  )
  const { archive, append } = historyBuilder()
  const start = entries.findIndex((e) => e.artemisCommit.startsWith('420425b7'))
  const points = entries.slice(
    start,
    entries.findIndex((e) => e.artemisCommit === commit) + 1,
  )
  const period = points.map((entry) => ({ commit: entry.artemisCommit }))
  for (const entry of points.slice(-2))
    append(entry, (await readSnapshot(output, entry)).snapshot)
  const recent = seriesFor(archive, manifest, commit)
  const data = activity(manifest, period)
  assert.deepEqual(
    [data.switched, data.enabled, data.unassigned],
    [108, 139, 4],
  )
  assert.equal(
    data.groups.find((g) => g.source?.commit.startsWith('d360e503'))?.moduleId,
    'lecture',
  )
  assert.equal(
    data.groups.find((g) => g.kind === 'switch' && g.moduleId === 'lecture')
      ?.operationIds.length,
    38,
  )
  assert.deepEqual(
    activity(manifest, period, 'quiz')
      .people.filter((p) => p.switched > 0)
      .map((p) => p.switched),
    [25, 25],
  )
  assert.equal(
    activity(manifest, selectedPeriod(recent, undefined, 7).points).switched,
    0,
  )
  assert.equal(activity(manifest, period.slice(-1)).groups.length, 0)
  assert.equal(activity(manifest, period, 'account').groups.length, 0)
  const rows = moduleComparison(snapshot, manifest, archive, recent)
  assert.deepEqual(
    ['generated', 'mixed', 'manual', 'outside'].map(
      (k) => rows.filter((r) => r.state === k).length,
    ),
    [7, 2, 21, 12],
  )
  assert.equal(
    rows.reduce((n, r) => n + r.manual, 0),
    706,
  )
  assert.equal(
    rows.reduce((n, r) => n + r.ready, 0),
    32,
  )
  assert.equal(traceGroups(snapshot.callers).length, 337)
  const notes = reviewedCases(snapshot)
  assert.equal(
    notes.find((n) => n.title === 'Presentation assessments')?.ids.length,
    3,
  )
  assert.equal(
    notes.find((n) => n.title === 'Course home requests')?.ids.length,
    4,
  )
  assert.equal(
    notes.find((n) => n.title === 'Exercise variant groups')?.ids.length,
    4,
  )
  assert.ok(notes.find((n) => n.title === 'Tutorial group deregistration'))
  assert.ok(notes.some((n) => n.title === 'Conversation retries · 39 traces'))
  assert.equal(
    reviewedCases({ ...snapshot, reviewedSources: undefined }).length,
    1,
  )
  assert.equal(
    reviewedCases({
      ...snapshot,
      reviewedSources: undefined,
      applicationScan: undefined,
    }).length,
    0,
  )
})
