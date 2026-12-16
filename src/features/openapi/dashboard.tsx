import { useMemo } from 'react'
import {
  Link,
  useLoaderData,
  useNavigate,
  useSearch,
} from '@tanstack/react-router'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { day, dayTime } from '../migrations/format'
import { Burndown } from './burndown'
import { Analysis } from './analysis-view'
import { uncertainty } from './analysis'
import { Progress, Priorities } from './progress'
import { issueIds, issueType, issues, workPlan } from './plan'
import { BookOpen, GitCommitHorizontal } from 'lucide-react'
import './dashboard.css'
import { Backlog } from './backlog'
import { chronological, seriesFor } from './history'
import { archive } from './period'
import { activity, moduleComparison, selectedPeriod } from './comparison'
import { Contributors, Highlights, Period } from './contributors'
import { ModuleMap, Modules } from './modules'
import { SourceReviews, TraceSummary } from './source-reviews'
import { callSiteBucket } from './model'
import { scopeReport } from './scope'
import { CallerList, Section } from './presentation'
import { MeasurementDetails, Overview, SnapshotSummary } from './overview'
import { SharedWork, Work } from './work'
import { partitionWork } from './summary'
import { Endpoints, EvidenceView, ModuleDetail, Provenance } from './views'

const views = [
  'overview',
  'modules',
  'contributors',
  'next',
  'endpoints',
  'callers',
  'analysis',
  'evidence',
] as const
const labels = {
  overview: 'Overview',
  analysis: 'Scope & sources',
  modules: 'Modules',
  contributors: 'Contributors',
  endpoints: 'Endpoints',
  callers: 'Callers',
  next: 'Next steps',
  evidence: 'Evidence',
}
const selectClass =
  'h-9 max-w-full min-w-0 rounded-md border bg-background px-3 text-sm'

