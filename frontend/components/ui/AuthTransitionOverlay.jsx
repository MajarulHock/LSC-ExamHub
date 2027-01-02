// ============================================================
// LSC ExamHub - Authentication Transition Overlay
// Micro-animations for Login and Logout state transitions
// ============================================================

'use client';

import React from 'react';
import { ShieldCheck, Lock, CheckCircle2 } from 'lucide-react';

export default function AuthTransitionOverlay({
  active = false,
  type = 'LOGIN', // 'LOGIN' | 'LOGOUT'
  title = '',
  message = '',
  userName = '',
  userRole = '',
}) {
  if (!active) return null;

  const isLogin = type === 'LOGIN';

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-[99999] flex items-center justify-center bg-gray-950/80 md:backdrop-blur-md transition-opacity duration-200 animate-fadeIn"
    >
      <div className="relative max-w-sm w-full mx-4 p-6 sm:p-8 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-3xl shadow-2xl flex flex-col items-center text-center animate-auth-modal overflow-hidden">
        {/* Subtle Ambient Accent */}
        <div
          className={`hidden md:block absolute -top-24 -left-24 w-48 h-48 rounded-full blur-3xl pointer-events-none ${
            isLogin ? 'bg-emerald-500/20' : 'bg-indigo-500/20'
          }`}
        />
        <div
          className={`hidden md:block absolute -bottom-24 -right-24 w-48 h-48 rounded-full blur-3xl pointer-events-none ${
            isLogin ? 'bg-teal-500/15' : 'bg-purple-500/15'
          }`}
        />

        {/* Dynamic Icon with Animated Pulse Ring */}
        <div className="relative mb-5 flex items-center justify-center">
          <div
            className={`w-20 h-20 rounded-full flex items-center justify-center relative ${
              isLogin
                ? 'bg-emerald-50 border border-emerald-200 text-emerald-600 animate-auth-ring'
                : 'bg-indigo-50 border border-indigo-200 text-indigo-600 animate-auth-ring-logout'
            }`}
          >
            {isLogin ? (
              <ShieldCheck className="w-10 h-10 animate-pulse text-emerald-600" />
            ) : (
              <Lock className="w-10 h-10 text-indigo-600 transition-transform duration-300" />
            )}
          </div>
          {isLogin && (
            <div className="absolute -top-1 -right-1 w-6 h-6 rounded-full bg-emerald-600 text-white flex items-center justify-center shadow-xs">
              <CheckCircle2 className="w-3.5 h-3.5" />
            </div>
          )}
        </div>

        {/* Title */}
        <h3 className="text-xl font-extrabold text-gray-900 dark:text-white tracking-tight">
          {title || (isLogin ? 'Welcome Back!' : 'Signing Out...')}
        </h3>

        {/* User Name / Subtext */}
        {userName && isLogin ? (
          <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-400 mt-1 truncate max-w-xs">
            {userName}
          </p>
        ) : null}

        {/* Message */}
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-2 max-w-xs leading-relaxed">
          {message ||
            (isLogin
              ? 'Authentication verified. Preparing your dashboard...'
              : 'Ending your session securely. Redirecting to login...')}
        </p>

        {/* Animated Progress Bar */}
        <div className="w-full bg-gray-100 dark:bg-gray-800 h-1.5 rounded-full overflow-hidden mt-6">
          <div
            className={`h-full rounded-full animate-auth-progress ${
              isLogin
                ? 'bg-gradient-to-r from-emerald-500 to-teal-500 shadow-[0_0_10px_rgba(16,185,129,0.7)]'
                : 'bg-gradient-to-r from-indigo-500 to-purple-500 shadow-[0_0_10px_rgba(99,102,241,0.7)]'
            }`}
          />
        </div>

        {/* Secure Session Caption */}
        <div className="flex items-center gap-1.5 mt-3.5 text-[10px] font-semibold text-gray-400 uppercase tracking-widest">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping inline-block" />
          <span>{isLogin ? 'Encrypted Session Initialized' : 'Secure Session Terminated'}</span>
        </div>
      </div>
    </div>
  );
}
