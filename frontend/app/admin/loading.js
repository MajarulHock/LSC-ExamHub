// ============================================================
// LSC ExamHub - Admin Portal Instant Page Transition Loader
// Next.js App Router Suspense fallback for zero-lag navigation
// ============================================================

export default function AdminLoading() {
  return (
    <div className="space-y-6 page-smooth-enter animate-pulse">
      {/* Page Header Skeleton */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-200 pb-4">
        <div className="space-y-2">
          <div className="h-7 w-48 bg-gray-200 rounded-lg" />
          <div className="h-3.5 w-72 bg-gray-100 rounded" />
        </div>
        <div className="flex items-center gap-2">
          <div className="h-8 w-24 bg-gray-200 rounded-lg" />
          <div className="h-8 w-28 bg-emerald-100/60 rounded-lg" />
        </div>
      </div>

      {/* Metrics Row Skeleton */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="p-4 bg-white rounded-xl border border-gray-200 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <div className="h-3 w-20 bg-gray-200 rounded" />
              <div className="w-8 h-8 rounded-lg bg-gray-100" />
            </div>
            <div className="h-6 w-16 bg-gray-300 rounded" />
            <div className="h-2.5 w-28 bg-gray-100 rounded" />
          </div>
        ))}
      </div>

      {/* Main Content Area Skeleton */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-xs p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="h-4 w-36 bg-gray-200 rounded" />
          <div className="h-8 w-64 bg-gray-100 rounded-lg" />
        </div>
        <div className="space-y-3 pt-2">
          {[1, 2, 3, 4, 5].map((row) => (
            <div key={row} className="h-12 bg-gray-50 rounded-xl border border-gray-100 flex items-center px-4 justify-between">
              <div className="h-3.5 w-40 bg-gray-200 rounded" />
              <div className="h-3.5 w-24 bg-gray-200 rounded" />
              <div className="h-3.5 w-20 bg-gray-100 rounded" />
              <div className="h-6 w-16 bg-gray-200 rounded-lg" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
