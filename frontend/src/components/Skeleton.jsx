export function CardSkeleton({ count = 4 }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="card p-5 animate-pulse">
          <div className="h-3.5 w-24 rounded bg-slate-200 mb-3" />
          <div className="h-7 w-20 rounded bg-slate-200 mb-2" />
          <div className="h-3 w-32 rounded bg-slate-100" />
        </div>
      ))}
    </div>
  );
}

export function TableSkeleton({ rows = 6 }) {
  return (
    <div className="card overflow-hidden animate-pulse">
      <div className="h-12 border-b border-[#E2E8F0] bg-slate-50 px-4" />
      <div className="divide-y divide-[#E2E8F0]">
        {Array.from({ length: rows }).map((_, idx) => (
          <div key={idx} className="flex items-center justify-between px-4 py-4">
            <div className="h-4 w-1/3 rounded bg-slate-200" />
            <div className="h-4 w-1/4 rounded bg-slate-100" />
            <div className="h-6 w-16 rounded-full bg-slate-200" />
          </div>
        ))}
      </div>
    </div>
  );
}
