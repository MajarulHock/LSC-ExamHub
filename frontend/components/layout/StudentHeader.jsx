// ============================================================
// LSC ExamHub - Student Header
// ============================================================

'use client';

import React from 'react';
import Link from 'next/link';
import { Menu, Bell, User as UserIcon, BookOpen } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import Badge from '../ui/Badge';

export default function StudentHeader({ onOpenMobileMenu }) {
  const { user } = useAuth();

  return (
    <header className="h-16 bg-white border-b border-gray-200 px-3 sm:px-6 flex items-center justify-between gap-2 sticky top-0 z-30">
      <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
        <button
          onClick={onOpenMobileMenu}
          className="md:hidden p-2 rounded-lg text-gray-500 hover:bg-gray-100 flex-shrink-0"
          aria-label="Open mobile navigation menu"
        >
          <Menu className="w-5 h-5" />
        </button>
        <div className="min-w-0">
          <p className="text-sm sm:text-lg font-bold text-gray-900 leading-tight truncate">
            Welcome, {user?.studentProfile?.fullName || user?.fullName || user?.name || 'Student'}
          </p>
          <p className="text-xs text-gray-500 hidden sm:block truncate">
            Student ID: <span className="font-mono font-medium text-emerald-700">{user?.studentId || user?.studentProfile?.studentId || 'N/A'}</span>
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0">
        {/* Status Badge */}
        <Badge variant={user?.approvalStatus || 'ACTIVE'} size="sm">
          {user?.approvalStatus || 'ACTIVE'}
        </Badge>

        {/* Notifications */}
        <Link
          href="/student/notifications"
          aria-label="Student notifications"
          className="p-2 rounded-lg text-gray-500 hover:text-gray-700 hover:bg-gray-100 relative transition-colors"
        >
          <Bell className="w-5 h-5" />
          <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-emerald-600 rounded-full"></span>
        </Link>

        {/* User avatar */}
        <Link
          href="/student/profile"
          className="flex items-center gap-2 pl-2 border-l border-gray-200 hover:opacity-80 transition-opacity"
        >
          <div className="w-8 h-8 rounded-full bg-emerald-700 text-white flex items-center justify-center font-bold text-xs">
            {user?.name ? user.name.charAt(0).toUpperCase() : 'S'}
          </div>
          <span className="text-sm font-medium text-gray-700 hidden lg:inline">
            {user?.name?.split(' ')[0] || 'Profile'}
          </span>
        </Link>
      </div>
    </header>
  );
}
