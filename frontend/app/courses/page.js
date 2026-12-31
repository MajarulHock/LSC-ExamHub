// ============================================================
// LSC ExamHub - Public Courses Catalog Page (Dynamic Backend Integration)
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
import { Clock, ArrowRight, BookOpen } from 'lucide-react';
import api from '../../lib/api';
import { useSiteConfig } from '../../context/SiteConfigContext';

export default function CoursesPage() {
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const { config } = useSiteConfig();

  useEffect(() => {
    async function fetchCourses() {
      try {
        const res = await api.get('/courses?scope=GLOBAL');
        if (res.success && Array.isArray(res.data)) {
          const superAdminCourses = res.data.filter((c) => c.scope === 'GLOBAL' || !c.branchId);
          setCourses(superAdminCourses);
        } else {
          setCourses([]);
        }
      } catch (err) {
        console.error('Failed to load courses from API:', err);
        setCourses([]);
      } finally {
        setLoading(false);
      }
    }

    fetchCourses();
  }, []);

  const showHeader = config.show_courses_header !== 'false' && config.show_courses_header !== false;

  return (
    <div className="min-h-screen flex flex-col bg-canvas">
      <PublicNavbar />

      <main className="flex-1 py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {showHeader && (
            <div className="text-center max-w-3xl mx-auto mb-12">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold mb-3" style={{ backgroundColor: 'var(--hero-bg, #ecfdf5)', color: 'var(--color-primary, #047857)' }}>
                <span>Accredited Academic Programs</span>
              </div>
              <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight" style={{ color: 'var(--text-heading, #0f172a)' }}>
                {config.courses_section_title || 'Academic Courses & Career Programs'}
              </h1>
              <p className="mt-3 text-base text-gray-600">
                {config.courses_section_subtitle || 'Structured diploma and certification courses designed for conceptual depth, practical problem solving, and rigorous examination preparation.'}
              </p>
            </div>
          )}

          {loading ? (
            <div className="flex flex-wrap justify-center gap-8">
              {[1, 2, 3].map((n) => (
                <div key={n} className="w-full sm:w-[340px] md:w-[380px] bg-white rounded-2xl p-6 shadow-xs border border-gray-200 animate-pulse space-y-4">
                  <div className="h-6 w-24 bg-gray-200 rounded mx-auto"></div>
                  <div className="h-8 w-3/4 bg-gray-200 rounded mx-auto"></div>
                  <div className="h-16 bg-gray-100 rounded"></div>
                  <div className="h-10 bg-gray-200 rounded"></div>
                </div>
              ))}
            </div>
          ) : courses.length === 0 ? (
            <div className="max-w-lg mx-auto bg-white rounded-2xl border border-gray-200 p-10 text-center space-y-3 shadow-xs">
              <BookOpen className="w-10 h-10 text-gray-300 mx-auto" />
              <h2 className="text-lg font-bold text-gray-900">No Courses Available</h2>
              <p className="text-sm text-gray-500">
                No academic courses have been published yet. Please check back later once courses are added by the administration.
              </p>
            </div>
          ) : (
            <div className="flex flex-wrap justify-center gap-8">
              {courses.map((c) => (
                <Card key={c.id} hover className="w-full sm:w-[340px] md:w-[380px] flex flex-col justify-between border-gray-200 bg-white p-6 text-center">
                  <div className="flex flex-col items-center">
                    <h3 className="text-lg font-bold text-gray-900 leading-snug mb-3 text-center">{c.name}</h3>

                    <div className="flex items-center justify-center gap-1.5 text-xs text-gray-500 font-medium my-3">
                      <Clock className="w-4 h-4 text-emerald-600" />
                      <span>Duration: {c.duration || 'Flexible'}</span>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-gray-100 flex items-center justify-between gap-2 mt-4">
                    <div className="text-left">
                      <span className="text-[10px] text-gray-400 font-bold uppercase block">Course Fee</span>
                      <PriceDisplay item={c} size="lg" priceClassName="text-gray-900" />
                    </div>
                    <Link href="/register">
                      <Button size="sm">
                        Enroll Now
                        <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
                      </Button>
                    </Link>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      </main>

      <PublicFooter />
    </div>
  );
}
