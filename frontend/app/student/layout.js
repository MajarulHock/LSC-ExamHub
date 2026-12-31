// ============================================================
// LSC ExamHub - Student Portal Layout Shell (Auth Guarded)
// ============================================================

'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { LayoutDashboard, BookOpen, ClipboardList, BarChart3, X, Loader2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import StudentSidebar from '../../components/layout/StudentSidebar';
import StudentHeader from '../../components/layout/StudentHeader';

export default function StudentLayout({ children }) {
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const { user, loading } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (typeof document !== 'undefined' && (document.fullscreenElement || document.webkitFullscreenElement)) {
      const exitFn = document.exitFullscreen || document.webkitExitFullscreen || document.mozCancelFullScreen;
      Promise.resolve(exitFn?.call(document)).catch(() => {});
    }
  }, [pathname]);

  useEffect(() => {
    if (!loading) {
      if (!user) {
        router.push(`/login?redirect=${encodeURIComponent(pathname)}`);
      } else if (user.role === 'BRANCH_ADMIN') {
        router.push('/branch-admin/dashboard');
      } else if (['SUPER_ADMIN', 'ADMIN', 'BRANCH_STAFF', 'EXAM_CONTROLLER', 'TEACHER'].includes(user.role)) {
        router.push('/admin/dashboard');
      }
    }
  }, [user, loading, router, pathname]);

  if (loading || (user && user.role !== 'STUDENT')) {
    return (
      <div className="min-h-screen bg-canvas flex flex-col items-center justify-center text-gray-700 space-y-4">
        <Loader2 className="w-10 h-10 animate-spin text-emerald-600" />
        <p className="text-xs text-gray-500 font-medium tracking-wide uppercase">
          Verifying Portal Session Authorization...
        </p>
      </div>
    );
  }

  if (!user || user.role !== 'STUDENT') {
    return null;
  }

  const mobileNavItems = [
    { label: 'Home', href: '/student/dashboard', icon: LayoutDashboard },
    { label: 'Courses', href: '/student/courses', icon: BookOpen },
    { label: 'Exams', href: '/student/exams', icon: ClipboardList },
    { label: 'Results', href: '/student/results', icon: BarChart3 },
  ];

  return (
    <div className="flex h-[100dvh] bg-canvas overflow-hidden">
      {/* Desktop Sidebar */}
      <div className="hidden md:flex flex-shrink-0">
        <StudentSidebar />
      </div>

      {/* Mobile Drawer */}
      {mobileSidebarOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setMobileSidebarOpen(false)}
          />
          <div className="relative flex-1 flex flex-col max-w-xs w-full bg-white z-10 overflow-y-auto">
            <div className="absolute top-2 right-2 z-20">
              <button
                onClick={() => setMobileSidebarOpen(false)}
                className="p-2 rounded-lg text-gray-400 hover:text-gray-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <StudentSidebar mobile onClose={() => setMobileSidebarOpen(false)} />
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <StudentHeader onOpenMobileMenu={() => setMobileSidebarOpen(true)} />
        <main key={pathname} className="flex-1 overflow-y-auto overflow-x-hidden min-w-0 p-3.5 sm:p-6 lg:p-8 pb-24 md:pb-8 page-smooth-enter">
          <div className="w-full max-w-[1600px] mx-auto min-w-0">{children}</div>
        </main>

        {/* Mobile Bottom Navigation Bar */}
        <nav aria-label="Student mobile navigation" className="md:hidden fixed bottom-0 left-0 right-0 h-16 bg-white border-t border-gray-200 flex items-center justify-around z-30 px-1.5">
          {mobileNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.label}
                href={item.href}
                prefetch={false}
                className={`flex flex-col items-center justify-center flex-1 min-w-0 px-0.5 py-1 text-[11px] font-medium ${
                  isActive ? 'text-emerald-700 font-bold' : 'text-gray-500 hover:text-gray-900'
                }`}
              >
                <Icon className={`w-5 h-5 mb-0.5 flex-shrink-0 ${isActive ? 'text-emerald-700' : 'text-gray-400'}`} />
                <span className="truncate max-w-full">{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