export function OpenApiDashboard() {
  const { manifest, snapshot } = useLoaderData({ from: '/openapi' })
  const entries = useMemo(() => chronological(manifest).reverse(), [manifest])
  const latest = entries[0]
  const historical = snapshot.provenance.artemisCommit !== latest.artemisCommit
  const stale = Date.now() - Date.parse(latest.analyzedAt) > 3 * 86_400_000
  const search = useSearch({ from: '/openapi' })
  const navigate = useNavigate({ from: '/openapi' })
  const update = (patch: Partial<typeof search>) =>
    void navigate({ search: (previous) => ({ ...previous, ...patch }) })
  const module = snapshot.modules.find((module) => module.id === search.module)
  const scope = useMemo(
    () => scopeReport(snapshot, module?.id),
    [snapshot, module],
  )
  const plan = useMemo(
    () => workPlan(scope, snapshot.applicationScan),
    [scope, snapshot],
  )
  const commit = snapshot.provenance.artemisCommit
  const points = useMemo(
    () =>
      selectedPeriod(
        seriesFor(archive, manifest, commit, module?.id),
        search.baseline,
        search.days,
      ).points,
    [manifest, commit, module, search.baseline, search.days],
  )
  const credits = useMemo(
    () => activity(manifest, points, module?.id),
    [manifest, points, module],
  )
  const comparison = useMemo(
    () => moduleComparison(snapshot, manifest, archive, points),
    [manifest, snapshot, points],
  )
  const operation = scope.operations.find(
    (operation) => operation.id === search.operation,
  )
  const view = search.view ?? (search.operation ? 'endpoints' : 'overview')
  const invalid = [
    search.caller &&
    ![
      ...issueIds,
      'production',
      'manual',
      'generated',
      'unresolved',
      'unmapped',
      'indirect',
      'unknown-transport',
      'unbound',
      'multiple',
      'wrapper-implementation',
      'all',
    ].includes(search.caller)
      ? 'Unknown caller filter.'
      : '',
    search.module && !module ? `Unknown module: ${search.module}.` : '',
    !views.some((candidate) => candidate === view)
      ? `Unknown view: ${view}.`
      : '',
    search.operation && !operation
      ? `Operation is not inventoried in the selected scope: ${search.operation}.`
      : '',
  ].filter(Boolean)
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="api-dashboard mx-auto grid max-w-[1360px] grid-cols-[minmax(0,1fr)] gap-4 px-4 py-5 [overflow-wrap:anywhere] sm:px-8 sm:py-7"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[1.7rem] leading-tight font-semibold tracking-tight sm:text-3xl">
            OpenAPI migration
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Replace handwritten web requests with generated Artemis client
            methods.
          </p>
        </div>
        <div className="flex w-full min-w-0 flex-wrap items-center gap-3 sm:w-auto">
          <label className="grid w-full min-w-0 items-center gap-1 text-sm sm:flex sm:w-auto sm:gap-2">
            <span className="whitespace-nowrap">Snapshot</span>
            <select
              aria-label="OpenAPI snapshot"
              className={selectClass + ' w-full sm:w-auto max-sm:text-[13px]'}
              value={snapshot.provenance.artemisCommit}
              onChange={(event) =>
                update({
                  snapshot: event.target.value,
                  operation: undefined,
                  batch: undefined,
                  q: undefined,
                  action: undefined,
                })
              }
            >
              {entries.map((entry, i) => (
                <option key={entry.artemisCommit} value={entry.artemisCommit}>
                  {i === 0 ? 'Latest · ' : ''}
                  {dayTime(entry.analyzedAt)} ·{' '}
                  {entry.artemisCommit.slice(0, 8)}
                </option>
              ))}
            </select>
          </label>
          <label className="flex min-w-0 items-center gap-2 text-sm">
            Module
            <select
              aria-label="OpenAPI module"
              className={selectClass}
              value={search.module ?? ''}
              onChange={(event) =>
                update({
                  module: event.target.value || undefined,
                  group: undefined,
                  contributor: undefined,
                  action: undefined,
                  batch: undefined,
                  q: undefined,
                  usage: undefined,
                  operation: undefined,
                })
              }
            >
              <option value="">All modules</option>
              {search.module && !module && (
                <option value={search.module}>{search.module} (unknown)</option>
              )}
              {[...snapshot.modules]
                .sort((a, b) => a.id.localeCompare(b.id))
                .map((module) => (
                  <option key={module.id} value={module.id}>
                    {module.id}
                  </option>
                ))}
            </select>
          </label>
          <a
            aria-label="Measurement definitions and collection methodology"
            title="How we count"
            className="flex items-center gap-1 text-xs font-medium text-blue-800 hover:underline"
            href="https://github.com/ls1intum/Artemis-CodeStats/blob/main/docs/openapi-dashboard.md"
          >
            <BookOpen size={15} aria-hidden="true" />
            How we count
          </a>
        </div>
      </div>
      {historical && (
        <div className="rounded-lg border bg-muted px-4 py-3 text-sm">
          Viewing historical evidence from{' '}
          {day(snapshot.provenance.analyzedAt, true)}.{' '}
          <button
            className="cursor-pointer underline"
            onClick={() =>
              update({ snapshot: undefined, operation: undefined })
            }
          >
            Return to latest snapshot
          </button>
        </div>
      )}
      {stale && (
        <div
          role="alert"
          className="rounded-lg border border-amber-500/50 bg-amber-500/10 px-4 py-3 text-sm"
        >
          The newest OpenAPI source revision is from{' '}
          {day(latest.analyzedAt, true)}, over three days ago.{' '}
          <a
            className="underline"
            href="https://github.com/ls1intum/Artemis-CodeStats/actions/workflows/daily-report.yml"
          >
            Check collection runs
          </a>
        </div>
      )}
      {invalid.length > 0 ? (
        <Alert variant="destructive">
          <AlertTitle>Invalid OpenAPI filter</AlertTitle>
          <AlertDescription>
            <p>{invalid.join(' ')}</p>
            <Button
              variant="outline"
              className="mt-3"
              onClick={() =>
                update({
                  module: undefined,
                  view: undefined,
                  action: undefined,
                  batch: undefined,
                  q: undefined,
                  usage: undefined,
                  caller: undefined,
                  operation: undefined,
                })
              }
            >
              Clear invalid filters
            </Button>
          </AlertDescription>
        </Alert>
      ) : (
        <>
          {module && (
            <p
              role="status"
              className="rounded-md border bg-muted px-3 py-2 text-sm"
            >
              Showing <strong>{module.id}</strong> server ownership across every
              view, including callers from other client areas. Shared analysis
              limitations remain visible.{' '}
              <Link
                to="/openapi"
                search={(previous) => ({
                  ...previous,
                  module: undefined,
                  group: undefined,
                  contributor: undefined,
                  operation: undefined,
                })}
                className="underline"
              >
                Show all modules
              </Link>
            </p>
          )}
          <Tabs
            value={view}
            onValueChange={(view) =>
              update({
                view:
                  view === 'overview' && !search.operation ? undefined : view,
              })
            }
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b">
              <TabsList
                aria-label="OpenAPI views"
                className="flex h-auto max-w-full flex-wrap justify-start gap-x-1 rounded-none bg-transparent p-0"
              >
                {views.map((view) => (
                  <TabsTrigger
                    key={view}
                    value={view}
                    className="h-auto flex-none cursor-pointer px-2.5 py-2.5"
                  >
                    {labels[view]}
                  </TabsTrigger>
                ))}
              </TabsList>
              <a
                className="mb-1 inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:underline"
                href={`${snapshot.provenance.repositoryUrl}/commit/${snapshot.provenance.artemisCommit}`}
              >
                <GitCommitHorizontal aria-hidden="true" size={16} />
                Artemis{' '}
                <span className="font-mono">
                  {snapshot.provenance.artemisCommit.slice(0, 8)}
                </span>
              </a>
            </div>
            {view !== 'overview' && view !== 'contributors' && (
              <SnapshotSummary
                snapshot={snapshot}
                scope={scope}
                module={module}
                onEvidence={() => update({ view: 'evidence' })}
              />
            )}
            <TabsContent
              value="overview"
              className="grid grid-cols-[minmax(0,1fr)] gap-5"
            >
              {module?.inventory.state !== 'no-rest' && (
                <>
                  <Progress scope={scope} snapshot={snapshot} plan={plan} />
                  <Highlights
                    rows={comparison}
                    data={credits}
                    scoped={!!module}
                  />
                  <Burndown
                    manifest={manifest}
                    repositoryUrl={snapshot.provenance.repositoryUrl}
                    commit={snapshot.provenance.artemisCommit}
                    moduleId={module?.id}
                    select={(snapshot) =>
                      update({ snapshot, operation: undefined })
                    }
                  />
                  {!module && <ModuleMap rows={comparison} />}
                  {module && <Priorities plan={plan} />}
                </>
              )}
              {module && <ModuleDetail module={module} snapshot={snapshot} />}
              <SnapshotSummary
                snapshot={snapshot}
                scope={scope}
                module={module}
                onEvidence={() => update({ view: 'evidence' })}
              />
            </TabsContent>
            <TabsContent value="contributors" className="grid gap-5">
              <Contributors
                data={credits}
                points={points}
                repositoryUrl={snapshot.provenance.repositoryUrl}
              />
            </TabsContent>
            <TabsContent value="analysis" className="grid min-w-0 gap-5">
              <SourceReviews snapshot={snapshot} moduleId={module?.id} />
              <Analysis
                key={snapshot.provenance.artemisCommit + module?.id}
                scope={scope}
                snapshot={snapshot}
              />
              <Overview snapshot={snapshot} scope={scope} module={module} />
            </TabsContent>
            <TabsContent value="modules" className="grid gap-6">
              {module && <ModuleDetail module={module} snapshot={snapshot} />}
              <Period points={points} />
              <Modules
                comparison={comparison}
                activity={credits}
                snapshot={snapshot}
                modules={scope.modules}
                onSelect={(module) =>
                  update({
                    module,
                    group: undefined,
                    contributor: undefined,
                    operation: undefined,
                    action: undefined,
                    batch: undefined,
                    q: undefined,
                    usage: undefined,
                  })
                }
              />
              {module ? (
                <Work key={module.id} scope={scope} snapshot={snapshot} />
              ) : (
                <SharedWork
                  snapshot={snapshot}
                  steps={partitionWork(snapshot, scope.nextSteps).shared}
                />
              )}
            </TabsContent>
            <TabsContent value="endpoints" className="grid gap-5">
              {module && <ModuleDetail module={module} snapshot={snapshot} />}
              <Endpoints
                key={module?.id ?? 'all'}
                scope={scope}
                snapshot={snapshot}
                operation={operation}
                plan={plan}
                onSelect={(operation) => update({ operation })}
              />
            </TabsContent>
            <TabsContent value="callers">
              <Callers
                key={module?.id ?? 'all'}
                scope={scope}
                snapshot={snapshot}
              />
            </TabsContent>
            <TabsContent value="next" className="grid min-w-0 gap-5">
              <Backlog
                key={snapshot.provenance.artemisCommit + module?.id}
                plan={plan}
                snapshot={snapshot}
                onSelect={(operation) =>
                  update({ view: 'endpoints', operation, usage: undefined })
                }
              />
              {!module && <Priorities plan={plan} />}
              <Work
                key={module?.id ?? 'all'}
                scope={scope}
                snapshot={snapshot}
              />
            </TabsContent>
            <TabsContent value="evidence" className="grid gap-6">
              {module && <ModuleDetail module={module} snapshot={snapshot} />}
              <MeasurementDetails snapshot={snapshot} module={module} />
              <Provenance snapshot={snapshot} />
              <EvidenceView
                key={module?.id ?? 'all'}
                scope={scope}
                snapshot={snapshot}
              />
            </TabsContent>
          </Tabs>
        </>
      )}
    </main>
  )
}

