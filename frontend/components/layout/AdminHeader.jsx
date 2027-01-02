// ============================================================
// LSC ExamHub - Admin Header
// ============================================================

'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Menu,
  ShieldCheck,
  Bell,
  Search,
  ExternalLink,
  Building2,
  X,
  ArrowRight,
  ClipboardCheck,
  BookOpen,
  Users,
  HelpCircle,
  Activity,
  Award,
  ScanLine,
  CreditCard,
  Settings,
  RefreshCw,
  FileText,
  Target,
  UserCheck,
  UserCog,
  ShieldAlert,
  Newspaper,
  BarChart3,
  Mail,
  Ticket,
  Clock,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import Badge from '../ui/Badge';

const SEARCHABLE_MODULES = [
  { name: 'All Examinations & Scheduling', href: '/admin/exams', category: 'Exams', icon: ClipboardCheck, keywords: 'test exam create schedule test schedule question' },
  { name: 'Question Bank Repository', href: '/admin/questions', category: 'Exams', icon: HelpCircle, keywords: 'questions mcq subjective bank question papers' },
  { name: 'Live Exam Monitor & Proctoring', href: '/admin/live-exams', category: 'Monitoring', icon: Activity, keywords: 'live active proctoring cheat monitor violation' },
  { name: 'OMR Sheet Generation & Scanner', href: '/admin/omr', category: 'OMR', icon: ScanLine, keywords: 'omr print bubble sheet scanner barcode grading' },
  { name: 'Results & Student Performance', href: '/admin/results', category: 'Results', icon: Award, keywords: 'results score grade marks ranking pass fail' },
  { name: 'Retake Approvals & Requests', href: '/admin/retakes', category: 'Exams', icon: RefreshCw, keywords: 'retake re-exam reset attempts approval' },
  { name: 'Courses & Curriculum Batches', href: '/admin/courses', category: 'Academic', icon: BookOpen, keywords: 'courses batches syllabus curriculum' },
  { name: 'Batches & Class Timings', href: '/admin/batches', category: 'Academic', icon: Clock, keywords: 'batch timing schedule class shift branch morning evening' },
  { name: 'Student Directory & Admissions', href: '/admin/students', category: 'Students', icon: Users, keywords: 'students admission enrollment candidates verification' },
  { name: 'Student Payments & Fees', href: '/admin/payments', category: 'Finance', icon: CreditCard, keywords: 'payments fee transactions invoice verify receipt' },
  { name: 'Course Coupons & Discounts', href: '/admin/coupons', category: 'Finance', icon: Ticket, keywords: 'coupons discount promo code course percentage fixed offer' },
  { name: 'Subscription Plans & Pricing', href: '/admin/plans', category: 'Finance', icon: CreditCard, keywords: 'plans subscription pricing packages pricing' },
  { name: 'Academic Targets & Milestones', href: '/admin/curriculum', category: 'Academic', icon: Target, keywords: 'targets academic milestone subjects chapters' },
  { name: 'Study Materials & Documents', href: '/admin/materials', category: 'Academic', icon: FileText, keywords: 'materials notes pdf books download content' },
  { name: 'Exam Controller Allocations', href: '/admin/assignments', category: 'Staff', icon: UserCheck, keywords: 'assignments allocation supervisors controllers' },
  { name: 'Staff & Faculty Management', href: '/admin/users', category: 'Users', icon: UserCog, keywords: 'users teachers staff faculty permissions rbac' },
  { name: 'Audit Logs & Security Events', href: '/admin/audit-logs', category: 'System', icon: ShieldAlert, keywords: 'audit logs security actions history compliance' },
  { name: 'System Settings & Config', href: '/admin/settings', category: 'System', icon: Settings, keywords: 'settings config preferences options parameters' },
  { name: 'Notice Board & Announcements', href: '/admin/posts', category: 'Communication', icon: Newspaper, keywords: 'posts notices announcements news updates' },
  { name: 'Customer Contact Inquiries', href: '/admin/inquiries', category: 'Communication', icon: Mail, keywords: 'contact inquiry message support lead email' },
  { name: 'Branch Performance Reports', href: '/admin/reports', category: 'Reports', icon: BarChart3, keywords: 'reports analytics statistics metrics performance' },
  { name: 'Organization Branches & Centers', href: '/super-admin/branches', category: 'Organization', icon: Building2, keywords: 'branches franchise centers institute locations' },
];

