import { Link } from '@tanstack/react-router'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  XAxis,
  YAxis,
} from 'recharts'
import { Button } from '@/components/ui/button'
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from '@/components/ui/chart'
import type { ModuleAssessment, Snapshot } from './model'
import { Evidence, Section } from './presentation'
import {
  coverageRows,
  productionRows,
  partitionWork,
  type ReportScope,
} from './summary'

const number = (value: number) => value.toLocaleString('en-US')
const count = (value: Snapshot['measurements']['uniqueOperations']) =>
  value.state === 'measured'
    ? `${number(value.value)}${value.completeness === 'incomplete-analysis' ? ' (partial)' : ''}`
    : value.state
const percentage = (value: Snapshot['measurements']['productionAdoption']) =>
  value.state === 'eligible'
    ? `${Math.round((value.numerator / value.denominator) * 100)}% (${number(value.numerator)}/${number(value.denominator)})`
    : value.state === 'incomplete-analysis'
      ? 'Cannot confirm full coverage'
      : value.state

export function SnapshotSummary({
  snapshot,
  scope,
  module,
  onEvidence,
}: {
  snapshot: Snapshot
  scope: ReportScope
  module?: ModuleAssessment
  onEvidence: () => void
}) {
  const measurements = module?.measurements ?? snapshot.measurements
  const partial = [
    measurements.uniqueOperations,
    ...productionRows(measurements).map((row) => row.measurement),
  ].some(
    (value) => value.state !== 'measured' || value.completeness !== 'complete',
  )
  const sharedIds = new Set(
    partitionWork(snapshot, scope.nextSteps).shared.map((step) => step.id),
  )
  const sharedWarning = scope.readiness.some((record) =>
    record.prerequisiteIds.some((id) => sharedIds.has(id)),
  )
  return (
    <section className="grid gap-2">
      <div>
        <h2 className="sr-only">Inventory and analysis coverage</h2>
      </div>
      <div className="grid grid-cols-2 divide-x rounded-lg border bg-card lg:grid-cols-4">
        {(
          [
            ['Unique operations', measurements.uniqueOperations, undefined],
            [
              'Generated production call sites',
              measurements.generatedCallSites,
              'generated',
            ],
            [
              'Manual production call sites',
              measurements.manualCallSites,
              'manual',
            ],
            [
              'Unresolved production call sites',
              measurements.unresolvedCallSites,
              'unresolved',
            ],
          ] as const
        ).map(([title, value, caller]) => (
          <Link
            to="/openapi"
            search={(previous) => ({
              ...previous,
              view: caller ? 'callers' : 'endpoints',
              usage: undefined,
              caller,
              operation: undefined,
            })}
            key={title}
            className="group flex flex-wrap items-center justify-between gap-1 px-3 py-2 hover:bg-muted focus-visible:outline-2"
          >
            <h3 className="text-xs text-muted-foreground group-hover:text-foreground">
              {title} <span aria-hidden="true">↗</span>
            </h3>
            <p className="text-base font-semibold tabular-nums">
              {value.state === 'measured' ? number(value.value) : value.state}
            </p>
          </Link>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        {scope.modules.length} module/area assessments ·{' '}
        {scope.generatedMethods.length} generated methods ·{' '}
        {partial
          ? 'Partial static observations. Runtime verification is separate.'
          : 'Static counts. See evidence for runtime verification.'}{' '}
        {scope.unscopedCallers.length > 0 ? (
          <Link
            className="font-medium underline underline-offset-4"
            to="/openapi"
            search={(previous) => ({
              ...previous,
              view: 'callers',
              caller: undefined,
              operation: undefined,
            })}
          >
            Shared uncertainty · {number(scope.unscopedCallers.length)}{' '}
            unassigned{' '}
            {scope.unscopedCallers.length === 1 ? 'record' : 'records'} outside
            these totals
          </Link>
        ) : (
          sharedWarning && 'Unresolved calls limit readiness.'
        )}{' '}
        <Button variant="link" className="h-auto p-0" onClick={onEvidence}>
          Analysis details
        </Button>
      </p>
    </section>
  )
}

const coverageConfig = {
  available: { label: 'Present / available', color: 'var(--chart-2)' },
  missing: { label: 'Missing', color: 'var(--color-remaining)' },
  ambiguous: { label: 'Ambiguous', color: 'var(--chart-3)' },
  unassessed: { label: 'Unassessed', color: 'var(--muted-foreground)' },
}
const callConfig = {
  generated: { label: 'Generated', color: 'var(--chart-2)' },
  manual: { label: 'Handwritten', color: 'var(--color-remaining)' },
  unresolved: { label: 'Unresolved', color: 'var(--muted-foreground)' },
}

export function Overview({
  snapshot,
  scope,
  module,
}: {
  snapshot: Snapshot
  scope: ReportScope
  module?: ModuleAssessment
}) {
  const measurements = module?.measurements ?? snapshot.measurements
  const coverage = coverageRows(scope)
  const calls = productionRows(measurements)
  const knownInventory = measurements.uniqueOperations.state === 'measured'
  const noRest = module?.inventory.state === 'no-rest'
  return (
    <div className="grid min-w-0 gap-6 md:grid-cols-2">
      <Section
        title="Operation coverage"
        description="Counts of known unique operations. Specification and generated transport are assessed separately."
      >
        {knownInventory && scope.operations.length > 0 ? (
          <>
            <ChartContainer
              config={coverageConfig}
              className="h-44 w-full aspect-auto"
              aria-hidden="true"
            >
              <BarChart
                data={coverage}
                layout="vertical"
                margin={{ left: 0, right: 12, top: 8, bottom: 8 }}
                accessibilityLayer={false}
              >
                <CartesianGrid horizontal={false} />
                <XAxis
                  type="number"
                  allowDecimals={false}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  dataKey="name"
                  type="category"
                  width={100}
                  tickLine={false}
                  axisLine={false}
                />
                <ChartTooltip content={<ChartTooltipContent />} />
                {Object.keys(coverageConfig).map((key) => (
                  <Bar
                    key={key}
                    dataKey={key}
                    stackId="coverage"
                    fill={`var(--color-${key})`}
                    isAnimationActive={false}
                  />
                ))}
              </BarChart>
            </ChartContainer>
            <div className="relative overflow-x-auto">
              <table className="w-full text-left text-xs tabular-nums">
                <caption className="sr-only">Operation coverage counts</caption>
                <thead>
                  <tr>
                    <th scope="col">Operations</th>
                    {Object.entries(coverageConfig).map(([key, value]) => (
                      <th key={key} scope="col" className="p-1 text-right">
                        <span
                          className="mr-1 inline-block h-2 w-2 rounded-sm"
                          style={{ backgroundColor: value.color }}
                        />
                        {value.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {coverage.map((row) => (
                    <tr key={row.name}>
                      <th scope="row" className="py-2 font-medium">
                        {row.name}
                      </th>
                      {(
                        Object.keys(
                          coverageConfig,
                        ) as (keyof typeof coverageConfig)[]
                      ).map((key) => (
                        <td key={key} className="p-1 text-right">
                          {number(row[key])}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-muted-foreground">
              {measurements.uniqueOperations.state === 'measured' &&
              measurements.uniqueOperations.completeness !== 'complete'
                ? 'Partial inventory; these counts are lower bounds. '
                : ''}
              Unassessed includes unknown or incomplete mappings.
            </p>
          </>
        ) : (
          <p className="text-sm">
            {noRest
              ? 'No owned REST operations in the evidenced scope. This area can still call other modules.'
              : 'Operation inventory is unavailable or unassessed; no coverage chart can be established.'}
          </p>
        )}
        <div className="grid gap-1 text-sm">
          <p>
            Specification coverage:{' '}
            {percentage(measurements.specificationCoverage)}
          </p>
          <p>
            Generated transport coverage:{' '}
            {percentage(measurements.generatedTransportCoverage)}
          </p>
        </div>
      </Section>
      <Section
        title="Detected production calls"
        description="Call-site counts, not operation counts or a runtime migration percentage. Wrapper implementations are excluded."
      >
        {!noRest &&
          calls.some((row) => row.value !== undefined && row.value > 0) && (
            <ChartContainer
              config={callConfig}
              className="h-44 w-full aspect-auto"
              aria-hidden="true"
            >
              <BarChart
                data={calls.filter((row) => row.value !== undefined)}
                layout="vertical"
                margin={{ left: 0, right: 42, top: 8, bottom: 8 }}
                accessibilityLayer={false}
              >
                <CartesianGrid horizontal={false} />
                <XAxis
                  type="number"
                  allowDecimals={false}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  dataKey="name"
                  type="category"
                  width={100}
                  tickLine={false}
                  axisLine={false}
                />
                <ChartTooltip
                  content={
                    <ChartTooltipContent
                      nameKey="key"
                      hideLabel
                      hideIndicator
                    />
                  }
                />
                <Bar dataKey="value" isAnimationActive={false}>
                  {calls
                    .filter((row) => row.value !== undefined)
                    .map((row) => (
                      <Cell
                        key={row.key}
                        fill={
                          callConfig[row.key as keyof typeof callConfig].color
                        }
                      />
                    ))}
                  <LabelList
                    dataKey="value"
                    position="right"
                    formatter={number}
                    fill="var(--foreground)"
                  />
                </Bar>
              </BarChart>
            </ChartContainer>
          )}
        {noRest ? (
          <p className="text-sm">
            No owned REST scope for this comparison. Calls from this client area
            may target other modules.
          </p>
        ) : (
          <dl className="grid grid-cols-3 gap-2 text-sm">
            {calls.map((row) => (
              <div key={row.key}>
                <dt className="text-muted-foreground">{row.name}</dt>
                <dd className="font-semibold tabular-nums">
                  {count(row.measurement)}
                </dd>
              </div>
            ))}
          </dl>
        )}
        {!noRest && calls.every((row) => row.value === 0) && (
          <p className="text-sm">
            No production calls were detected in this scope; this does not
            establish migration or server-only status.
          </p>
        )}
        <p className="text-sm">
          Production adoption: {percentage(measurements.productionAdoption)}
        </p>
        {scope.unscopedCallers.length > 0 && (
          <p className="text-xs text-muted-foreground">
            Unassigned calls remain shared uncertainty and are excluded from
            this module’s counts. See Callers.
          </p>
        )}
      </Section>
    </div>
  )
}

export function MeasurementDetails({
  snapshot,
  module,
}: {
  snapshot: Snapshot
  module?: ModuleAssessment
}) {
  const measurements = module?.measurements ?? snapshot.measurements
  return (
    <>
      <Section
        title="Percentage eligibility"
        description="The overview describes endpoints with matched calls. A claim about all web endpoints also requires complete ownership, caller and scope evidence."
      >
        <div className="grid gap-4 md:grid-cols-3">
          {[
            ['Specification coverage', measurements.specificationCoverage],
            [
              'Generated transport coverage',
              measurements.generatedTransportCoverage,
            ],
            ['Production adoption', measurements.productionAdoption],
          ].map(([title, raw]) => {
            const value = raw as Snapshot['measurements']['productionAdoption']
            return (
              <div
                key={String(title)}
                className="grid gap-2 rounded-md border p-3"
              >
                <h3 className="font-medium">{String(title)}</h3>
                <p>{percentage(value)}</p>
                <p className="text-sm">
                  {value.state === 'eligible' ? value.basis : value.reason}
                </p>
                <Evidence
                  provenance={snapshot.provenance}
                  locations={value.evidence}
                />
              </div>
            )
          })}
        </div>
      </Section>
      <Section
        title="Measurement evidence"
        description="Operation identities and production call sites are different units. Unavailable evidence is never a zero or success."
      >
        {[
          ['Unique operations', measurements.uniqueOperations, undefined],
          ['Generated production call sites', measurements.generatedCallSites],
          [
            'Manual production call sites',
            measurements.manualCallSites,
            'manual',
          ],
          [
            'Unresolved production call sites',
            measurements.unresolvedCallSites,
          ],
        ].map(([title, raw]) => {
          const value = raw as Snapshot['measurements']['uniqueOperations']
          return (
            <details key={String(title)}>
              <summary className="cursor-pointer text-sm">
                {String(title)}: {count(value)}
              </summary>
              <p className="py-2 text-sm">
                {value.state === 'measured' ? value.basis : value.reason}
              </p>
              <Evidence
                provenance={snapshot.provenance}
                locations={value.evidence}
              />
            </details>
          )
        })}
      </Section>
    </>
  )
}
