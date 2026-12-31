// ============================================================
// LSC ExamHub - Dynamic About Us Page (Superuser CMS Enabled)
// ============================================================

'use client';

import React from 'react';
import PublicNavbar from '../../components/layout/PublicNavbar';
import PublicFooter from '../../components/layout/PublicFooter';
import Card from '../../components/ui/Card';
import Badge from '../../components/ui/Badge';
import { Target, BookOpen, ShieldCheck } from 'lucide-react';
import { useSiteConfig } from '../../context/SiteConfigContext';

export default function AboutPage() {
  const { config } = useSiteConfig();

  const showHeader = config.show_about_header !== 'false' && config.show_about_header !== false;
  const showPhilosophy = config.show_about_philosophy !== 'false' && config.show_about_philosophy !== false;
  const showStats = config.show_about_stats !== 'false' && config.show_about_stats !== false;
  const showValues = config.show_about_values !== 'false' && config.show_about_values !== false;

  const aboutLogo = config.header_logo_url || config.logo_url || '/logo/logo.png';

  return (
    <div className="min-h-screen flex flex-col bg-canvas">
      <PublicNavbar />

      <main className="flex-1 py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* Header */}
          {showHeader && (
            <div className="text-center max-w-3xl mx-auto mb-16">
              <Badge variant="success" size="md" className="mb-3">
                {config.about_badge || 'ACADEMIC MISSION'}
              </Badge>
              <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight" style={{ color: 'var(--text-heading, #0f172a)' }}>
                {config.about_title || 'About Learn Study Center'}
              </h1>
              <p className="mt-4 text-base text-gray-600 leading-relaxed">
                {config.about_subtitle || 'Empowering students with structured educational materials, conceptual depth, and standardized examination methodologies for lifelong achievement.'}
              </p>
            </div>
          )}

          {/* Core Philosophy Section */}
          {showPhilosophy && (
            <div className="bg-white rounded-2xl border border-gray-200 p-8 lg:p-12 mb-16 shadow-subtle">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                <div className="lg:col-span-4 flex justify-center">
                  <div className="w-48 h-48 relative flex items-center justify-center">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={aboutLogo}
                      alt="Learn Study Center Emblem"
                      className="max-h-44 max-w-44 object-contain drop-shadow-sm"
                    />
                  </div>
                </div>
                <div className="lg:col-span-8 space-y-4">
                  <h3 className="text-2xl font-extrabold text-gray-900">
                    {config.about_story_title || 'Our Institutional Philosophy'}
                  </h3>
                  <blockquote className="border-l-4 border-emerald-600 pl-4 text-base italic text-emerald-900 font-serif">
                    &quot;{config.about_quote || config.site_motto || 'Your education is an investment in yourself and your future.'}&quot;
                  </blockquote>
                  <p className="text-sm text-gray-600 leading-relaxed">
                    {config.about_story || 'Founded with a dedication to academic rigor, Learn Study Center bridges modern digital education with disciplined examination protocols. Our curriculum prepares students across Computer Science, Information Technology, and Professional Vocations.'}
                  </p>

                  {/* Dynamic Stats */}
                  {showStats && (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-4 text-center">
                      <div className="p-3 bg-gray-50 rounded-xl border border-gray-100">
                        <p className="text-xl font-extrabold" style={{ color: 'var(--color-primary, #047857)' }}>
                          {config.about_stat1_val || '100%'}
                        </p>
                        <p className="text-[11px] text-gray-500 font-medium uppercase mt-0.5">
                          {config.about_stat1_lbl || 'Objective Grading'}
                        </p>
                      </div>
                      <div className="p-3 bg-gray-50 rounded-xl border border-gray-100">
                        <p className="text-xl font-extrabold" style={{ color: 'var(--color-primary, #047857)' }}>
                          {config.about_stat2_val || '50K+'}
                        </p>
                        <p className="text-[11px] text-gray-500 font-medium uppercase mt-0.5">
                          {config.about_stat2_lbl || 'Exams Conducted'}
                        </p>
                      </div>
                      <div className="p-3 bg-gray-50 rounded-xl border border-gray-100">
                        <p className="text-xl font-extrabold" style={{ color: 'var(--color-primary, #047857)' }}>
                          {config.about_stat3_val || '99.8%'}
                        </p>
                        <p className="text-[11px] text-gray-500 font-medium uppercase mt-0.5">
                          {config.about_stat3_lbl || 'OMR Precision'}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Academic Values */}
          {showValues && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              <Card className="border-gray-200">
                <div className="w-10 h-10 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center mb-4">
                  <Target className="w-5 h-5" />
                </div>
                <h4 className="text-base font-bold text-gray-900 mb-2">
                  {config.about_val1_title || 'Uncompromising Integrity'}
                </h4>
                <p className="text-xs text-gray-600 leading-relaxed">
                  {config.about_val1_desc || 'Server-side authoritative evaluation guarantees mathematical correctness and prevents score manipulation.'}
                </p>
              </Card>

              <Card className="border-gray-200">
                <div className="w-10 h-10 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center mb-4">
                  <BookOpen className="w-5 h-5" />
                </div>
                <h4 className="text-base font-bold text-gray-900 mb-2">
                  {config.about_val2_title || 'Curated Notes & Media'}
                </h4>
                <p className="text-xs text-gray-600 leading-relaxed">
                  {config.about_val2_desc || 'Faculty-approved study resources structured by course, subject, and chapter for optimal retention.'}
                </p>
              </Card>

              <Card className="border-gray-200">
                <div className="w-10 h-10 rounded-lg bg-purple-100 text-purple-700 flex items-center justify-center mb-4">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <h4 className="text-base font-bold text-gray-900 mb-2">
                  {config.about_val3_title || 'Verified Assessment'}
                </h4>
                <p className="text-xs text-gray-600 leading-relaxed">
                  {config.about_val3_desc || 'Dual-panel bubble inspection and authoritative server timers ensure zero tampering.'}
                </p>
              </Card>
            </div>
          )}
        </div>
      </main>

      <PublicFooter />
    </div>
  );
}
