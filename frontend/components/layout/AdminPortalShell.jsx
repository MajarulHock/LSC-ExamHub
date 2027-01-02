// ============================================================
// LSC ExamHub - Unified Mobile-First Admin Portal Shell
// Shared across /admin, /branch-admin, and /super-admin
// ============================================================

'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  Users,
  ClipboardCheck,
  CreditCard,
  Building2,
  UserCog,
  BookOpen,
  HelpCircle,
  Activity,
  Award,
  ScanLine,
  Menu,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import AdminSidebar from './AdminSidebar';
import AdminHeader from './AdminHeader';

function getBottomNavForRole(role) {
  switch (role) {
    case 'BRANCH_ADMIN':
      return [
        { label: 'Home', href: '/branch-admin/dashboard', icon: LayoutDashboard },
        { label: 'Students', href: '/admin/students', icon: Users },
        { label: 'Exams', href: '/admin/exams', icon: ClipboardCheck },
        { label: 'Payments', href: '/admin/payments', icon: CreditCard },
      ];
    case 'SUPER_ADMIN':
      return [
        { label: 'Home', href: '/admin/dashboard', icon: LayoutDashboard },
        { label: 'Branches', href: '/super-admin/branches', icon: Building2 },
        { label: 'Payments', href: '/admin/payments', icon: CreditCard },
        { label: 'Users', href: '/admin/users', icon: UserCog },
      ];
    case 'TEACHER':
      return [
        { label: 'Home', href: '/admin/dashboard', icon: LayoutDashboard },
        { label: 'Courses', href: '/admin/courses', icon: BookOpen },
        { label: 'Questions', href: '/admin/questions', icon: HelpCircle },
        { label: 'Exams', href: '/admin/exams', icon: ClipboardCheck },
      ];
    case 'EXAM_CONTROLLER':
      return [
        { label: 'Home', href: '/admin/dashboard', icon: LayoutDashboard },
        { label: 'Live', href: '/admin/live-exams', icon: Activity },
        { label: 'Exams', href: '/admin/exams', icon: ClipboardCheck },
        { label: 'Results', href: '/admin/results', icon: Award },
      ];
    case 'BRANCH_STAFF':
      return [
        { label: 'Home', href: '/admin/dashboard', icon: LayoutDashboard },
        { label: 'Students', href: '/admin/students', icon: Users },
        { label: 'Exams', href: '/admin/exams', icon: ClipboardCheck },
        { label: 'OMR', href: '/admin/omr', icon: ScanLine },
      ];
    case 'ADMIN':
    default:
      return [
        { label: 'Home', href: '/admin/dashboard', icon: LayoutDashboard },
        { label: 'Students', href: '/admin/students', icon: Users },
        { label: 'Exams', href: '/admin/exams', icon: ClipboardCheck },
        { label: 'Payments', href: '/admin/payments', icon: CreditCard },
      ];
  }
}

