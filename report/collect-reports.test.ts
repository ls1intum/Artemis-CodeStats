import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  mkdtemp,
  mkdir,
  readFile,
  writeFile,
  rm,
  readdir,
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { collectReports, type Pipeline } from './collect-reports'

const before = 'a'.repeat(40)
const after = 'b'.repeat(40)
async function fixture() {
  const root = await mkdtemp(path.join(tmpdir(), 'collection-test-'))
  for (const directory of ['migrations', 'openapi']) {
    await mkdir(path.join(root, 'public', directory), { recursive: true })
    await writeIndex(
      path.join(root, 'public', directory),
      directory === 'migrations' ? 'ui' : 'openapi',
      before,
    )
    await writeFile(
      path.join(root, 'public', directory, 'last-good'),
      'original evidence',
    )
  }
  return {
    root,
    repo: path.join(root, 'artemis'),
    ref: after,
    runUrl: 'https://github.com/owner/repo/actions/runs/1',
  }
}
async function writeIndex(output: string, dashboard: string, commit: string) {
  await writeFile(
    path.join(output, 'index.json'),
    JSON.stringify({
      snapshots: [
        dashboard === 'ui'
          ? { commit }
          : { artemisCommit: commit, analyzedAt: '2026-10-14T00:00:00Z' },
      ],
    }),
  )
}
for (const failed of [false, true])
  test(`OpenAPI ${failed ? 'failure' : 'success'} leaves the frozen UI archive untouched`, async () => {
    const options = await fixture()
    try {
      let runs = 0
      const pipeline: Pipeline = async (output) => {
        runs++
        await writeFile(path.join(output, 'last-good'), 'partial replacement')
        if (failed) throw new Error('Injected analyzer or verification failure')
        await writeIndex(output, 'openapi', after)
      }
      const status = await collectReports(options, pipeline)
      assert.equal(runs, 1)
      assert.deepEqual(status.dashboards.ui, {
        state: 'archived',
        publishedCommit: before,
      })
      assert.deepEqual(status.dashboards.openapi, {
        state: failed ? 'failed' : 'success',
        publishedCommit: failed ? before : after,
      })
      assert.equal(
        await readFile(
          path.join(options.root, 'public/openapi/last-good'),
          'utf8',
        ),
        failed ? 'original evidence' : 'partial replacement',
      )
      const directory = 'migrations'
      assert.equal(
        await readFile(
          path.join(options.root, 'public', directory, 'last-good'),
          'utf8',
        ),
        'original evidence',
      )
      assert.equal(
        (await readdir(path.join(options.root, 'public'))).some((file) =>
          file.startsWith('.report-install-'),
        ),
        false,
      )
      const saved = await readFile(
        path.join(options.root, 'public/collection-status.json'),
        'utf8',
      )
      await collectReports(
        { ...options, runUrl: 'https://github.com/owner/repo/actions/runs/2' },
        pipeline,
      )
      assert.equal(
        await readFile(
          path.join(options.root, 'public/collection-status.json'),
          'utf8',
        ),
        saved,
        'Repeated results must not generate heartbeat commits',
      )
    } finally {
      await rm(options.root, { recursive: true, force: true })
    }
  })

test('a timed-out producer cannot install its partial report', async () => {
  const options = await fixture()
  try {
    const status = await collectReports(
      { ...options, timeoutMs: 25 },
      async (output, signal) => {
        await writeIndex(output, 'openapi', after)

        await new Promise<void>((_, reject) => {
          const timer = setTimeout(
            () => reject(new Error('Timeout test did not abort')),
            200,
          )
          signal.addEventListener(
            'abort',
            () => {
              clearTimeout(timer)
              reject(signal.reason)
            },
            { once: true },
          )
        })
      },
    )
    assert.equal(status.dashboards.ui.publishedCommit, before)
    assert.equal(status.dashboards.openapi.publishedCommit, before)
  } finally {
    await rm(options.root, { recursive: true, force: true })
  }
})

test('wrong-revision output cannot replace validated evidence', async () => {
  const options = await fixture()
  try {
    const status = await collectReports(options, async () => {})
    assert.deepEqual(status.dashboards.openapi, {
      state: 'failed',
      publishedCommit: before,
    })
  } finally {
    await rm(options.root, { recursive: true, force: true })
  }
})