function Callers({
  scope,
  snapshot,
}: {
  scope: ReturnType<typeof scopeReport>
  snapshot: Parameters<typeof scopeReport>[0]
}) {
  const { caller = 'production' } = useSearch({ from: '/openapi' })
  const navigate = useNavigate({ from: '/openapi' })
  const unresolved = scope.callers.filter(
    (c) => callSiteBucket(c) === 'unresolved',
  )
  const unbound = unresolved.filter((c) => !c.operationIds.length)
  const ambiguous = unresolved.filter((c) => c.operationIds.length > 1)
  const filtered =
    caller === 'unbound'
      ? unbound
      : caller === 'multiple'
        ? ambiguous
        : scope.callers.filter(
            (c) =>
              caller === 'all' ||
              c.kind === caller ||
              issueType(c) === caller ||
              uncertainty(c) === caller ||
              callSiteBucket(c) === caller,
          )
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      {['unresolved', 'unbound'].includes(caller) && (
        <TraceSummary
          snapshot={snapshot}
          callers={caller === 'unbound' ? unbound : unresolved}
        />
      )}
      <Section
        title="Caller evidence"
        description="Each unresolved record belongs to one group below. Select a reason to see the code behind it. A single function may call several endpoints."
      >
        {unresolved.length > 0 && (
          <div
            className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3"
            role="group"
            aria-label="Why calls are unresolved"
          >
            {issueIds.map((id) => {
              const count = unresolved.filter((c) => issueType(c) === id).length
              if (!count) return null
              return (
                <button
                  key={id}
                  type="button"
                  className="grid cursor-pointer content-start gap-1 rounded-lg border p-3 text-left hover:bg-muted aria-pressed:border-blue-700 aria-pressed:bg-blue-50"
                  aria-pressed={caller === id}
                  onClick={() =>
                    void navigate({
                      search: (p) => ({
                        ...p,
                        caller: caller === id ? 'unresolved' : id,
                      }),
                      resetScroll: false,
                    })
                  }
                >
                  <span className="flex justify-between gap-2 text-sm font-medium">
                    {issues[id][0]}
                    <strong>{count}</strong>
                  </span>
                  <span className="text-xs leading-relaxed text-muted-foreground">
                    {issues[id][1]}
                  </span>
                </button>
              )
            })}
          </div>
        )}
        <label className="flex min-w-0 flex-wrap items-center gap-3 text-sm">
          Caller records
          <select
            aria-label="Caller records"
            className={selectClass}
            value={caller}
            onChange={(event) => {
              const value = event.target.value
              void navigate({
                search: (previous) => ({
                  ...previous,
                  caller: value === 'production' ? undefined : value,
                }),
              })
            }}
          >
            <option value="production">Production</option>
            {issueIds.map((id) => (
              <option key={id} value={id}>
                {issues[id][0]}
              </option>
            ))}
            <option value="manual">Handwritten REST</option>
            <option value="generated">Generated REST</option>
            <option value="unresolved">Unresolved production</option>
            <option value="unmapped">
              Transport identified, unresolved binding
            </option>
            <option value="indirect">Indirect traces</option>
            <option value="unknown-transport">Other unknown transport</option>
            <option value="unbound">
              No candidate operation ({unbound.length})
            </option>
            <option value="multiple">
              Multiple candidates ({ambiguous.length})
            </option>
            <option value="wrapper-implementation">
              Wrapper implementations
            </option>
            <option value="all">All records</option>
          </select>
        </label>
        {unresolved.length > 0 && (
          <p className="text-sm text-muted-foreground">
            Of {unresolved.length.toLocaleString('en-US')} unresolved sites in
            this scope, {unbound.length} have no candidate operation,{' '}
            {ambiguous.length} have multiple candidates and{' '}
            {unresolved.length - unbound.length - ambiguous.length} have a
            single unconfirmed candidate.
          </p>
        )}
        <CallerList
          showReview
          key={caller}
          callers={filtered}
          provenance={snapshot.provenance}
        />
      </Section>
      {scope.unscopedCallers.length > 0 && (
        <Section
          title="Shared unresolved production calls"
          description="These calls have no endpoint binding and cannot be attributed to this owner. They remain uncertainty for every module, separate from the selected module's counts."
        >
          <CallerList
            showReview
            title="Unassigned callers"
            callers={scope.unscopedCallers}
            provenance={snapshot.provenance}
          />
        </Section>
      )}
    </div>
  )
}
