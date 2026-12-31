// ============================================================
// LSC ExamHub - Admin Portal Layout Shell (RBAC Protected)
// ============================================================

'use client';

import React, { useState, useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { X, ShieldAlert, Loader2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import AdminSidebar from '../../components/layout/AdminSidebar';
import AdminHeader from '../../components/layout/AdminHeader';

const ADMIN_ROLES = ['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'BRANCH_STAFF', 'EXAM_CONTROLLER', 'TEACHER'];

export default function AdminLayout({ children }) {
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const { user, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!loading) {
      if (!user) {
        router.push(`/login?redirect=${encodeURIComponent(pathname)}`);
      } else if (!ADMIN_ROLES.includes(user.role)) {
        // Students are redirected to student dashboard
        router.push('/student/dashboard');
      }
    }
  }, [user, loading, router, pathname]);

  // Loading state skeleton
  if (loading) {
    return (
      <div className="min-h-screen bg-gray-900 flex flex-col items-center justify-center text-white space-y-4">
        <Loader2 className="w-10 h-10 animate-spin text-emerald-500" />
        <p className="text-xs text-gray-400 font-medium tracking-wide uppercase">
          Verifying Institutional Administrative Access...
        </p>
      </div>
    );
  }

  // If unauthenticated or non-admin, render clean guard message while redirecting
  if (!user || !ADMIN_ROLES.includes(user.role)) {
    return (
      <div className="min-h-screen bg-gray-900 flex flex-col items-center justify-center text-white p-4 text-center">
        <ShieldAlert className="w-12 h-12 text-amber-500 mb-3" />
        <h2 className="text-xl font-bold">Access Restricted</h2>
        <p className="text-xs text-gray-400 mt-1 max-w-sm">
          Administrative privileges are required to view this portal. Redirecting you to the authorized area...
        </p>
      </div>
    );
  }

  return (
    <div className="flex h-[100dvh] bg-gray-100 overflow-hidden">
      {/* Desktop Sidebar */}
      <div className="hidden md:flex flex-shrink-0">
        <AdminSidebar />
      </div>

      {/* Mobile Drawer */}
      {mobileSidebarOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={() => setMobileSidebarOpen(false)}
          />
          <div className="relative flex-1 flex flex-col max-w-xs w-full bg-gray-900 z-10 overflow-y-auto overscroll-contain">
            <div className="absolute top-2 right-2 z-20">
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileSidebarOpen(false)}
                className="p-2 rounded-lg text-gray-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <AdminSidebar mobile onClose={() => setMobileSidebarOpen(false)} />
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <AdminHeader onOpenMobileMenu={() => setMobileSidebarOpen(true)} />
        <main key={pathname} className="flex-1 overflow-y-auto overflow-x-hidden min-w-0 p-3.5 sm:p-6 lg:p-8 page-smooth-enter">
          <div className="w-full max-w-[1600px] mx-auto min-w-0">{children}</div>
        </main>
      </div>
    </div>
  );
}

