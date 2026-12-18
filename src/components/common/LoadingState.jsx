export function Skeleton({ className = '' }) {
  return <div className={`skeleton ${className}`} aria-hidden="true" />
}

export function CardSkeleton() {
  return (
    <div className="card overflow-hidden" aria-hidden="true">
      <Skeleton className="h-44 w-full rounded-none" />
      <div className="space-y-3 p-5">
        <Skeleton className="h-5 w-3/4" />
        <Skeleton className="h-4 w-1/2" />
        <div className="flex gap-3 pt-2">
          <Skeleton className="h-4 w-16" />
          <Skeleton className="h-4 w-16" />
          <Skeleton className="h-4 w-16" />
        </div>
      </div>
    </div>
  )
}

export default function LoadingState({ variant = 'page', rows = 5, message = 'Loading…' }) {
  if (variant === 'cards') {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-label={message}>
        {Array.from({ length: rows }).map((_, index) => (
          <CardSkeleton key={index} />
        ))}
      </div>
    )
  }
  if (variant === 'table') {
    return (
      <div className="space-y-3 p-4" aria-label={message}>
        <Skeleton className="h-10 w-full" />
        {Array.from({ length: rows }).map((_, index) => (
          <Skeleton key={index} className="h-12 w-full" />
        ))}
      </div>
    )
  }
  return (
    <div className="flex min-h-[280px] flex-col items-center justify-center gap-3" role="status" aria-live="polite">
      <BrandLogo className="h-12 w-12" />
      <div className="relative h-10 w-10">
        <div className="absolute inset-0 rounded-full border-2 border-line" />
        <div className="absolute inset-0 animate-spin rounded-full border-2 border-transparent border-t-accent" />
      </div>
      <p className="text-sm text-muted">{message}</p>
    </div>
  )
}
import BrandLogo from './BrandLogo'

