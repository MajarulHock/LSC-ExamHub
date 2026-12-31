// ============================================================
// LSC ExamHub - Student Portal Instant Page Transition Loader
// Next.js App Router Suspense fallback for zero-lag navigation
// ============================================================

export default function StudentLoading() {
  return (
    <div className="space-y-6 page-smooth-enter animate-pulse">
      {/* Page Header Skeleton */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-200 pb-4">
        <div className="space-y-2">
          <div className="h-7 w-48 bg-gray-200 rounded-lg" />
          <div className="h-3.5 w-64 bg-gray-100 rounded" />
        </div>
      </div>

      {/* Grid Content Skeleton */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {[1, 2, 3, 4, 5, 6].map((card) => (
          <div key={card} className="bg-white rounded-2xl border border-gray-200 p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <div className="h-4 w-20 bg-emerald-100 rounded-full" />
              <div className="h-3 w-16 bg-gray-100 rounded" />
            </div>
            <div className="h-5 w-40 bg-gray-200 rounded" />
            <div className="space-y-2">
              <div className="h-3 w-full bg-gray-100 rounded" />
              <div className="h-3 w-3/4 bg-gray-100 rounded" />
            </div>
            <div className="pt-2 flex items-center justify-between border-t border-gray-100">
              <div className="h-3 w-20 bg-gray-200 rounded" />
              <div className="h-7 w-20 bg-emerald-600/30 rounded-lg" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
