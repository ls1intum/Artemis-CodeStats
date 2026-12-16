import { execFileSync } from 'node:child_process'
import {
  callSiteBucket,
  type Manifest,
  type Snapshot,
  type SourceLocation,
} from '../../src/features/openapi/model'

type Entry = Manifest['snapshots'][number]
export type Recognition = NonNullable<Manifest['recognition']>[number]
type Change = Pick<Recognition, 'kind' | 'moduleId'> & {
  id: string
  old: SourceLocation[]
  next: SourceLocation[]
}
type Candidate = { commit: string; merge: boolean; files: Set<string> }
type Hunk = { old: number; removed: number; next: number; added: number }

export function hunks(patch: string): Hunk[] {
  return Array.from(
    patch.matchAll(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/gm),
    ([, old, removed, next, added]) => ({
      old: +old,
      removed: Number(removed ?? 1),
      next: +next,
      added: Number(added ?? 1),
    }),
  )
}

// A snapshot often spans several commits. Require a single change to the files
// on either side, plus an actual changed line at a recorded terminal request.
export function matchChange(
  change: Change,
  candidates: Candidate[],
  diff: (file: string) => Hunk[],
) {
  const touches = candidates.filter((c) =>
    [...change.old, ...change.next].some((l) => c.files.has(l.path)),
  )
  if (touches.length !== 1 || touches[0].merge) return
  const hit =
    change.old.some((l) =>
      diff(l.path).some((h) => l.line >= h.old && l.line < h.old + h.removed),
    ) ||
    change.next.some((l) =>
      diff(l.path).some((h) => l.line >= h.next && l.line < h.next + h.added),
    )
  if (hit) return touches[0].commit
}

export function people(author: string, trailers: string) {
  return [
    ...new Set(
      [author, ...trailers.split('\n')]
        .map((name) => name.split('<')[0].trim())
        .filter(
          (name) =>
            name &&
            !/@|\[bot\]|^github actions$|^dependabot$|^copilot$|^claude(?: code)?$/i.test(
              name,
            ),
        ),
    ),
  ].sort()
}

function terminals(snapshot: Snapshot) {
  const result = new Map<string, SourceLocation[]>()
  for (const c of snapshot.callers) {
    const bucket = callSiteBucket(c)
    if (bucket !== 'manual' && bucket !== 'generated') continue
    const key = bucket + ' ' + c.operationIds[0]
    const location = [c.location, ...c.via].findLast(
      (l) => l.inputId === 'client',
    )
    if (!location) continue
    const rows = result.get(key) ?? []
    rows.push(location)
    result.set(key, rows)
  }
  return result
}

export function changes(before: Snapshot, after: Snapshot) {
  const earlier = new Map(before.operations.map((o) => [o.id, o]))
  const old = terminals(before),
    next = terminals(after)
  const methods = new Map(after.generatedMethods.map((m) => [m.id, m.location]))
  const result: Change[] = []
  for (const o of after.operations) {
    const prior = earlier.get(o.id)
    if (
      !prior ||
      prior.ownership.state !== 'resolved' ||
      o.ownership.state !== 'resolved' ||
      prior.ownership.moduleId !== o.ownership.moduleId ||
      !['manual', 'mixed'].includes(prior.adoption.state)
    )
      continue
    const moduleId = o.ownership.moduleId,
      id = o.id
    const from = old.get('manual ' + id)
    if (!from?.length) continue
    if (['generated-detected', 'generated-only'].includes(o.adoption.state)) {
      const to = next.get('generated ' + id)
      if (to?.length)
        result.push({ kind: 'switch', moduleId, id, old: from, next: to })
    }
    // Prerequisite work is a separate achievement. Never add it to the switch count.
    if (
      prior.generatedTransport.state === 'missing' &&
      o.generatedTransport.state === 'available' &&
      o.specification.state === 'present'
    ) {
      const to = o.generatedTransport.methodIds.flatMap(
        (key) => methods.get(key) ?? [],
      )
      if (to.length)
        result.push({ kind: 'enable', moduleId, id, old: [], next: to })
    }
  }
  return result
}

