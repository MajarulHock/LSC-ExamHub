'use client';

import React from 'react';
import Link from 'next/link';
import PublicNavbar from '../../components/layout/PublicNavbar';
import PublicFooter from '../../components/layout/PublicFooter';
import Card from '../../components/ui/Card';
import { FileCheck } from 'lucide-react';
import { useSiteConfig } from '../../context/SiteConfigContext';

export default function TermsPage() {
  const { config } = useSiteConfig();
  const orgName = config.organization_name || 'Learn Study Center';
  const systemName = config.system_name || 'LSC ExamHub';

  return (
    <div className="min-h-screen flex flex-col bg-canvas">
      <PublicNavbar />

      <main className="flex-1 py-14">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          <div className="text-center space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 text-xs font-semibold border border-emerald-200">
              <FileCheck className="w-3.5 h-3.5" />
              <span>Academic &amp; Platform Governance</span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold text-gray-900 tracking-tight">
              Terms &amp; Conditions
            </h1>
            <p className="text-sm text-gray-500">
              {orgName} ({systemName})
            </p>
          </div>

          <Card className="p-6 sm:p-8 bg-white border-gray-200 space-y-5 text-sm text-gray-600 leading-relaxed">
            <section className="space-y-2">
              <h2 className="text-lg font-bold text-gray-900">1. Admission &amp; Account Integrity</h2>
              <p>
                Students and branch applicants must submit accurate identity and contact details during registration.
                Accounts remain subject to verification and approval by authorized {orgName} administrators.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-bold text-gray-900">2. Online Examination Rules</h2>
              <p>
                Examinations conducted on {systemName} use server-enforced timers, integrity monitoring, and
                authoritative grading. Unauthorized tab switching, screen capture, or external assistance may result
                in automatic submission or disqualification.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-bold text-gray-900">3. Course Access &amp; Subscriptions</h2>
              <p>
                Digital study materials, online classes, and examination quotas remain active for the verified
                enrollment or subscription duration approved by administration.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-bold text-gray-900">4. Questions &amp; Support</h2>
              <p>
                For inquiries regarding enrollment, results, or institutional policies, please reach out via our{' '}
                <Link href="/contact" className="text-emerald-700 font-semibold underline">
                  Contact &amp; Support
                </Link>{' '}
                page or review our{' '}
                <Link href="/privacy-policy" className="text-emerald-700 font-semibold underline">
                  Privacy Policy
                </Link>
                .
              </p>
            </section>
          </Card>
        </div>
      </main>

      <PublicFooter />
    </div>
  );
}
