// ============================================================
// LSC ExamHub - Admin Sidebar Navigation
// ============================================================

'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  Users,
  UserCheck,
  BookOpen,
  FileText,
  HelpCircle,
  ClipboardCheck,
  Activity,
  Award,
  RefreshCw,
  CreditCard,
  ScanLine,
  FileSpreadsheet,
  ShieldAlert,
  Settings,
  LogOut,
  UserCog,
  Target,
  Building2,
  Newspaper,
  BarChart3,
  Search,
  X,
  Video,
  Mail,
  Ticket,
  Clock,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export default function AdminSidebar({ mobile = false, onClose }) {
  const pathname = usePathname();
  const { logout, user } = useAuth();
  const [menuSearch, setMenuSearch] = useState('');

  const isSuperAdmin = user?.role === 'SUPER_ADMIN';
  const isBranchAdmin = user?.role === 'BRANCH_ADMIN';

  let navSections = [];

  if (isBranchAdmin) {
    navSections = [
      {
        title: null,
        items: [
          { name: 'Branch Dashboard', href: '/branch-admin/dashboard', icon: LayoutDashboard },
        ],
      },
      {
        title: 'BRANCH USERS',
        items: [
          { name: 'All Branch Users & Roles', href: '/admin/users', icon: UserCog },
          { name: 'Branch Students', href: '/admin/students', icon: Users },
          { name: 'Faculty & Teachers', href: '/admin/users?role=TEACHER', icon: UserCheck },
          { name: 'Exam Controllers', href: '/admin/users?role=EXAM_CONTROLLER', icon: Award },
          { name: 'Branch Staff', href: '/admin/users?role=BRANCH_STAFF', icon: UserCog },
          { name: 'Staff & Exam Assignments', href: '/admin/assignments', icon: ClipboardCheck },
        ],
      },
      {
        title: 'ACADEMIC & LMS',
        items: [
          { name: 'Branch Courses', href: '/branch-admin/courses', icon: BookOpen },
          { name: 'Batches & Timings', href: '/admin/batches', icon: Clock },
          { name: 'Academic Targets', href: '/admin/curriculum', icon: Target },
          { name: 'Study Materials', href: '/admin/materials', icon: FileText },
          { name: 'Online Classes', href: '/admin/online-classes', icon: Video },
        ],
      },
      {
        title: 'EXAMINATION SYSTEM',
        items: [
          { name: 'Question Bank', href: '/admin/questions', icon: HelpCircle },
          { name: 'Branch Exams', href: '/admin/exams', icon: ClipboardCheck },
          { name: 'Live Exam Monitor', href: '/admin/live-exams', icon: Activity },
          { name: 'Results & Grading', href: '/admin/results', icon: Award },
          { name: 'Retake Requests', href: '/admin/retakes', icon: RefreshCw },
          { name: 'OMR Processing', href: '/admin/omr', icon: ScanLine },
        ],
      },
      {
        title: 'PAYMENTS & PLANS',
        items: [
          { name: 'Student Payments', href: '/admin/payments', icon: CreditCard },
          { name: 'Subscription Plans', href: '/admin/plans', icon: CreditCard },
          { name: 'Course Coupons', href: '/admin/coupons', icon: Ticket },
        ],
      },
      {
        title: 'COMMUNICATION & REPORTS',
        items: [
          { name: 'Posts & Notices', href: '/admin/posts', icon: Newspaper },
          { name: 'Branch Reports', href: '/admin/reports', icon: BarChart3 },
          { name: 'Branch Settings', href: '/admin/branch-settings', icon: Settings },
        ],
      },
    ];
  } else {
    navSections = [
      {
        title: null,
        items: [
          { name: 'Dashboard', href: '/admin/dashboard', icon: LayoutDashboard },
        ],
      },
      ...(isSuperAdmin
        ? [
            {
              title: 'ORGANIZATION & BRANCHES',
              items: [
                { name: 'Branches & Admins', href: '/super-admin/branches', icon: Building2 },
                { name: 'Branch Reports', href: '/admin/reports', icon: BarChart3 },
                { name: 'Global Announcements', href: '/admin/posts', icon: Newspaper },
              ],
            },
          ]
        : []),
      {
        title: 'STUDENTS & ADMISSION',
        items: [
          { name: 'All Students', href: '/admin/students', icon: Users },
        ],
      },
      {
        title: 'ACADEMIC & LMS',
        items: [
          ...(user?.role !== 'EXAM_CONTROLLER'
            ? [
                { name: 'Course Management', href: '/admin/courses', icon: BookOpen },
                { name: 'Batches & Timings', href: '/admin/batches', icon: Clock },
                { name: 'Academic Targets', href: '/admin/curriculum', icon: Target },
              ]
            : []),
          { name: 'Study Materials', href: '/admin/materials', icon: FileText },
          { name: 'Online Classes', href: '/admin/online-classes', icon: Video },
        ],
      },
      {
        title: 'EXAMINATION SYSTEM',
        items: [
          { name: 'Question Bank', href: '/admin/questions', icon: HelpCircle },
          { name: 'All Exams', href: '/admin/exams', icon: ClipboardCheck },
          { name: 'Live Exam Monitor', href: '/admin/live-exams', icon: Activity },
          { name: 'Results & Grading', href: '/admin/results', icon: Award },
          { name: 'Retake Requests', href: '/admin/retakes', icon: RefreshCw },
        ],
      },
      ...(['SUPER_ADMIN', 'ADMIN'].includes(user?.role)
        ? [
            {
              title: 'FINANCIAL CONTROL',
              items: [
                { name: 'Subscription Plans', href: '/admin/plans', icon: CreditCard },
                { name: 'Course Coupons', href: '/admin/coupons', icon: Ticket },
                { name: 'Payment Verifications', href: '/admin/payments', icon: CreditCard },
              ],
            },
            {
              title: 'OMR PROCESSING',
              items: [
                { name: 'OMR Suite', href: '/admin/omr', icon: ScanLine },
              ],
            },
            {
              title: 'USER & ACCESS CONTROL',
              items: [
                { name: 'User Management', href: '/admin/users', icon: UserCog },
                { name: 'Staff Assignments', href: '/admin/assignments', icon: UserCheck },
              ],
            },
            {
              title: 'SYSTEM & SECURITY',
              items: [
                { name: 'Contact Inquiries', href: '/admin/inquiries', icon: Mail },
                { name: 'Audit Logs', href: '/admin/audit-logs', icon: ShieldAlert },
                { name: 'System Settings', href: '/admin/settings', icon: Settings },
              ],
            },
          ]
        : []),
    ];
  }

  const filteredNavSections = menuSearch.trim()
    ? navSections
        .map((sec) => ({
          ...sec,
          items: sec.items.filter(
            (item) =>
              item.name.toLowerCase().includes(menuSearch.toLowerCase().trim()) ||
              (sec.title && sec.title.toLowerCase().includes(menuSearch.toLowerCase().trim()))
          ),
        }))
        .filter((sec) => sec.items.length > 0)
    : navSections;

  return (
    <aside className={`bg-gray-900 text-gray-300 border-r border-gray-800 flex flex-col h-full ${mobile ? 'w-full' : 'w-64'}`}>
      {/* Brand Header with Branch prominence */}
      <div className={`h-16 flex items-center gap-3 px-4 border-b border-gray-800 flex-shrink-0 bg-gray-950 ${mobile ? 'pr-14' : ''}`}>
        <div className="w-8 h-8 relative flex-shrink-0 bg-white rounded p-0.5">
          <Image src="/logo/logo.png" alt="LSC Logo" width={32} height={32} className="object-contain" priority />
        </div>
        <div className="overflow-hidden min-w-0">
          <span className="font-extrabold text-sm text-white tracking-tight block truncate">
            LEARN STUDY CENTER
          </span>
          <span className="text-[10px] text-emerald-400 font-bold tracking-wider uppercase block truncate">
            {user?.branch?.name ? user.branch.name.toUpperCase() : (user?.role?.replace('_', ' ') || 'ADMINISTRATION')}
          </span>
        </div>
      </div>

      {/* Menu Search Bar */}
      <div className="px-3 pt-3 pb-1.5 flex-shrink-0">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search menu..."
            value={menuSearch}
            onChange={(e) => setMenuSearch(e.target.value)}
            className="w-full pl-8 pr-8 py-2 md:py-1.5 text-base md:text-xs bg-gray-800 text-gray-200 border border-gray-700/60 rounded-lg placeholder-gray-500 focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:bg-gray-800/90"
          />
          {menuSearch && (
            <button
              type="button"
              onClick={() => setMenuSearch('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-white"
              title="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Navigation Links */}
      <div className="flex-1 overflow-y-auto px-3 py-3 space-y-5">
        {filteredNavSections.length === 0 ? (
          <div className="p-4 text-center text-xs text-gray-500">
            No menu items matching &ldquo;{menuSearch}&rdquo;
          </div>
        ) : (
          filteredNavSections.map((sec, idx) => (
            <div key={idx}>
              {sec.title && (
                <p className="px-3 text-[10px] font-bold text-gray-500 tracking-wider uppercase mb-1.5">
                  {sec.title}
                </p>
              )}
              <ul className="space-y-1">
                {sec.items.map((item) => {
                  const Icon = item.icon;
                  const [itemBasePath, itemQuery] = item.href.split('?');
                  const currentRoleQuery = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('role') : null;
                  const itemRoleParam = itemQuery ? new URLSearchParams(itemQuery).get('role') : null;
                  const isActive = itemRoleParam
                    ? pathname === itemBasePath && currentRoleQuery === itemRoleParam
                    : pathname === item.href || (item.href !== '/admin/dashboard' && !item.href.includes('?') && pathname.startsWith(item.href) && !currentRoleQuery);

                  return (
                    <li key={item.name}>
                      <Link
                        href={item.href}
                        prefetch={false}
                        onClick={onClose}
                        className={`flex items-center gap-3 px-3 rounded-lg transition-colors ${
                          mobile ? 'py-2.5 min-h-[44px] text-sm font-medium' : 'py-2 text-xs font-medium'
                        } ${
                          isActive
                            ? 'bg-emerald-700 text-white font-semibold shadow-sm'
                            : 'text-gray-400 hover:text-white hover:bg-gray-800/60'
                        }`}
                      >
                        <Icon className={`w-4 h-4 ${isActive ? 'text-white' : 'text-gray-400'}`} />
                        <span className="truncate">{item.name}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))
        )}
      </div>

      {/* Bottom Profile and Sign Out */}
      <div className="p-3 border-t border-gray-800 bg-gray-950 flex-shrink-0">
        {mobile && (
          <Link
            href="/"
            target="_blank"
            onClick={onClose}
            className="mb-2 flex items-center justify-center gap-2 w-full py-2 min-h-[40px] rounded-lg border border-gray-800 bg-gray-900 text-xs font-semibold text-gray-300 hover:text-white hover:bg-gray-800"
          >
            <span>Open Public Website</span>
          </Link>
        )}
        <div className="flex items-center justify-between gap-2 px-2 py-1">
          <div className="truncate min-w-0">
            <p className="text-xs font-semibold text-white truncate">{user?.name || 'Administrator'}</p>
            <p className="text-[10px] text-gray-400 truncate">{user?.email}</p>
          </div>
          <button
            type="button"
            onClick={logout}
            title="Sign Out"
            aria-label="Sign Out"
            className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-gray-400 hover:text-red-400 hover:bg-gray-800 rounded-lg transition-colors flex-shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </aside>
  );
}
