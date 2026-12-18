export default function Loading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Memuat halaman">
      <div className="space-y-2">
        <div className="h-8 w-56 animate-pulse rounded-lg bg-line" />
        <div className="h-4 w-80 max-w-full animate-pulse rounded bg-line" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="card space-y-3">
            <div className="h-4 w-24 animate-pulse rounded bg-line" />
            <div className="h-8 w-16 animate-pulse rounded bg-line" />
          </div>
        ))}
      </div>
      <div className="card h-64 animate-pulse !p-0" />
    </div>
  );
}
