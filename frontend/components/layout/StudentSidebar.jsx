// ============================================================
// LSC ExamHub - Student Sidebar Navigation
// ============================================================

'use client';

import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  BookOpen,
  FileText,
  ClipboardList,
  BarChart3,
  TrendingUp,
  CreditCard,
  User,
  Bell,
  HelpCircle,
  LogOut,
  Video,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export default function StudentSidebar({ mobile = false, onClose }) {
  const pathname = usePathname();
  const { logout, user } = useAuth();

  const navigationSections = [
    {
      title: null,
      items: [
        { name: 'Dashboard', href: '/student/dashboard', icon: LayoutDashboard },
      ],
    },
    {
      title: 'MY LEARNING',
      items: [
        { name: 'Courses', href: '/student/courses', icon: BookOpen },
        { name: 'Online Classes', href: '/student/online-classes', icon: Video },
        { name: 'Study Materials', href: '/student/materials', icon: FileText },
        { name: 'Question Bank & Practice', href: '/student/questions', icon: HelpCircle },
      ],
    },
    {
      title: 'EXAMINATION',
      items: [
        { name: 'Examinations', href: '/student/exams', icon: ClipboardList },
      ],
    },
    {
      title: 'PERFORMANCE',
      items: [
        { name: 'Exam Results', href: '/student/results', icon: BarChart3 },
        { name: 'Analytics', href: '/student/performance', icon: TrendingUp },
      ],
    },
    {
      title: 'ACCOUNT',
      items: [
        { name: 'My Profile', href: '/student/profile', icon: User },
        { name: 'Subscription', href: '/student/subscription', icon: CreditCard },
        { name: 'Notifications', href: '/student/notifications', icon: Bell },
        { name: 'Help & Retakes', href: '/student/support', icon: HelpCircle },
      ],
    },
  ];

  return (
    <aside className={`bg-white border-r border-gray-200 flex flex-col h-full ${mobile ? 'w-full' : 'w-64'}`}>
      {/* Brand Header */}
      <div className="h-16 flex items-center gap-3 px-6 border-b border-gray-100 flex-shrink-0">
        <div className="w-8 h-8 relative flex-shrink-0">
          <Image src="/logo/logo.png" alt="LSC Logo" width={32} height={32} className="object-contain" priority />
        </div>
        <div>
          <span className="font-bold text-sm text-emerald-900 tracking-tight block">
            LEARN STUDY CENTER
          </span>
          <span className="text-[10px] text-gray-400 font-mono tracking-wider">
            {user?.studentId || 'STUDENT PORTAL'}
          </span>
        </div>
      </div>

      {/* Navigation list */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-6">
        {navigationSections.map((section, sIdx) => (
          <div key={sIdx}>
            {section.title && (
              <p className="px-3 text-[11px] font-bold text-gray-400 tracking-wider uppercase mb-2">
                {section.title}
              </p>
            )}
            <ul className="space-y-1">
              {section.items.map((item) => {
                const Icon = item.icon;
                const isActive = pathname === item.href || (item.href !== '/student/dashboard' && pathname.startsWith(item.href));

                return (
                  <li key={item.name}>
                    <Link
                      href={item.href}
                      prefetch={false}
                      onClick={onClose}
                      className={`flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-lg transition-all ${
                        isActive
                          ? 'bg-emerald-50 text-emerald-800 font-semibold shadow-xs border-l-4 border-emerald-600 rounded-l-none'
                          : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50'
                      }`}
                    >
                      <Icon className={`w-4 h-4 ${isActive ? 'text-emerald-700' : 'text-gray-400'}`} />
                      <span>{item.name}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>

      {/* Bottom User Info & Logout */}
      <div className="p-4 border-t border-gray-100 flex-shrink-0">
        <button
          onClick={logout}
          className="flex items-center gap-3 w-full px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50 rounded-lg transition-colors"
        >
          <LogOut className="w-4 h-4" />
          <span>Sign Out</span>
        </button>
      </div>
    </aside>
  );
}
