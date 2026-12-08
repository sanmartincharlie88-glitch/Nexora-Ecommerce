import { isRouteErrorResponse, Link, useRouteError } from 'react-router'
import { buttonClass } from '../ui/Button'

export function RouteError() {
  const error = useRouteError()
  const notFound = isRouteErrorResponse(error) && error.status === 404
  if (!notFound) console.error(error)
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <p className="text-sm font-semibold text-brand-600">{notFound ? '404' : 'Error'}</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">
        {notFound ? 'Page not found' : 'Something went wrong'}
      </h1>
      <p className="mt-3 max-w-md text-fg-muted">
        {notFound
          ? "The page you're looking for doesn't exist or has moved."
          : 'An unexpected error occurred. Reloading the page usually helps.'}
      </p>
      <div className="mt-8 flex gap-3">
        <Link to="/" className={buttonClass('primary')}>
          Back to the store
        </Link>
        {!notFound && (
          <button type="button" className={buttonClass('outline')} onClick={() => window.location.reload()}>
            Reload
          </button>
        )}
      </div>
    </div>
  )
}
