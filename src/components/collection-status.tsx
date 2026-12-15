import { useEffect, useState } from 'react'
import {
  collectionStatusSchema,
  type CollectionStatus,
} from '@/lib/collection-status'

export function CollectionStatusBanner() {
  const [status, setStatus] = useState<CollectionStatus>()
  useEffect(() => {
    const controller = new AbortController()
    void fetch(`${import.meta.env.BASE_URL}collection-status.json`, {
      signal: controller.signal,
      cache: 'no-cache',
    })
      .then(async (response) => {
        if (!response.ok) return
        const parsed = collectionStatusSchema.safeParse(await response.json())
        if (parsed.success) setStatus(parsed.data)
      })
      .catch(() => {
        /* Optional status must not stop either dashboard. */
      })
    return () => controller.abort()
  }, [])
  if (status?.dashboards.openapi.state !== 'failed') return null
  const revision = status.dashboards.openapi.publishedCommit?.slice(0, 8)
  return (
    <aside
      aria-label="Collection status"
      aria-live="polite"
      aria-atomic="true"
      className="mx-auto max-w-[1440px] m-4 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950"
    >
      <strong>OpenAPI collection failed.</strong> OpenAPI migration{' '}
      {revision
        ? `retains its last valid report (${revision})`
        : 'has no published data'}
      .{' '}
      <a className="underline" href={status.runUrl}>
        Check the collection log
      </a>
      .
    </aside>
  )
}
