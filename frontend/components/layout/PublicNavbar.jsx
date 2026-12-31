// ============================================================
// LSC ExamHub - Public Navbar
// ============================================================

'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Menu, X, BookOpen, User, ArrowRight } from 'lucide-react';
import Button from '../ui/Button';
import { useSiteConfig } from '../../context/SiteConfigContext';

export default function PublicNavbar() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { config } = useSiteConfig();

  const showAnnouncement =
    (config.show_header_announcement !== 'false' && config.show_header_announcement !== false) &&
    (config.top_announcement_enabled === 'true' || config.top_announcement_enabled === true);

  const showLinks = config.show_header_links !== 'false' && config.show_header_links !== false;
  const showButtons = config.show_header_buttons !== 'false' && config.show_header_buttons !== false;

  const headerLogo = config.header_logo_url || config.logo_url || '/logo/logo.png';
  const signinText = config.header_signin_text || 'Sign In';
  const signinLink = config.header_signin_link || '/login';
  const registerText = config.header_register_text || 'Register Student';
  const registerLink = config.header_register_link || '/register';

  return (
    <header className="sticky top-0 z-40 border-b border-gray-200 transition-colors" style={{ backgroundColor: 'var(--navbar-bg, #ffffff)' }}>
      {/* Dynamic Top Announcement Banner */}
      {showAnnouncement && config.top_announcement_text && (
        <div
          className="py-1.5 px-4 text-center text-xs font-semibold flex items-center justify-center gap-2 transition-all shadow-xs"
          style={{
            backgroundColor: config.top_announcement_bg || 'var(--color-primary-hover, #065f46)',
            color: config.top_announcement_text_color || '#ffffff',
          }}
        >
          <span>{config.top_announcement_text}</span>
        </div>
      )}

      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-16 sm:h-20 flex items-center justify-between gap-2">
        {/* Brand Logo & Name */}
        <Link href="/" className="flex items-center gap-2 sm:gap-3 group min-w-0">
          <div className="relative w-10 h-10 sm:w-12 sm:h-12 flex-shrink-0 flex items-center justify-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={headerLogo}
              alt="Logo"
              className="max-h-10 max-w-10 sm:max-h-12 sm:max-w-12 object-contain"
            />
          </div>
          <div className="min-w-0">
            <span className="font-extrabold text-sm sm:text-xl tracking-tight block truncate transition-colors" style={{ color: 'var(--color-primary, #047857)' }}>
              {config.organization_name || 'LEARN STUDY CENTER'}
            </span>
            <span className="text-[9px] sm:text-[10px] text-gray-500 font-medium tracking-wider uppercase block truncate">
              {config.system_name || 'LSC ExamHub Platform'}
            </span>
          </div>
        </Link>

        {/* Desktop Navigation Links (hidden below lg so 768px portrait tablets never overflow) */}
        {showLinks && (
          <nav className="hidden lg:flex items-center gap-6 xl:gap-8 text-sm font-medium text-gray-600 flex-shrink-0">
            <Link href="/" className="hover:text-emerald-700 transition-colors">
              Home
            </Link>
            <Link href="/courses" prefetch={false} className="hover:text-emerald-700 transition-colors">
              Courses
            </Link>
            <Link href="/pricing" prefetch={false} className="hover:text-emerald-700 transition-colors">
              Subscription Plans
            </Link>
            <Link href="/about" prefetch={false} className="hover:text-emerald-700 transition-colors">
              About
            </Link>
            <Link href="/contact" prefetch={false} className="hover:text-emerald-700 transition-colors">
              Contact
            </Link>
          </nav>
        )}

        {/* Desktop Action Buttons */}
        {showButtons && (
          <div className="hidden lg:flex items-center gap-3 flex-shrink-0">
            <Link href={signinLink}>
              <Button variant="outline" size="sm">
                <User className="w-4 h-4 mr-1 text-emerald-700" />
                {signinText}
              </Button>
            </Link>
            <Link href={registerLink}>
              <Button variant="primary" size="sm">
                {registerText}
                <ArrowRight className="w-4 h-4 ml-1" />
              </Button>
            </Link>
          </div>
        )}

        {/* Mobile & Tablet menu toggle */}
        <button
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          className="lg:hidden p-2 rounded-lg text-gray-600 hover:bg-gray-100 flex-shrink-0"
          aria-label="Toggle Navigation Menu"
        >
          {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
        </button>
      </div>

      {/* Mobile & Tablet Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden bg-white border-b border-gray-200 px-4 pt-3 pb-6 space-y-2 max-h-[calc(100dvh-4.25rem)] overflow-y-auto">
          {showLinks && (
            <>
              <Link
                href="/"
                onClick={() => setMobileMenuOpen(false)}
                className="block py-2.5 text-base font-medium text-gray-700 hover:text-emerald-700"
              >
                Home
              </Link>
              <Link
                href="/courses"
                onClick={() => setMobileMenuOpen(false)}
                className="block py-2.5 text-base font-medium text-gray-700 hover:text-emerald-700"
              >
                Courses
              </Link>
              <Link
                href="/pricing"
                onClick={() => setMobileMenuOpen(false)}
                className="block py-2.5 text-base font-medium text-gray-700 hover:text-emerald-700"
              >
                Subscription Plans
              </Link>
              <Link
                href="/about"
                onClick={() => setMobileMenuOpen(false)}
                className="block py-2.5 text-base font-medium text-gray-700 hover:text-emerald-700"
              >
                About
              </Link>
              <Link
                href="/contact"
                onClick={() => setMobileMenuOpen(false)}
                className="block py-2.5 text-base font-medium text-gray-700 hover:text-emerald-700"
              >
                Contact
              </Link>
            </>
          )}
          {showButtons && (
            <div className="pt-4 flex flex-col gap-3">
              <Link href={signinLink} onClick={() => setMobileMenuOpen(false)} className="block">
                <Button variant="outline" className="w-full">
                  {signinText}
                </Button>
              </Link>
              <Link href={registerLink} onClick={() => setMobileMenuOpen(false)} className="block">
                <Button variant="primary" className="w-full">
                  {registerText}
                </Button>
              </Link>
            </div>
          )}
        </div>
      )}
    </header>
  );
}
