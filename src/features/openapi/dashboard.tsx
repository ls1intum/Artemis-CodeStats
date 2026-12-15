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
import { Backlog } from './backlog'
import { chronological } from './history'
import { callSiteBucket } from './model'
import { scopeReport } from './scope'
import { CallerList, Section } from './presentation'
import {
  MeasurementDetails,
  Modules,
  Overview,
  SnapshotSummary,
} from './overview'
import { SharedWork, Work } from './work'
import { partitionWork } from './summary'
import { Endpoints, EvidenceView, ModuleDetail, Provenance } from './views'

const views = [
  'overview',
  'analysis',
  'modules',
  'endpoints',
  'callers',
  'next',
  'evidence',
] as const
const labels = {
  overview: 'Overview',
  analysis: 'Scope & sources',
  modules: 'Modules',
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
  const operation = scope.operations.find(
    (operation) => operation.id === search.operation,
  )
  const view = search.view ?? (search.operation ? 'endpoints' : 'overview')
  const invalid = [
    search.caller &&
    ![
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
      className="mx-auto grid max-w-[1440px] grid-cols-[minmax(0,1fr)] gap-4 px-4 py-5 [overflow-wrap:anywhere] sm:px-8"
    >
      <div className="grid gap-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">
              OpenAPI migration
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Track the move from handwritten HTTP to generated Artemis clients.
            </p>
          </div>
          <a
            className="text-xs underline underline-offset-4"
            href="https://github.com/ls1intum/Artemis-CodeStats/blob/main/docs/openapi-dashboard.md"
          >
            Measurement definitions and collection methodology
          </a>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex min-w-0 items-center gap-2 text-sm">
            Snapshot
            <select
              aria-label="OpenAPI snapshot"
              className={selectClass}
              value={snapshot.provenance.artemisCommit}
              onChange={(event) =>
                update({ snapshot: event.target.value, operation: undefined })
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
          <p className="text-sm text-muted-foreground">
            Artemis{' '}
            <a
              className="underline"
              href={`${snapshot.provenance.repositoryUrl}/commit/${snapshot.provenance.artemisCommit}`}
            >
              {snapshot.provenance.artemisCommit.slice(0, 8)}
            </a>{' '}
            · {snapshot.provenance.analyzerVersion}
          </p>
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
                  operation: undefined,
                })}
                className="underline"
              >
                Show all modules
              </Link>
            </p>
          )}
          <SnapshotSummary
            snapshot={snapshot}
            scope={scope}
            module={module}
            onEvidence={() => update({ view: 'evidence' })}
          />
          <Tabs
            value={view}
            onValueChange={(view) =>
              update({
                view:
                  view === 'overview' && !search.operation ? undefined : view,
              })
            }
          >
            <TabsList className="flex h-auto flex-wrap">
              {views.map((view) => (
                <TabsTrigger key={view} value={view} className="h-auto">
                  {labels[view]}
                </TabsTrigger>
              ))}
            </TabsList>
            <TabsContent
              value="overview"
              className="grid grid-cols-[minmax(0,1fr)] gap-5"
            >
              {module?.inventory.state !== 'no-rest' && (
                <>
                  <Burndown
                    manifest={manifest}
                    repositoryUrl={snapshot.provenance.repositoryUrl}
                    commit={snapshot.provenance.artemisCommit}
                    moduleId={module?.id}
                    select={(snapshot) =>
                      update({ snapshot, operation: undefined })
                    }
                  />
                  <Backlog
                    key={module?.id ?? 'all'}
                    scope={scope}
                    onSelect={(operation) =>
                      update({ view: 'endpoints', operation })
                    }
                  />
                </>
              )}
              {module && <ModuleDetail module={module} snapshot={snapshot} />}
              <Overview snapshot={snapshot} scope={scope} module={module} />
              <Modules
                snapshot={snapshot}
                modules={scope.modules}
                onSelect={(module) => update({ module, operation: undefined })}
              />
              <Work
                key={module?.id ?? 'all'}
                scope={scope}
                snapshot={snapshot}
              />
            </TabsContent>
            <TabsContent value="analysis">
              <Analysis
                key={snapshot.provenance.artemisCommit + module?.id}
                scope={scope}
                snapshot={snapshot}
              />
            </TabsContent>
            <TabsContent value="modules" className="grid gap-6">
              {module && <ModuleDetail module={module} snapshot={snapshot} />}
              <Modules
                snapshot={snapshot}
                modules={scope.modules}
                onSelect={(module) => update({ module, operation: undefined })}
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
            <TabsContent value="endpoints">
              {module && <ModuleDetail module={module} snapshot={snapshot} />}
              <Endpoints
                key={module?.id ?? 'all'}
                scope={scope}
                snapshot={snapshot}
                operation={operation}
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
            <TabsContent value="next">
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
              uncertainty(c) === caller ||
              callSiteBucket(c) === caller,
          )
  return (
    <div className="grid gap-6">
      <Section
        title="Caller evidence"
        description="Callers are scoped by their target's server ownership. Caller area and wrapper implementation are retained independently. Only production REST calls contribute to call-site measurements."
      >
        <label className="flex items-center gap-3 text-sm">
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
            title="Unassigned callers"
            callers={scope.unscopedCallers}
            provenance={snapshot.provenance}
          />
        </Section>
      )}
    </div>
  )
}
