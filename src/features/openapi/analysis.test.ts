import { test } from 'node:test'
import assert from 'node:assert/strict'
import { openApiFixture } from '../../../tests/fixtures/openapi'
import { webScope, evidenceRows, manualLines, uncertainty } from './analysis'

test('web scope preserves metadata and unknown relevance independently of observed transport', () => {
  const { operations, measurements } = openApiFixture(true)
  const [a, b] = operations
  assert.equal(webScope(a), 'observed')
  assert.deepEqual(
    evidenceRows(operations, measurements).map((r) => r.items.length),
    [2, 2, 1, 1, 0, 1],
  )
  a.webRelevance = { state: 'unassessed', reason: 'no evidence' }
  assert.equal(webScope(a), 'unknown')
  a.webRelevance = {
    state: 'relevant',
    basis: 'explicit-metadata',
    evidence: b.ownership.evidence,
  }
  assert.equal(webScope(a), 'declared')
  a.webRelevance = {
    state: 'server-only',
    reason: 'reviewed',
    evidence: b.ownership.evidence,
  }
  assert.equal(webScope(a), 'server')
})

test('group by deepest line across wrappers without double-counting implementations or collapsing distinct paths', () => {
  const { operations, callers } = openApiFixture()
  const c = callers[1]
  const other = {
    ...c,
    id: 'second',
    operationIds: [operations[1].id],
    via: [c.location, ...c.via],
  }
  const direct = {
    ...c,
    id: 'direct',
    via: [],
    location: { ...c.location, line: c.via[0].line },
  }
  const result = manualLines([...callers, other, direct], operations)
  assert.equal(result.length, 2)
  assert.deepEqual(result[0].consumers, [c, other])
  assert.equal(result[0].operations.size, 2)
  assert.equal(result[0].ready, 2)
  assert.equal(result[1].location, direct.location)
  assert.equal(manualLines([{ ...c, traffic: 'asset' }], operations).length, 0)
})

test('unresolved records are classified once using transport and source evidence', () => {
  const c = openApiFixture().callers[1]
  assert.equal(uncertainty(c), undefined)
  const unresolved = { ...c, mapping: 'unresolved' as const }
  assert.equal(uncertainty(unresolved), 'unmapped')
  assert.equal(
    uncertainty({ ...unresolved, transport: 'unresolved' }),
    'indirect',
  )
  assert.equal(
    uncertainty({ ...unresolved, transport: 'unresolved', via: [] }),
    'unknown-transport',
  )
  assert.equal(uncertainty({ ...unresolved, kind: 'test' }), undefined)
})