function trace(repo: string, from: string, to: string, changes: Change[]) {
  const git = (...args: string[]) =>
    execFileSync('git', ['-C', repo, '--literal-pathspecs', ...args], {
      encoding: 'utf8',
      stdio: 'pipe',
      maxBuffer: 32 * 1024 * 1024,
    })
  const found = new Map<Change, NonNullable<Recognition['source']>>()
  if (!changes.length) return found
  const ancestry = git(
    'rev-list',
    '--parents',
    '--first-parent',
    '--max-count=101',
    from + '..' + to,
  )
    .trim()
    .split('\n')
    .map((line) => line.split(' '))
  if (ancestry.length > 100 || ancestry.at(-1)?.[1] !== from) return found
  const paths = [
    ...new Set(
      changes.flatMap((c) => [...c.old, ...c.next].map((l) => l.path)),
    ),
  ]
  const candidates = ancestry.map(([commit, parent, ...others]) => ({
    commit,
    merge: !!others.length,
    files: new Set(
      git(
        'diff',
        '--no-renames',
        '--name-only',
        '-z',
        parent,
        commit,
        '--',
        ...paths,
      ).split('\0'),
    ),
  }))
  const patches = new Map<string, Hunk[]>()
  const diff = (path: string) => {
    let patch = patches.get(path)
    if (!patch) {
      patch = hunks(
        git(
          'diff',
          '--no-ext-diff',
          '--no-textconv',
          '--no-renames',
          '--diff-algorithm=myers',
          '--unified=0',
          from,
          to,
          '--',
          path,
        ),
      )
      patches.set(path, patch)
    }
    return patch
  }
  const sources = new Map<string, NonNullable<Recognition['source']>>()
  for (const change of changes) {
    const commit = matchChange(change, candidates, diff)
    if (!commit) continue
    let source = sources.get(commit)
    if (!source) {
      const [author, title, trailers] = git(
        'show',
        '-s',
        '--format=%an%x00%s%x00%(trailers:key=Co-authored-by,valueonly)',
        commit,
      ).split('\0')
      const names = people(author, trailers)
      if (!names.length) continue
      source = {
        commit,
        people: names,
        title: title.replace(/\S+@\S+/g, '…').trim() || commit.slice(0, 8),
      }
      sources.set(commit, source)
    }
    found.set(change, source)
  }
  return found
}

// Streaming in reverse time keeps at most two complete reports in memory.
export function recognitionBuilder(repo: string) {
  const records: Recognition[] = []
  let later: { entry: Entry; snapshot: Snapshot } | undefined
  function append(entry: Entry, snapshot: Snapshot) {
    const end = later
    later = { entry, snapshot }
    if (
      !end ||
      entry.analyzerVersion !== end.entry.analyzerVersion ||
      snapshot.provenance.repositoryUrl !==
        end.snapshot.provenance.repositoryUrl ||
      snapshot.provenance.moduleMapping.sha256 !==
        end.snapshot.provenance.moduleMapping.sha256 ||
      entry.analyzedAt === end.entry.analyzedAt
    )
      return
    const delta = changes(snapshot, end.snapshot)
    const sources = trace(
      repo,
      entry.artemisCommit,
      end.entry.artemisCommit,
      delta,
    )
    for (const change of delta) {
      const source = sources.get(change)
      const { kind, moduleId, id } = change
      let group = records.find(
        (r) =>
          r.to === end.entry.sha256 &&
          r.source?.commit === source?.commit &&
          r.moduleId === moduleId &&
          r.kind === kind,
      )
      if (!group) {
        group = {
          from: entry.sha256,
          to: end.entry.sha256,
          kind,
          moduleId,
          operationIds: [],
          ...(source && { source }),
        }
        records.push(group)
      }
      group.operationIds.push(id)
    }
  }
  return { records, append }
}
