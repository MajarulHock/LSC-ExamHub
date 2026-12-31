// ============================================================
// LSC ExamHub - Branch Admin Layout Shell
// Accessible to BRANCH_ADMIN and SUPER_ADMIN
// ============================================================

'use client';

import React, { useState, useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { X, ShieldAlert, Loader2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import AdminSidebar from '../../components/layout/AdminSidebar';
import AdminHeader from '../../components/layout/AdminHeader';

export default function BranchAdminLayout({ children }) {
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const { user, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!loading) {
      if (!user) {
        router.push(`/login?redirect=${encodeURIComponent(pathname)}`);
      } else if (!['BRANCH_ADMIN', 'SUPER_ADMIN'].includes(user.role)) {
        router.push(user.role === 'STUDENT' ? '/student/dashboard' : '/admin/dashboard');
      }
    }
  }, [user, loading, router, pathname]);

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-900 flex flex-col items-center justify-center text-white space-y-4">
        <Loader2 className="w-10 h-10 animate-spin text-emerald-500" />
        <p className="text-xs text-gray-400 font-medium tracking-wide uppercase">
          Verifying Branch Administrative Credentials...
        </p>
      </div>
    );
  }

  if (!user || !['BRANCH_ADMIN', 'SUPER_ADMIN'].includes(user.role)) {
    return (
      <div className="min-h-screen bg-gray-900 flex flex-col items-center justify-center text-white p-4 text-center">
        <ShieldAlert className="w-12 h-12 text-amber-500 mb-3" />
        <h2 className="text-xl font-bold">Branch Access Restricted</h2>
        <p className="text-xs text-gray-400 mt-1 max-w-sm">
          You must be assigned as a Branch Administrator to manage this branch portal.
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
