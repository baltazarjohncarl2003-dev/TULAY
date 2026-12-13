export default function Loading() {
  return (
    <div role="status" aria-busy="true" className="flex w-full flex-1 flex-col gap-6">
      <div className="h-8 w-64 animate-pulse rounded-md bg-muted" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        <div className="h-40 animate-pulse rounded-md bg-muted" />
        <div className="h-40 animate-pulse rounded-md bg-muted" />
        <div className="h-40 animate-pulse rounded-md bg-muted" />
        <div className="h-40 animate-pulse rounded-md bg-muted" />
      </div>
      <p className="text-sm text-muted-foreground">Loading…</p>
    </div>
  );
}
