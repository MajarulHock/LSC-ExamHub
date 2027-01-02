// ============================================================
// LSC ExamHub - Sign In Portal (Student & Staff)
// Dynamic Admin Customizer & Developer Test Accounts Control
// ============================================================

'use client';

import React, { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '../../context/AuthContext';
import { useSiteConfig } from '../../context/SiteConfigContext';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import { User, Lock, ArrowRight, ShieldCheck, Eye, EyeOff, AlertCircle, UserCheck } from 'lucide-react';

const USER_TYPE_OPTIONS = [
  { value: 'STUDENT', label: '🎓 Student' },
  { value: 'TEACHER', label: '👨‍🏫 Teacher / Faculty' },
  { value: 'EXAM_CONTROLLER', label: '📋 Exam Controller' },
  { value: 'BRANCH_STAFF', label: '👥 Branch Staff' },
  { value: 'BRANCH_ADMIN', label: '🏢 Branch Administrator' },
  { value: 'ADMIN', label: '⚙️ Administrator' },
  { value: 'SUPER_ADMIN', label: '👑 Super Administrator' },
];

function LoginForm() {
  const { user, login } = useAuth();
  const { config } = useSiteConfig();
  const router = useRouter();
  const searchParams = useSearchParams();

  const [userType, setUserType] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const isUserTypeSelected = Boolean(userType);

  // Show/Hide toggle state for developer test accounts (when enabled by admin)
  const [showDevAccounts, setShowDevAccounts] = useState(
    config.login_dev_accounts_default_expanded === 'true' || config.login_dev_accounts_default_expanded === true
  );

  useEffect(() => {
    setShowDevAccounts(
      config.login_dev_accounts_default_expanded === 'true' || config.login_dev_accounts_default_expanded === true
    );
  }, [config.login_dev_accounts_default_expanded]);

  // Inactivity notification from query parameters
  const isReasonInactivity = searchParams?.get('reason') === 'inactivity';

  useEffect(() => {
    if (user) {
      if (user.role === 'BRANCH_ADMIN') {
        router.push('/branch-admin/dashboard');
      } else if (['SUPER_ADMIN', 'ADMIN', 'BRANCH_STAFF', 'EXAM_CONTROLLER', 'TEACHER'].includes(user.role)) {
        router.push('/admin/dashboard');
      } else {
        router.push('/student/dashboard');
      }
    }
  }, [user, router]);

  const handleLogin = async (e) => {
    e.preventDefault();
    if (!userType) {
      setErrorMsg('Please select your User Type first to enable ID and Password.');
      return;
    }
    setErrorMsg('');
    setLoading(true);

    const res = await login(identifier, password, userType);
    if (!res.success) {
      setErrorMsg(res.message);
      setLoading(false);
    }
  };

  // Quick Demo Account Helper
  const setDemoAccount = (ident, pass, role = '') => {
    if (role) setUserType(role);
    setIdentifier(ident);
    setPassword(pass);
    setErrorMsg('');
  };

  // Admin Customizer Parameters (with fallback defaults)
  const showLeftPanel = config.show_login_left_panel !== 'false' && config.show_login_left_panel !== false;
  const showMainLogo = config.login_show_main_logo !== 'false' && config.login_show_main_logo !== false;
  const showQuote = config.login_show_quote !== 'false' && config.login_show_quote !== false;
  const showDevAccountsAdmin = config.login_show_dev_accounts === 'true' || config.login_show_dev_accounts === true;

  const brandTitle = config.login_brand_title || config.organization_name || 'LEARN STUDY CENTER';
  const brandSubtitle = config.login_brand_subtitle || config.system_name || 'LSC ExamHub';
  const topLogoUrl = config.login_top_logo_url || config.header_logo_url || '/logo/logo.png';
  const mainLogoUrl = config.login_main_logo_url || config.header_logo_url || '/logo/logo.png';

  const titleText = config.login_title || 'Unified Portal for Students, Teachers & Examination Officers';
  const quoteText = config.login_quote || 'Your education is an investment in yourself and your future.';
  const rawDescription =
    config.login_description ||
    'Log in using your registered Student ID or email address. All examinations are synchronized with our authoritative evaluation engine.';
  const descriptionText = String(rawDescription).replace(/\s*\(e\.g\.\s*LSC\d{4}-\d+\)/gi, '');

  // Colors
  const bgFrom = config.login_bg_gradient_from || '#064e3b';
  const bgVia = config.login_bg_gradient_via || '#022c22';
  const bgTo = config.login_bg_gradient_to || '#030712';
  const glowColor = config.login_glow_color || '#047857';

  const titleColor = config.login_title_color || '#ffffff';
  const quoteColor = config.login_quote_color || '#a7f3d0';
  const quoteBorderColor = config.login_quote_border_color || '#10b981';
  const descriptionColor = config.login_description_color || '#9ca3af';
  const brandTitleColor = config.login_brand_title_color || '#ffffff';
  const brandSubtitleColor = config.login_brand_subtitle_color || '#34d399';

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-white overflow-x-clip">
      {/* Compact Mobile Brand Bar (< md) so login form appears immediately above the fold */}
      {showLeftPanel && (
        <div
          className="md:hidden text-white px-4 py-3.5 flex items-center justify-between gap-3 border-b border-emerald-900/40"
          style={{
            background: `linear-gradient(135deg, ${bgFrom} 0%, ${bgVia} 60%, ${bgTo} 100%)`,
          }}
        >
          <Link href="/" className="inline-flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 bg-white/95 rounded-lg p-1 flex-shrink-0 shadow-xs flex items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={topLogoUrl}
                alt={brandTitle}
                width={28}
                height={28}
                className="w-full h-full object-contain"
                onError={(e) => {
                  e.currentTarget.src = '/logo/logo.png';
                }}
              />
            </div>
            <div className="min-w-0">
              <span
                className="font-extrabold text-sm tracking-tight block truncate"
                style={{ color: brandTitleColor }}
              >
                {brandTitle}
              </span>
              <span
                className="text-[10px] font-bold uppercase tracking-wider block truncate"
                style={{ color: brandSubtitleColor }}
              >
                {brandSubtitle}
              </span>
            </div>
          </Link>
          <Link
            href="/"
            className="text-[11px] font-semibold text-emerald-200 hover:text-white px-2.5 py-1.5 rounded-lg bg-white/10 border border-white/15 flex-shrink-0"
          >
            Home
          </Link>
        </div>
      )}

      {/* Left Column: Institutional Brand Identity on Tablet/Desktop (md+) */}
      {showLeftPanel && (
        <div
          className="hidden md:flex md:w-1/2 text-white p-10 lg:p-16 flex-col justify-between relative overflow-hidden transition-all duration-300"
          style={{
            background: `linear-gradient(135deg, ${bgFrom} 0%, ${bgVia} 50%, ${bgTo} 100%)`,
          }}
        >
          {/* Subtle Ambient Glow */}
          <div
            className="absolute top-0 right-0 w-96 h-96 rounded-full blur-3xl pointer-events-none"
            style={{ backgroundColor: glowColor, opacity: 0.15 }}
          ></div>

          {/* Top Brand Identity */}
          <div>
            <Link href="/" className="inline-flex items-center gap-3 group">
              <div className="w-10 h-10 bg-white/95 rounded-lg p-1 flex-shrink-0 shadow-sm flex items-center justify-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={topLogoUrl}
                  alt={brandTitle}
                  className="w-full h-full object-contain"
                  onError={(e) => {
                    e.currentTarget.src = '/logo/logo.png';
                  }}
                />
              </div>
              <div>
                <span
                  className="font-extrabold text-base tracking-tight block"
                  style={{ color: brandTitleColor }}
                >
                  {brandTitle}
                </span>
                <span
                  className="text-[10px] font-bold uppercase tracking-wider block"
                  style={{ color: brandSubtitleColor }}
                >
                  {brandSubtitle}
                </span>
              </div>
            </Link>
          </div>

          {/* Main Showcase Section */}
          <div className="my-10 space-y-6">
            {showMainLogo && (
              <div className="w-24 h-24 bg-white/10 rounded-2xl p-3 backdrop-blur border border-white/20 shadow-lg flex items-center justify-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={mainLogoUrl}
                  alt={brandTitle}
                  className="w-full h-full object-contain drop-shadow"
                  onError={(e) => {
                    e.currentTarget.src = '/logo/logo.png';
                  }}
                />
              </div>
            )}

            <h2
              className="text-2xl sm:text-3xl font-extrabold leading-tight tracking-tight"
              style={{ color: titleColor }}
            >
              {titleText}
            </h2>

            {showQuote && (
              <blockquote
                className="border-l-4 pl-4 text-sm italic font-serif leading-relaxed"
                style={{
                  color: quoteColor,
                  borderLeftColor: quoteBorderColor,
                }}
              >
                &quot;{quoteText}&quot;
              </blockquote>
            )}

            <p
              className="text-xs leading-relaxed max-w-md"
              style={{ color: descriptionColor }}
            >
              {descriptionText}
            </p>
          </div>

          {/* Developer Test Account Section (Controlled & Toggleable from Admin Panel) */}
          {showDevAccountsAdmin ? (
            <div className="pt-5 border-t border-white/15">
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <p className="text-[11px] font-bold text-emerald-300 uppercase tracking-wider flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Development Test Accounts</span>
                </p>
                {/* Interactive Hide & Show Button */}
                <button
                  type="button"
                  id="toggle-dev-accounts-btn"
                  onClick={() => setShowDevAccounts((prev) => !prev)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-white/10 hover:bg-white/20 text-white border border-white/20 transition-all cursor-pointer"
                  title={showDevAccounts ? 'Hide developer test account logins' : 'Show developer test account logins'}
                >
                  {showDevAccounts ? (
                    <>
                      <EyeOff className="w-3 h-3 text-emerald-300" />
                      <span>Hide Buttons</span>
                    </>
                  ) : (
                    <>
                      <Eye className="w-3 h-3 text-emerald-300" />
                      <span>Show Buttons</span>
                    </>
                  )}
                </button>
              </div>

              {/* Collapsible Test Accounts Grid */}
              {showDevAccounts && (
                <div className="flex flex-wrap gap-2 text-xs pt-1 animate-tab-fade">
                  <button
                    type="button"
                    onClick={() => setDemoAccount('rahul.das@example.com', 'Student@2026', 'STUDENT')}
                    className="px-2.5 py-1 bg-white/10 hover:bg-white/20 rounded border border-white/10 text-white transition-colors"
                  >
                    🎓 Student (Rahul)
                  </button>
                  <button
                    type="button"
                    onClick={() => setDemoAccount('admin@learnstudycenter.com', 'Admin@2026', 'ADMIN')}
                    className="px-2.5 py-1 bg-emerald-600/50 hover:bg-emerald-600 rounded border border-emerald-400/40 text-white transition-colors"
                  >
                    ⚙️ Admin
                  </button>
                  <button
                    type="button"
                    onClick={() => setDemoAccount('superadmin@learnstudycenter.com', 'SuperAdmin@2026', 'SUPER_ADMIN')}
                    className="px-2.5 py-1 bg-purple-600/50 hover:bg-purple-600 rounded border border-purple-400/40 text-white transition-colors"
                  >
                    👑 Super Admin
                  </button>
                  <button
                    type="button"
                    onClick={() => setDemoAccount('controller@learnstudycenter.com', 'Controller@2026', 'EXAM_CONTROLLER')}
                    className="px-2.5 py-1 bg-blue-600/50 hover:bg-blue-600 rounded border border-blue-400/40 text-white transition-colors"
                  >
                    📋 Exam Controller
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="text-[11px] text-white/40 pt-4 border-t border-white/10">
              <span>{brandSubtitle} • Authorized Access Only</span>
            </div>
          )}
        </div>
      )}

      {/* Right Column: Sign In Form */}
      <div
        className={`${
          showLeftPanel ? 'md:w-1/2' : 'w-full max-w-xl mx-auto'
        } flex-1 px-4 py-6 sm:p-10 lg:p-16 flex items-center justify-center bg-white min-w-0`}
      >
        <div className="w-full max-w-md space-y-6 sm:space-y-8">
          <div>
            <h2 className="text-2xl font-bold text-gray-900 tracking-tight">
              Sign In to {config.system_name || 'LSC ExamHub'}
            </h2>
            <p className="text-xs text-gray-500 mt-1">
              Enter your credentials to access your secure portal
            </p>
          </div>

          {/* Inactivity Alert Notification */}
          {isReasonInactivity && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 font-medium flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">Session Timed Out</p>
                <p className="text-[11px] text-amber-700 mt-0.5">
                  You were automatically logged out after 1 hour of inactivity. Please enter your credentials to resume.
                </p>
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-5">
            <div>
              <label htmlFor="userType" className="block text-sm font-medium text-gray-700 mb-1.5">
                User Type <span className="text-red-500">*</span>
              </label>
              <div className="relative rounded-lg shadow-sm">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-400">
                  <UserCheck className="h-5 w-5" />
                </div>
                <select
                  id="userType"
                  name="userType"
                  required
                  value={userType}
                  onChange={(e) => {
                    setUserType(e.target.value);
                    setErrorMsg('');
                  }}
                  className="block w-full rounded-lg border border-gray-300 bg-white text-base md:text-sm min-h-[44px] md:min-h-[40px] text-gray-900 py-2.5 pl-10 pr-3.5 focus:outline-none focus:ring-emerald-600 focus:border-emerald-600 transition-colors"
                >
                  <option value="" disabled>-- Select User Type First --</option>
                  {USER_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              {!isUserTypeSelected && (
                <p className="mt-1.5 text-xs text-amber-700 font-medium">
                  Select your user type above to enable the ID and Password fields.
                </p>
              )}
            </div>

            <div className={`space-y-5 transition-opacity ${!isUserTypeSelected ? 'opacity-60' : ''}`}>
              <Input
                label={userType === 'STUDENT' || !isUserTypeSelected ? 'Student ID or Email' : 'Registered Email or User ID'}
                required
                id="identifier"
                disabled={!isUserTypeSelected}
                placeholder={
                  !isUserTypeSelected
                    ? 'Select a user type first...'
                    : userType === 'STUDENT'
                    ? 'e.g. LSC2026-000001 or student@email.com'
                    : 'e.g. name@learnstudycenter.com'
                }
                icon={User}
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
              />

              <div>
                <Input
                  label="Password"
                  type="password"
                  required
                  id="password"
                  disabled={!isUserTypeSelected}
                  placeholder={isUserTypeSelected ? '••••••••' : 'Disabled until user type selected'}
                  icon={Lock}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <div className="flex justify-end mt-2">
                  <Link
                    href="/forgot-password"
                    className="inline-block py-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800"
                  >
                    Forgot Password?
                  </Link>
                </div>
              </div>
            </div>

            <Button
              type="submit"
              loading={loading}
              disabled={!isUserTypeSelected || loading}
              size="lg"
              className="w-full shadow-sm"
            >
              Sign In to Account
              <ArrowRight className="w-4 h-4 ml-2" />
            </Button>
          </form>

          <div className="pt-6 border-t border-gray-100 text-center">
            <p className="text-xs text-gray-600">
              Don&apos;t have an account yet?{' '}
              <Link href="/register" className="font-bold text-emerald-700 hover:underline">
                Register as Student
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-white flex items-center justify-center text-xs text-gray-400">Loading portal...</div>}>
      <LoginForm />
    </Suspense>
  );
}