export default function AdminHeader({ onOpenMobileMenu, mobileMenuOpen = false, drawerId = 'admin-mobile-drawer' }) {
  const { user } = useAuth();
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState('');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const searchContainerRef = useRef(null);
  const searchInputRef = useRef(null);

  const filteredItems = searchQuery.trim()
    ? SEARCHABLE_MODULES.filter((item) => {
        const q = searchQuery.toLowerCase().trim();
        return (
          item.name.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q) ||
          item.keywords.toLowerCase().includes(q) ||
          item.href.toLowerCase().includes(q)
        );
      })
    : [];

  useEffect(() => {
    function handleClickOutside(e) {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target)) {
        setIsDropdownOpen(false);
      }
    }
    function handleKeyDown(e) {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        setIsDropdownOpen(true);
      }
      if (e.key === 'Escape') {
        setIsDropdownOpen(false);
        searchInputRef.current?.blur();
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const handleSelectResult = (href) => {
    setIsDropdownOpen(false);
    setSearchQuery('');
    router.push(href);
  };

  return (
    <header className="h-14 md:h-16 bg-white border-b border-gray-200 px-2.5 sm:px-6 flex items-center justify-between gap-2 sm:gap-4 z-30 shadow-xs min-w-0 max-w-full flex-shrink-0">
      <div className="flex items-center gap-1.5 sm:gap-4 flex-1 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-expanded={mobileMenuOpen}
          aria-controls={drawerId}
          className="md:hidden w-11 h-11 inline-flex items-center justify-center rounded-xl text-gray-600 hover:bg-gray-100 active:bg-gray-200 flex-shrink-0"
          aria-label="Open mobile navigation menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        {/* Universal Dynamic Search */}
        <div ref={searchContainerRef} className="relative flex-1 max-w-md min-w-0">
          <div className="relative min-w-0">
            <div className="absolute inset-y-0 left-0 pl-2.5 sm:pl-3 flex items-center pointer-events-none text-gray-400">
              <Search className="w-4 h-4" />
            </div>
            <input
              ref={searchInputRef}
              type="text"
              placeholder="Search modules..."
              value={searchQuery}
              onFocus={() => setIsDropdownOpen(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setIsDropdownOpen(true);
              }}
              className="w-full min-w-0 pl-8 sm:pl-9 pr-9 sm:pr-12 py-1.5 min-h-[40px] md:min-h-[34px] text-base md:text-xs bg-gray-50 border border-gray-200 rounded-xl md:rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-600 focus:bg-white transition-colors shadow-2xs"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  searchInputRef.current?.focus();
                }}
                className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-400 hover:text-gray-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            ) : (
              <div className="absolute inset-y-0 right-0 pr-2.5 hidden sm:flex items-center pointer-events-none">
                <kbd className="text-[10px] font-mono font-medium text-gray-400 bg-gray-100 px-1.5 py-0.5 rounded border border-gray-200">
                  Ctrl K
                </kbd>
              </div>
            )}
          </div>

          {/* Dynamic Search Results Dropdown */}
          {isDropdownOpen && searchQuery.trim() && (
            <div className="absolute left-0 right-0 top-full mt-1.5 bg-white border border-gray-200 rounded-xl shadow-xl max-h-80 overflow-y-auto z-50 p-2 space-y-1 animate-fade-in">
              <div className="px-2 py-1 text-[10px] font-bold text-gray-400 uppercase tracking-wider flex items-center justify-between border-b border-gray-100">
                <span>Matching Navigation & Modules ({filteredItems.length})</span>
                <span className="text-[9px] text-gray-400 font-normal">Press ESC to dismiss</span>
              </div>

              {filteredItems.length === 0 ? (
                <div className="p-4 text-center text-xs text-gray-500">
                  No modules or menus matching &ldquo;{searchQuery}&rdquo;
                </div>
              ) : (
                filteredItems.map((item) => {
                  const ItemIcon = item.icon;
                  return (
                    <button
                      key={item.href}
                      type="button"
                      onClick={() => handleSelectResult(item.href)}
                      className="w-full text-left flex items-center justify-between p-2 rounded-lg hover:bg-emerald-50/70 hover:border-emerald-200 border border-transparent transition group"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-7 h-7 rounded-lg bg-gray-100 group-hover:bg-emerald-100 text-gray-600 group-hover:text-emerald-800 flex items-center justify-center flex-shrink-0 transition">
                          <ItemIcon className="w-3.5 h-3.5" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-gray-900 group-hover:text-emerald-950 truncate">
                            {item.name}
                          </p>
                          <p className="text-[10px] text-gray-400 font-mono truncate">{item.href}</p>
                        </div>
                      </div>

                      <span className="text-[10px] font-semibold bg-gray-100 text-gray-600 group-hover:bg-emerald-100 group-hover:text-emerald-800 px-2 py-0.5 rounded-full flex-shrink-0 ml-2">
                        {item.category}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-3 flex-shrink-0">
        {/* Compact Mobile Branch / HQ Indicator */}
        {user?.branch ? (
          <div className="flex items-center gap-1 px-2 sm:px-3 py-1 bg-emerald-50 border border-emerald-300 rounded-lg text-emerald-900 text-[10px] sm:text-xs font-bold tracking-wide shadow-2xs max-w-[96px] sm:max-w-[200px] lg:max-w-none">
            <Building2 className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-emerald-700 flex-shrink-0" />
            <span className="truncate">{user.branch.name.toUpperCase()}</span>
          </div>
        ) : user?.role === 'SUPER_ADMIN' ? (
          <div className="flex items-center gap-1 px-2 sm:px-3 py-1 bg-purple-50 border border-purple-200 rounded-lg text-purple-900 text-[10px] sm:text-xs font-bold tracking-wide">
            <Building2 className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-purple-600 flex-shrink-0" />
            <span className="hidden sm:inline">ORGANIZATION HQ (GLOBAL)</span>
            <span className="sm:hidden">HQ</span>
          </div>
        ) : null}

        <Badge variant="purple" size="sm" className="hidden sm:inline-flex">
          <ShieldCheck className="w-3.5 h-3.5 mr-1 text-purple-600 inline" />
          {user?.role?.replace('_', ' ') || 'STAFF'}
        </Badge>

        <Link
          href="/"
          target="_blank"
          className="text-xs font-medium text-gray-600 hover:text-emerald-700 hidden lg:flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-200 hover:bg-gray-50"
        >
          <span>View Public Site</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </Link>

        {/* Admin Avatar */}
        <div
          data-testid="admin-header-avatar"
          className="w-8 h-8 rounded-full bg-gray-900 text-emerald-400 font-bold text-xs flex items-center justify-center border border-gray-700 flex-shrink-0"
        >
          {user?.name ? user.name.charAt(0).toUpperCase() : 'A'}
        </div>
      </div>
    </header>
  );
}
