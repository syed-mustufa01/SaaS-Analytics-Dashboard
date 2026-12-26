import { Skeleton } from '@/components/ui/skeleton';

export const PageSkeleton = () => (
  <div role="status" aria-label="Loading" className="grid gap-6">
    <div className="grid gap-2">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-4 w-72 max-w-full" />
    </div>
    <Skeleton className="h-32" />
    <div className="grid gap-4 lg:grid-cols-2">
      <Skeleton className="h-72" />
      <Skeleton className="h-72" />
    </div>
  </div>
);
