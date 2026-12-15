import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { number } from '../migrations/format'
import { PagedList } from './presentation'
import type { compareCohort } from './history'

type Comparison = NonNullable<ReturnType<typeof compareCohort>>
const categories = [
  [
    'generated',
    'Generated use',
    'Handwritten use at the start, generated use with no handwritten match at the end. Static detection cannot prove exclusive use.',
  ],
  [
    'unconfirmed',
    'Lost evidence',
    'Still inventoried here, but neither handwritten nor generated use was established at the end.',
  ],
  [
    'absent',
    'Absent at end',
    'No matching server identity at the end. Inspect the starting operation for possible removal, rename or scan gaps.',
  ],
  [
    'transferred',
    'Left this scope',
    'Still inventoried elsewhere. Check for ownership changes.',
  ],
  [
    'regressed',
    'Handwritten after generated',
    'Previously observed generated use without a handwritten match. Inspect these possible regressions first.',
  ],
  [
    'added',
    'Other additions',
    'In the ending backlog without prior handwritten or generated evidence in this scope. Includes new routes, scope changes and newly detected use.',
  ],
  [
    'retained',
    'Still handwritten',
    'Handwritten at both ends, including routes that temporarily left the backlog.',
  ],
] as const

export function Cohort({
  comparison,
  ids,
}: {
  comparison: Comparison
  ids: string[]
}) {
  const { groups, samples } = comparison
  const [selected, setSelected] = useState<keyof typeof groups>('generated')
  const choices = categories.filter(([id]) => groups[id].length)
  const active = choices.find(([id]) => id === selected) ?? choices[0]
  if (!active) return null
  const [key, , description] = active
  const historical = key === 'absent' || key === 'transferred'
  const start = samples[0],
    end = samples.at(-1)!
  const outcomes = [
    ['retained', 'Still handwritten', 'bg-status-locked'],
    ['generated', 'Generated use', 'bg-chart-2'],
    ['unconfirmed', 'Lost evidence', 'bg-remaining'],
    ['transferred', 'Left scope', 'bg-chart-3'],
    ['absent', 'Absent at end', 'bg-muted-foreground'],
  ] as const
  const additions = groups.regressed.length + groups.added.length
  return (
    <div className="grid gap-3 border-t px-4 py-4 text-sm sm:px-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-semibold">
          What happened to the original backlog?
        </h3>
        <span className="font-mono text-xs text-muted-foreground">
          {start.commit.slice(0, 8)} → {end.commit.slice(0, 8)}
        </span>
      </div>
      {start.original > 0 && (
        <>
          <div
            aria-hidden="true"
            className="flex h-2.5 overflow-hidden rounded-full"
          >
            {outcomes.map(([id, , color]) => (
              <span
                key={id}
                className={color}
                style={{
                  width: (100 * groups[id].length) / start.original + '%',
                }}
              />
            ))}
          </div>
          <ul className="flex flex-wrap gap-x-5 gap-y-1 text-xs">
            {outcomes
              .filter(([id]) => groups[id].length)
              .map(([id, label, color]) => (
                <li className="flex items-center gap-1.5" key={id}>
                  <span className={'size-2 rounded-sm ' + color} />
                  {label} <strong>{number(groups[id].length)}</strong>
                </li>
              ))}
          </ul>
        </>
      )}
      <p>
        Of {number(start.original)} starting operations,{' '}
        <strong>
          {number(groups.retained.length)} still have handwritten calls
        </strong>
        . The ending backlog also includes {number(additions)} operations
        outside that starting set.
      </p>
      <details>
        <summary className="cursor-pointer font-medium underline underline-offset-4">
          Inspect operations by outcome
        </summary>
        <div
          role="group"
          aria-label="Operation outcomes"
          className="my-3 flex flex-wrap gap-2"
        >
          {choices.map(([id, label]) => (
            <button
              type="button"
              className="cursor-pointer rounded-md border px-3 py-1.5 aria-pressed:bg-primary aria-pressed:text-primary-foreground"
              aria-pressed={key === id}
              key={id}
              onClick={() => setSelected(id)}
            >
              {label} · {number(groups[id].length)}
            </button>
          ))}
        </div>
        <p className="mb-3 text-muted-foreground">{description}</p>
        <PagedList
          key={key}
          title="Cohort operations"
          items={groups[key].map((index) => ({ id: ids[index] }))}
          text={(o) => o.id}
        >
          {({ id }) => (
            <Link
              className="flex items-center justify-between gap-2 underline underline-offset-4"
              to="/openapi"
              search={(previous) => ({
                ...previous,
                view: 'endpoints',
                operation: id,
                snapshot: historical ? start.commit : end.commit,
              })}
            >
              <span className="font-mono text-xs">{id}</span>
              <span className="shrink-0">
                {historical ? 'At start' : 'At end'} ↗
              </span>
            </Link>
          )}
        </PagedList>
      </details>
    </div>
  )
}
