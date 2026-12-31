'use client';

import React from 'react';
import Link from 'next/link';
import PublicNavbar from '../../components/layout/PublicNavbar';
import PublicFooter from '../../components/layout/PublicFooter';
import Card from '../../components/ui/Card';
import { ShieldCheck } from 'lucide-react';
import { useSiteConfig } from '../../context/SiteConfigContext';

export default function PrivacyPolicyPage() {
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
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Data Protection &amp; Student Privacy</span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold text-gray-900 tracking-tight">
              Privacy Policy
            </h1>
            <p className="text-sm text-gray-500">
              {orgName} ({systemName})
            </p>
          </div>

          <Card className="p-6 sm:p-8 bg-white border-gray-200 space-y-5 text-sm text-gray-600 leading-relaxed">
            <section className="space-y-2">
              <h2 className="text-lg font-bold text-gray-900">1. Information We Collect</h2>
              <p>
                When registering for courses, subscriptions, online examinations, or branch partnerships at{' '}
                <strong>{orgName}</strong>, we collect only information required for academic administration:
                student name, parent/guardian details, contact number, email address, verification documents,
                and examination activity logs.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-bold text-gray-900">2. How Information Is Used</h2>
              <p>
                Submitted information is used solely for student identity generation, admission verification,
                course and study material delivery, proctored online examination scoring, OMR sheet evaluation,
                and official academic certificates.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-bold text-gray-900">3. Security &amp; Access Controls</h2>
              <p>
                All user accounts are protected with encrypted passwords, role-based access control, branch-level
                data isolation, and immutable administrative audit logging. We never sell or rent personal student
                information to third parties.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-bold text-gray-900">4. Contact for Privacy Requests</h2>
              <p>
                To request corrections or assistance regarding your academic record, contact{' '}
                <strong className="text-gray-900">{config.support_email || 'support@learnstudycenter.com'}</strong> or
                visit our{' '}
                <Link href="/contact" className="text-emerald-700 font-semibold underline">
                  Contact &amp; Support
                </Link>{' '}
                page.
              </p>
            </section>
          </Card>
        </div>
      </main>

      <PublicFooter />
    </div>
  );
}
