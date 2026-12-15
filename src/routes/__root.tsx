import { CollectionStatusBanner } from '@/components/collection-status'
import { Close as PopoverClose } from '@radix-ui/react-popover'
import { Outlet, Link, useRouterState } from '@tanstack/react-router'
import { Button } from '@/components/ui/button'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { Activity, ChevronDown } from 'lucide-react'
import { Toaster } from '@/components/ui/sonner'

export function RootLayout() {
  const currentPath = useRouterState().location.pathname
  const archived = ['/ui', '/decoratorless', '/dto-usage'].includes(currentPath)
  return (
    <div
      className={`min-h-screen text-foreground ${archived ? 'bg-background' : 'bg-slate-50'}`}
    >
      <a
        href="#main-content"
        onClick={(event) => {
          // Preserve hash-router state when moving focus to the page content.
          event.preventDefault()
          document.getElementById('main-content')?.focus()
        }}
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:bg-white focus:p-3"
      >
        Skip to content
      </a>
      <header className="border-b bg-card px-4 sm:px-8">
        <div className="mx-auto max-w-[1360px] flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
          <Link to="/openapi" className="flex items-center gap-3">
            <span className="rounded-lg bg-blue-800 p-2 text-white">
              <Activity size={22} />
            </span>
            <span>
              <span className="block font-bold tracking-tight">
                Artemis CodeStats
              </span>
              <span className="block text-xs text-muted-foreground">
                Code migration reports
              </span>
            </span>
          </Link>
          <nav
            aria-label="Main navigation"
            className="flex flex-wrap gap-1 text-sm max-sm:-ml-2"
          >
            <Link
              to="/openapi"
              aria-current={currentPath === '/openapi' ? 'page' : undefined}
              className={`rounded-md px-3 py-2 font-medium ${currentPath === '/openapi' ? 'bg-blue-50 text-blue-900' : 'text-muted-foreground'}`}
            >
              OpenAPI migration
            </Link>
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  variant="ghost"
                  className={
                    archived
                      ? 'bg-blue-50 text-blue-900'
                      : 'text-muted-foreground'
                  }
                >
                  Archived migrations <ChevronDown aria-hidden="true" />
                </Button>
              </PopoverTrigger>
              <PopoverContent
                align="end"
                className="w-60 p-2"
                aria-label="Archived migrations"
              >
                <PopoverClose asChild>
                  <Link
                    to="/ui"
                    aria-current={currentPath === '/ui' ? 'page' : undefined}
                    className="block rounded px-3 py-2 hover:bg-accent"
                  >
                    UI modernization
                  </Link>
                </PopoverClose>
                <PopoverClose asChild>
                  <Link
                    to="/decoratorless"
                    aria-current={
                      currentPath === '/decoratorless' ? 'page' : undefined
                    }
                    className="block rounded px-3 py-2 hover:bg-accent"
                  >
                    Signals / decoratorless APIs
                  </Link>
                </PopoverClose>
                <PopoverClose asChild>
                  <Link
                    to="/dto-usage"
                    aria-current={
                      currentPath === '/dto-usage' ? 'page' : undefined
                    }
                    className="block rounded px-3 py-2 hover:bg-accent"
                  >
                    DTO usage
                  </Link>
                </PopoverClose>
              </PopoverContent>
            </Popover>
          </nav>
        </div>
      </header>
      {archived && (
        <aside
          id={currentPath === '/ui' ? undefined : 'main-content'}
          tabIndex={-1}
          className="mx-auto max-w-[1440px] m-4 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950"
        >
          <strong>Archived.</strong> This report is no longer refreshed by the
          scheduled workflow.{' '}
          <Link className="underline" to="/openapi">
            Return to OpenAPI migration
          </Link>
          .
        </aside>
      )}
      {!archived && <CollectionStatusBanner />}
      <Outlet />
      <Toaster />
      <footer className="border-t bg-card px-6 py-6 text-xs text-muted-foreground">
        <div className="mx-auto max-w-[1440px] flex flex-wrap justify-between gap-3">
          <span>Artemis CodeStats</span>
          <a
            className="underline underline-offset-4"
            href="https://github.com/ls1intum/Artemis-CodeStats"
          >
            Source ↗
          </a>
        </div>
      </footer>
    </div>
  )
}
