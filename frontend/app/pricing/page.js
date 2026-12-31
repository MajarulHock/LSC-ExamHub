// ============================================================
// LSC ExamHub - Dynamic Subscription Plans & Pricing Page (Superuser CMS Enabled)
// ============================================================

'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import PublicNavbar from '../../components/layout/PublicNavbar';
import PublicFooter from '../../components/layout/PublicFooter';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import Badge from '../../components/ui/Badge';
import PriceDisplay from '../../components/ui/PriceDisplay';
import { Check, ArrowRight, CreditCard, BookOpen, Award, CheckCircle2 } from 'lucide-react';
import { useSiteConfig } from '../../context/SiteConfigContext';
import { useAuth } from '../../context/AuthContext';
import api from '../../lib/api';

function formatDuration(days) {
  if (!days) return 'Custom Duration';
  if (days === 30) return '1 Month Duration';
  if (days === 60) return '2 Months Duration';
  if (days === 90) return '3 Months Duration';
  if (days === 180) return '6 Months Duration';
  if (days === 365) return '12 Months (1 Full Year)';
  if (days % 30 === 0) return `${Math.round(days / 30)} Months Duration`;
  return `${days} Days Duration`;
}

export default function PricingPage() {
  const { config } = useSiteConfig();
  const { user } = useAuth();

  const [dbPlans, setDbPlans] = useState([]);
  const [loading, setLoading] = useState(true);

  const showHeader = config.show_pricing_header !== 'false' && config.show_pricing_header !== false;
  const showCards = config.show_pricing_cards !== 'false' && config.show_pricing_cards !== false;
  const showUpiCard = config.show_pricing_upi_card !== 'false' && config.show_pricing_upi_card !== false;

  useEffect(() => {
    async function loadPlans() {
      try {
        const res = await api.get('/subscription-plans');
        if (res.success && Array.isArray(res.data)) {
          setDbPlans(res.data);
        } else {
          setDbPlans([]);
        }
      } catch (err) {
        console.warn('Could not load dynamic subscription plans:', err.message);
        setDbPlans([]);
      } finally {
        setLoading(false);
      }
    }
    loadPlans();
  }, []);

  // Map database plans strictly from live backend records
  const activePlans = dbPlans.map((p, idx) => {
        let featureList = [];
        if (p.features) {
          if (p.features.startsWith('[') && p.features.endsWith(']')) {
            try {
              featureList = JSON.parse(p.features);
            } catch (e) {
              featureList = p.features.split('\n').filter(Boolean);
            }
          } else if (p.features.includes('\n')) {
            featureList = p.features.split('\n').map(s => s.trim()).filter(Boolean);
          } else if (p.features.includes(',')) {
            featureList = p.features.split(',').map(s => s.trim()).filter(Boolean);
          } else {
            featureList = [p.features.trim()];
          }
        }

        if (featureList.length === 0) {
          featureList = [
            p.hasNotesAccess ? 'Official Course Notes & Materials Access' : 'Online Assessments Only',
            `Up to ${p.maxExams || 100} Examination Attempts`,
            'Automated Computerized Evaluation & Results',
            'Full Security & Proctoring Compliance',
          ];
        }

        const isPopular = Boolean(p.badge) || idx === 1 || (p.code && (p.code.includes('STANDARD') || p.code.includes('PRO') || p.code.includes('POPULAR')));
        const badgeLabel = p.badge || (isPopular ? 'Most Popular Choice' : null);

        return {
          id: p.id,
          name: p.name,
          code: p.code,
          badge: badgeLabel,
          rawPrice: p.price,
          originalPrice: p.originalPrice,
          customPriceLabel: p.customPriceLabel,
          customPriceAmount: p.customPriceAmount,
          showCustomPrice: p.showCustomPrice,
          price: `₹${parseFloat(p.price).toLocaleString('en-IN')}`,
          period: formatDuration(p.durationDays),
          description: p.description || 'Structured academic access tailored for career preparation.',
          features: featureList,
          hasNotesAccess: p.hasNotesAccess,
          maxExams: p.maxExams,
          isPopular,
          buttonText: isPopular ? 'Get Started (Recommended)' : `Choose ${p.name.replace(/ Plan$/i, '')}`,
        };
      });

  return (
    <div className="min-h-screen flex flex-col bg-canvas">
      <PublicNavbar />

      <main className="flex-1 py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* Header */}
          {showHeader && (
            <div className="text-center max-w-3xl mx-auto mb-16">
              <Badge variant="success" size="md" className="mb-3">
                {config.pricing_badge || 'SUBSCRIPTION & ADMISSION'}
              </Badge>
              <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight" style={{ color: 'var(--text-heading, #0f172a)' }}>
                {config.pricing_title || 'Transparent, Subscription-Controlled Education'}
              </h1>
              <p className="mt-4 text-base text-gray-600">
                {config.pricing_subtitle || 'Select a plan tailored to your learning goals. All payments are verified securely by our administrative office.'}
              </p>
            </div>
          )}

          {/* Pricing Cards */}
          {showCards && (
            <div>
              {loading ? (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                  {[1, 2, 3].map((n) => (
                    <div key={n} className="bg-white rounded-2xl border border-gray-200 p-8 h-96 animate-pulse space-y-4">
                      <div className="h-6 bg-gray-200 rounded w-1/2"></div>
                      <div className="h-4 bg-gray-100 rounded w-3/4"></div>
                      <div className="h-10 bg-gray-200 rounded w-1/3 mt-6"></div>
                      <div className="space-y-2 pt-6">
                        <div className="h-4 bg-gray-100 rounded"></div>
                        <div className="h-4 bg-gray-100 rounded"></div>
                        <div className="h-4 bg-gray-100 rounded"></div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : activePlans.length === 0 ? (
                <div className="max-w-lg mx-auto bg-white rounded-2xl border border-gray-200 p-10 text-center space-y-3 shadow-xs">
                  <CreditCard className="w-10 h-10 text-gray-300 mx-auto" />
                  <h2 className="text-lg font-bold text-gray-900">No Subscription Plans Available</h2>
                  <p className="text-sm text-gray-500">
                    No subscription plans are currently published. Please check back once plans are configured by the administration.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 items-stretch">
                  {activePlans.map((p, idx) => {
                    const targetLink = user && user.role === 'STUDENT'
                      ? `/student/subscription?planId=${p.id}`
                      : `/register?planId=${p.id}`;

                    return (
                      <Card
                        key={p.id || idx}
                        className={`flex flex-col justify-between relative transition-all duration-200 hover:shadow-md ${
                          p.isPopular
                            ? 'border-2 border-emerald-600 shadow-elevated bg-white ring-4 ring-emerald-50'
                            : 'border-gray-200 bg-white'
                        }`}
                      >
                        {p.badge && (
                          <div
                            className="absolute -top-3.5 left-1/2 -translate-x-1/2 text-white text-[10px] font-extrabold uppercase tracking-wider px-3.5 py-1 rounded-full shadow-sm flex items-center gap-1.5"
                            style={{ backgroundColor: 'var(--color-primary, #047857)' }}
                          >
                            {p.badge}
                          </div>
                        )}

                        <div>
                          <div className="mb-4">
                            <div className="flex items-center justify-between gap-2">
                              <h3 className="text-lg font-bold text-gray-900">{p.name}</h3>
                              {p.code && (
                                <span className="font-mono text-[10px] font-bold text-gray-400 bg-gray-100 px-1.5 py-0.5 rounded">
                                  {p.code}
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-gray-500 mt-1.5 leading-relaxed">{p.description}</p>
                          </div>

                          <div className="my-5 p-4 rounded-xl bg-gray-50 border border-gray-100">
                            <PriceDisplay
                              price={p.rawPrice}
                              originalPrice={p.originalPrice}
                              customPriceLabel={p.customPriceLabel}
                              customPriceAmount={p.customPriceAmount}
                              showCustomPrice={p.showCustomPrice}
                              suffix="/ term"
                              size="xl"
                              priceClassName="text-gray-950"
                            />
                            <p className="text-xs font-semibold mt-1.5" style={{ color: 'var(--color-primary, #047857)' }}>
                              {p.period}
                            </p>
                          </div>

                          <div className="border-t border-gray-100 pt-5 space-y-2.5">
                            <p className="text-[11px] font-bold text-gray-700 uppercase tracking-wider">Included Privileges:</p>
                            {p.features.map((feat, fIdx) => (
                              <div key={fIdx} className="flex items-start gap-2.5 text-xs text-gray-600">
                                <Check className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
                                <span>{feat}</span>
                              </div>
                            ))}
                          </div>
                        </div>

                        <div className="pt-8">
                          <Link href={targetLink}>
                            <Button
                              variant={p.isPopular ? 'primary' : 'outline'}
                              className="w-full shadow-xs"
                              size="md"
                            >
                              {p.buttonText}
                              <ArrowRight className="w-4 h-4 ml-1.5" />
                            </Button>
                          </Link>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Manual Payment Explanation Banner */}
          {showUpiCard && (
            <div className="mt-16 bg-white rounded-2xl border border-gray-200 p-8 shadow-subtle">
              <div className="flex items-center gap-3 mb-4">
                <CreditCard className="w-6 h-6 text-emerald-700" />
                <h3 className="text-lg font-bold text-gray-900">
                  How Manual Payment & Activation Works
                </h3>
              </div>
              <p className="text-sm text-gray-600 mb-6">
                {config.organization_name || 'Learn Study Center'} manually verifies each enrollment to protect financial security and prevent gateway transaction fees.
              </p>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-6 text-xs text-gray-600">
                <div className="p-4 bg-gray-50 rounded-xl border border-gray-100">
                  <span
                    className="w-6 h-6 rounded-full text-white font-bold inline-flex items-center justify-center mb-2"
                    style={{ backgroundColor: 'var(--color-primary, #047857)' }}
                  >
                    1
                  </span>
                  <p className="font-bold text-gray-900 mb-1">Online Registration</p>
                  <p>Register on the portal to get your unique Student ID (e.g. LSC2026-000001).</p>
                </div>

                <div className="p-4 bg-gray-50 rounded-xl border border-gray-100">
                  <span
                    className="w-6 h-6 rounded-full text-white font-bold inline-flex items-center justify-center mb-2"
                    style={{ backgroundColor: 'var(--color-primary, #047857)' }}
                  >
                    2
                  </span>
                  <p className="font-bold text-gray-900 mb-1">Make Payment Offline</p>
                  <p>Pay via UPI to <strong className="font-mono">{config.upi_id || 'learnstudycenter@oksbi'}</strong> or direct bank transfer.</p>
                </div>

                <div className="p-4 bg-gray-50 rounded-xl border border-gray-100">
                  <span
                    className="w-6 h-6 rounded-full text-white font-bold inline-flex items-center justify-center mb-2"
                    style={{ backgroundColor: 'var(--color-primary, #047857)' }}
                  >
                    3
                  </span>
                  <p className="font-bold text-gray-900 mb-1">Submit Proof</p>
                  <p>Upload your payment screenshot and reference ID in your student dashboard.</p>
                </div>

                <div className="p-4 bg-gray-50 rounded-xl border border-gray-100">
                  <span
                    className="w-6 h-6 rounded-full text-white font-bold inline-flex items-center justify-center mb-2"
                    style={{ backgroundColor: 'var(--color-primary, #047857)' }}
                  >
                    4
                  </span>
                  <p className="font-bold text-gray-900 mb-1">Instant Activation</p>
                  <p>Administration verifies your transaction and activates your subscription period.</p>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>

      <PublicFooter />
    </div>
  );
}