export default function AdminPortalShell({ allowedRoles, children }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const mainScrollRef = useRef(null);
  const drawerId = 'admin-mobile-drawer';

  useEffect(() => {
    if (!loading) {
      if (!user) {
        router.push('/login');
      } else if (!allowedRoles.includes(user.role)) {
        if (user.role === 'STUDENT') {
          router.push('/student/dashboard');
        } else if (user.role === 'BRANCH_ADMIN') {
          router.push('/branch-admin/dashboard');
        } else {
          router.push('/admin/dashboard');
        }
      }
    }
  }, [user, loading, router, allowedRoles]);

  // Reset scroll cleanly inside the permanent <main> container instead of remounting it
  useEffect(() => {
    setMobileSidebarOpen(false);
    if (mainScrollRef.current) {
      mainScrollRef.current.scrollTop = 0;
    }
  }, [pathname]);

  // Escape key closes mobile drawer without backdrop shimmer
  useEffect(() => {
    if (!mobileSidebarOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setMobileSidebarOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileSidebarOpen]);

  const bottomNavItems = useMemo(() => getBottomNavForRole(user?.role), [user?.role]);

  if (loading) {
    return (
      <div className="min-h-[100dvh] bg-gray-100 flex items-center justify-center p-4">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 border-2 border-emerald-700 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs font-medium text-gray-500">Preparing portal workspace...</p>
        </div>
      </div>
    );
  }

  if (!user || !allowedRoles.includes(user.role)) {
    return null;
  }

  return (
    <div className="flex h-[100dvh] bg-gray-100 overflow-hidden admin-portal-shell">
      {/* Desktop Persistent Sidebar */}
      <div className="hidden md:flex flex-shrink-0">
        <AdminSidebar />
      </div>

      {/* Mobile Navigation Drawer (Zero backdrop-blur for 60fps mobile clarity) */}
      {mobileSidebarOpen && (
        <div
          id={drawerId}
          className="fixed inset-0 z-50 md:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Portal navigation menu"
        >
          <div
            className="fixed inset-0 bg-gray-950/65"
            onClick={() => setMobileSidebarOpen(false)}
          />
          <div className="relative flex-1 flex flex-col max-w-[85vw] sm:max-w-xs w-full bg-gray-900 z-10 overflow-y-auto overscroll-contain shadow-2xl">
            <div className="absolute top-2.5 right-2.5 z-20">
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileSidebarOpen(false)}
                className="w-11 h-11 inline-flex items-center justify-center rounded-xl text-gray-300 hover:text-white hover:bg-gray-800 active:bg-gray-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <AdminSidebar mobile onClose={() => setMobileSidebarOpen(false)} />
          </div>
        </div>
      )}

      {/* Main Content Workspace */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden relative">
        <AdminHeader
          onOpenMobileMenu={() => setMobileSidebarOpen(true)}
          mobileMenuOpen={mobileSidebarOpen}
          drawerId={drawerId}
        />

        <main
          ref={mainScrollRef}
          className="admin-portal-main flex-1 overflow-y-auto overflow-x-hidden min-w-0 px-3 pt-3.5 pb-24 sm:p-6 md:pb-8 lg:p-8 page-smooth-enter"
        >
          <div className="w-full max-w-[1600px] mx-auto min-w-0">{children}</div>
        </main>

        {/* Native-App Sticky Mobile Bottom Navigation Dock */}
        <nav
          aria-label="Quick portal navigation"
          className="admin-mobile-dock md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 border-t border-gray-200 shadow-[0_-4px_18px_rgba(15,23,42,0.08)]"
        >
          <div className="grid grid-cols-5 items-stretch gap-1 max-w-lg mx-auto">
            {bottomNavItems.map((item) => {
              const Icon = item.icon;
              const isActive =
                pathname === item.href ||
                (item.href !== '/admin/dashboard' &&
                  item.href !== '/branch-admin/dashboard' &&
                  pathname.startsWith(item.href));

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={false}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 min-h-[52px] rounded-xl text-[10px] font-bold transition-colors ${
                    isActive
                      ? 'text-emerald-800 bg-emerald-50/90'
                      : 'text-gray-500 hover:text-gray-900 active:bg-gray-100'
                  }`}
                >
                  <Icon
                    className={`w-[18px] h-[18px] ${
                      isActive ? 'text-emerald-700' : 'text-gray-500'
                    }`}
                  />
                  <span className="truncate max-w-full leading-tight">{item.label}</span>
                </Link>
              );
            })}

            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-expanded={mobileSidebarOpen}
              aria-controls={drawerId}
              className="flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 min-h-[52px] rounded-xl text-[10px] font-bold text-gray-600 hover:text-gray-900 active:bg-gray-100 transition-colors"
            >
              <Menu className="w-[18px] h-[18px] text-gray-600" />
              <span className="truncate max-w-full leading-tight">All Menus</span>
            </button>
          </div>
        </nav>
      </div>
    </div>
  );
}
