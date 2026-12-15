import { Link } from '@tanstack/react-router'
import { day, number } from '../migrations/format'
import { weeklyMovement, type Point } from './history'

export function Weekly({ points }: { points: Point[] }) {
  const rows = weeklyMovement(points)
  if (rows.length < 2) return null
  const max = Math.max(
    1,
    ...rows.flatMap((r) => [r.entered, r.generated + r.other]),
  )
  return (
    <details className="border-t px-4 py-3 text-sm sm:px-6">
      <summary className="cursor-pointer font-medium">
        Weekly changes · {rows.length} observed weeks
      </summary>
      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
        Each change belongs to the week it was observed. Weeks start on Monday
        UTC and may be partial. A returning endpoint can count again. Select a
        week to inspect its endpoints.
      </p>
      <div className="mt-3 flex flex-wrap gap-4 text-xs">
        <span>Added (+)</span>
        <span className="text-teal-800">Generated at exit (−)</span>
        <span>Other exits (−)</span>
      </div>
      <div className="mt-2 max-h-80 overflow-y-auto">
        {rows.reverse().map((w) => (
          <Link
            className="grid grid-cols-[3.5rem_minmax(0,1fr)_2.5rem] items-center gap-2 border-t py-2 text-xs tabular-nums hover:bg-muted sm:grid-cols-[4rem_minmax(0,1fr)_4rem]"
            key={w.time}
            to="/openapi"
            search={(p) => ({
              ...p,
              view: 'overview',
              operation: undefined,
              baseline: w.start.commit,
              snapshot: w.end.commit,
              days: undefined,
              metric: 'operations',
            })}
          >
            <span className="font-medium underline">
              {day(new Date(w.time).toISOString())}
            </span>
            <div className="grid gap-1">
              <div aria-hidden="true" className="flex items-center">
                <span className="flex w-1/2 justify-end border-r border-slate-400">
                  <span
                    className="h-2 bg-slate-400"
                    style={{ width: (w.other / max) * 100 + '%' }}
                  />
                  <span
                    className="h-2 bg-teal-700"
                    style={{ width: (w.generated / max) * 100 + '%' }}
                  />
                </span>
                <span
                  className="h-2 bg-blue-600"
                  style={{ width: (w.entered / max) * 50 + '%' }}
                />
              </div>
              <span className="text-muted-foreground">
                +{number(w.entered)} added ·{' '}
                <span className="text-teal-800">
                  −{number(w.generated)} generated
                </span>{' '}
                · −{number(w.other)} other
              </span>
            </div>
            <strong className="text-right">
              <span className="sr-only">Net change </span>
              {w.net > 0 ? '+' : ''}
              {number(w.net)}
            </strong>
          </Link>
        ))}
      </div>
    </details>
  )
}
