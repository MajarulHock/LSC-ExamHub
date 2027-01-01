// ============================================================
// LSC ExamHub - Dynamic Public Landing Page
// ============================================================

'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import PublicNavbar from '../components/layout/PublicNavbar';
import PublicFooter from '../components/layout/PublicFooter';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import Badge from '../components/ui/Badge';
import PriceDisplay from '../components/ui/PriceDisplay';
import CourseHighlightsPanel from '../components/courses/CourseHighlightsPanel';
import {
  BookOpen,
  Award,
  CheckCircle,
  FileCheck,
  Shield,
  Clock,
  ScanLine,
  TrendingUp,
  ArrowRight,
  Users,
} from 'lucide-react';
import { useSiteConfig } from '../context/SiteConfigContext';
import api from '../lib/api';

export default function HomePage() {
  const { config } = useSiteConfig();
  const [featuredCourses, setFeaturedCourses] = useState([]);
  const [coursesLoading, setCoursesLoading] = useState(true);

  useEffect(() => {
    async function loadFeaturedCourses() {
      try {
        const res = await api.get('/courses?scope=GLOBAL');
        if (res.success && Array.isArray(res.data)) {
          const superAdminCourses = res.data.filter((c) => c.scope === 'GLOBAL' || !c.branchId);
          setFeaturedCourses(superAdminCourses.slice(0, 3));
        }
      } catch (err) {
        console.warn('Could not load featured courses:', err.message);
      } finally {
        setCoursesLoading(false);
      }
    }
    loadFeaturedCourses();
  }, []);

  const getField = (key, fallback) => (config[key] !== undefined ? String(config[key]) : fallback);

  const highlights = [
    {
      title: getField('feature1_title', 'Centralized Learning & Notes'),
      description: getField('feature1_desc', 'Structured course curriculum with chapter-wise high-yield PDF study materials and video lectures.'),
      icon: BookOpen,
      color: 'bg-emerald-50 text-emerald-700',
    },
    {
      title: getField('feature2_title', 'Online Examination Engine'),
      description: getField('feature2_desc', 'Real-time assessment platform with authoritative server timers, autosave, and anti-cheat monitoring.'),
      icon: Clock,
      color: 'bg-blue-50 text-blue-700',
    },
    {
      title: getField('feature3_title', 'Automated MCQ Evaluation'),
      description: getField('feature3_desc', 'Immediate authoritative grading with negative marks calculation and comprehensive question breakdowns.'),
      icon: CheckCircle,
      color: 'bg-purple-50 text-purple-700',
    },
    {
      title: getField('feature4_title', 'Printable OMR & Scanning'),
      description: getField('feature4_desc', 'Generate standardized A4 bubble sheets and scan completed submissions with dual-panel verification.'),
      icon: ScanLine,
      color: 'bg-orange-50 text-orange-700',
    },
    {
      title: getField('feature5_title', 'Performance Analytics'),
      description: getField('feature5_desc', 'Visualize score trends over time, subject-wise strengths and weaknesses, and historical attempt rankings.'),
      icon: TrendingUp,
      color: 'bg-emerald-50 text-emerald-700',
    },
    {
      title: getField('feature6_title', 'Controlled Retake Management'),
      description: getField('feature6_desc', 'Transparent administrative workflow allowing students to request retakes with verified extra time.'),
      icon: Award,
      color: 'bg-amber-50 text-amber-700',
    },
  ].filter((item) => item.title.trim().length > 0);

  const showHero = config.show_home_hero !== 'false' && config.show_home_hero !== false;
  const showHeroStats = config.show_home_hero_stats !== 'false' && config.show_home_hero_stats !== false;
  const showHeroCard = config.show_home_hero_card !== 'false' && config.show_home_hero_card !== false;
  const showHeroCardStats = config.show_home_hero_card_stats !== 'false' && config.show_home_hero_card_stats !== false;
  const showFeaturedCourses = config.show_home_featured_courses !== 'false' && config.show_home_featured_courses !== false;
  const showFeatures = config.show_home_features !== 'false' && config.show_home_features !== false;
  const showCtaBanner = config.show_home_cta_banner !== 'false' && config.show_home_cta_banner !== false;

  const heroLogo = config.hero_card_logo_url || config.header_logo_url || config.logo_url || '/logo/logo.png';
  const trustBadges = [
    { text: getField('hero_trust_1', 'Role-Based Security'), Icon: Shield },
    { text: getField('hero_trust_2', 'Government Registered'), Icon: FileCheck },
    { text: getField('hero_trust_3', '1,000+ Students'), Icon: Users },
  ].filter((b) => b.text.trim().length > 0);
  const heroCardTitle = config.hero_card_title?.trim() || config.organization_name || 'LEARN STUDY CENTER';
  const heroCardSubtitle = config.hero_card_subtitle?.trim() || config.system_name || 'LSC ExamHub Platform';
  const heroCardQuote = config.hero_card_quote !== undefined && String(config.hero_card_quote).trim() !== ''
    ? config.hero_card_quote
    : (config.site_motto || 'Your education is an investment in yourself and your future.');
  const box1Label = getField('hero_card_box1_label', 'Next Exam');
  const box1Title = getField('hero_card_box1_title', 'Computer Science 101');
  const box1Tag = getField('hero_card_box1_tag', 'Live Assessment');
  const box2Label = getField('hero_card_box2_label', 'Avg Accuracy');
  const box2Title = getField('hero_card_box2_title', '88.4% Top Tier');
  const box2Tag = getField('hero_card_box2_tag', 'Verified Results');

  return (
    <div className="min-h-screen flex flex-col bg-canvas">
      <PublicNavbar />

      <main className="flex-1">
        {/* Dynamic Hero Section */}
        {showHero && (
          <section
            className="relative overflow-hidden pt-12 pb-20 lg:pt-20 lg:pb-28 border-b border-gray-100 transition-colors"
            style={{
              backgroundColor: 'var(--hero-bg, #f0fdf4)',
            }}
          >
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
                {/* Left Column: Headlines & CTAs */}
                <div className={`${showHeroCard ? 'lg:col-span-7 text-center lg:text-left' : 'lg:col-span-12 max-w-3xl mx-auto text-center'} space-y-6`}>
                  <div
                    className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold shadow-xs"
                    style={{
                      backgroundColor: config.color_hero_badge_bg || '#ffffff',
                      color: config.color_hero_badge_text || 'var(--color-primary, #047857)',
                    }}
                  >
                    <span>{config.hero_badge_text || 'Welcome to Learn Study Center'}</span>
                  </div>

                  <h1
                    className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight leading-tight transition-colors"
                    style={{ color: config.color_hero_title || 'var(--text-heading, #0f172a)' }}
                  >
                    {config.hero_title || 'Modern Academic Excellence & Examination Management'}
                  </h1>

                  <p
                    className={`text-base sm:text-lg max-w-2xl leading-relaxed transition-colors ${showHeroCard ? 'mx-auto lg:mx-0' : 'mx-auto'}`}
                    style={{ color: config.color_hero_subtitle || 'var(--text-body, #475569)' }}
                  >
                    {config.hero_subtitle || 'Combining structured course learning, secure online examinations, automated grading, and high-accuracy OMR sheet processing into one unified platform.'}
                  </p>

                  <div className={`pt-2 flex flex-col sm:flex-row items-center ${showHeroCard ? 'justify-center lg:justify-start' : 'justify-center'} gap-3 sm:gap-4`}>
                    <Link href={config.hero_cta_primary_link || '/register'} className="w-full sm:w-auto">
                      <Button size="lg" className="w-full sm:w-auto shadow-md">
                        {config.hero_cta_primary_text || 'Enroll as a Student'}
                        <ArrowRight className="w-4 h-4 ml-2" />
                      </Button>
                    </Link>
                    <Link href={config.hero_cta_secondary_link || '/login'} className="w-full sm:w-auto">
                      <Button variant="outline" size="lg" className="w-full sm:w-auto">
                        {config.hero_cta_secondary_text || 'Student & Staff Sign In'}
                      </Button>
                    </Link>
                  </div>

                  {/* Micro social proof */}
                  {showHeroStats && trustBadges.length > 0 && (
                    <div className={`pt-6 flex flex-wrap items-center ${showHeroCard ? 'justify-center lg:justify-start' : 'justify-center'} gap-4 sm:gap-8 text-xs text-gray-500 border-t border-gray-200/60`}>
                      {trustBadges.map(({ text, Icon }, idx) => (
                        <div key={idx} className="flex items-center gap-2">
                          <Icon className="w-4 h-4 text-emerald-600" />
                          <span>{text}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Right Column: Hero Visual Card */}
                {showHeroCard && (
                  <div className="lg:col-span-5 flex justify-center min-w-0">
                    <div className="relative w-full max-w-md bg-white rounded-2xl shadow-elevated border border-gray-100 p-5 sm:p-8 text-center overflow-hidden">
                      <div className="absolute -top-4 right-0 w-28 h-28 bg-emerald-100/50 rounded-full blur-2xl pointer-events-none"></div>
                      <div className="relative mx-auto w-32 h-32 sm:w-40 sm:h-40 mb-5 sm:mb-6 flex items-center justify-center">
                        {heroLogo === '/logo/logo.png' ? (
                          <picture>
                            <source type="image/avif" srcSet="/logo/logo-192.avif" />
                            <source type="image/webp" srcSet="/logo/logo-192.webp" />
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={heroLogo}
                              alt={heroCardTitle}
                              width={144}
                              height={144}
                              fetchPriority="high"
                              loading="eager"
                              decoding="async"
                              className="max-h-32 max-w-32 sm:max-h-36 sm:max-w-36 object-contain drop-shadow-md mx-auto"
                            />
                          </picture>
                        ) : (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={heroLogo}
                            alt={heroCardTitle}
                            width={144}
                            height={144}
                            fetchPriority="high"
                            loading="eager"
                            decoding="async"
                            className="max-h-32 max-w-32 sm:max-h-36 sm:max-w-36 object-contain drop-shadow-md mx-auto"
                          />
                        )}
                      </div>
                      <h3 className="font-extrabold text-xl text-gray-900 tracking-tight">
                        {heroCardTitle}
                      </h3>
                      <p className="text-xs text-emerald-700 font-semibold uppercase tracking-wider mt-1">
                        {heroCardSubtitle}
                      </p>
                      {heroCardQuote && (
                        <div className="mt-4 p-3.5 bg-gray-50 rounded-xl border border-gray-100 text-xs text-gray-700 font-serif italic">
                          &quot;{heroCardQuote}&quot;
                        </div>
                      )}

                      {showHeroCardStats && (box1Title.trim() || box2Title.trim()) && (
                        <div className={`mt-6 grid gap-3 text-center ${box1Title.trim() && box2Title.trim() ? 'grid-cols-2' : 'grid-cols-1 max-w-[220px] mx-auto'}`}>
                          {box1Title.trim() && (
                            <div className="p-3 bg-gray-50 rounded-lg border border-gray-100">
                              {box1Label && <span className="text-[10px] text-gray-400 font-bold uppercase block">{box1Label}</span>}
                              <span className="text-xs font-bold text-gray-900">{box1Title}</span>
                              {box1Tag && <span className="text-[10px] text-emerald-600 font-semibold block mt-0.5">{box1Tag}</span>}
                            </div>
                          )}
                          {box2Title.trim() && (
                            <div className="p-3 bg-gray-50 rounded-lg border border-gray-100">
                              {box2Label && <span className="text-[10px] text-gray-400 font-bold uppercase block">{box2Label}</span>}
                              <span className="text-xs font-bold text-gray-900">{box2Title}</span>
                              {box2Tag && <span className="text-[10px] text-blue-600 font-semibold block mt-0.5">{box2Tag}</span>}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        {/* Dynamic Featured Courses Section */}
        {showFeaturedCourses && featuredCourses.length > 0 && (
          <section className="py-16 bg-white border-b border-gray-100">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-10 gap-4">
                <div>
                  {getField('home_courses_badge', 'LATEST PROGRAMS') && (
                    <Badge variant="success" size="sm" className="mb-2">
                      {getField('home_courses_badge', 'LATEST PROGRAMS')}
                    </Badge>
                  )}
                  <h2 className="text-2xl sm:text-3xl font-extrabold text-gray-900 tracking-tight">
                    {config.courses_section_title || 'Featured Academic Programs & Courses'}
                  </h2>
                  <p className="text-sm text-gray-500 mt-1">
                    {config.courses_section_subtitle || 'Structured career curriculums, diploma courses, and examination preparation.'}
                  </p>
                </div>
                <Link href="/courses">
                  <Button variant="outline" size="sm">
                    {getField('home_courses_btn_text', 'View All Courses')}
                    <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
                  </Button>
                </Link>
              </div>

              <div className="flex flex-wrap justify-center gap-6">
                {featuredCourses.map((c) => (
                  <Card key={c.id} hover className="w-full sm:w-[340px] md:w-[380px] p-6 bg-white border border-gray-200 flex flex-col justify-between text-center">
                    <div className="flex flex-col items-center w-full space-y-2.5">
                      <h3 className="text-base font-bold text-gray-900 text-center">{c.name}</h3>
                      {c.description && (
                        <p className="text-xs text-gray-600 leading-relaxed line-clamp-2 text-center">
                          {c.description}
                        </p>
                      )}
                      <div className="flex items-center justify-center gap-1.5 text-xs text-gray-500 font-medium">
                        <Clock className="w-4 h-4 text-emerald-600" />
                        <span>Duration: {c.duration || 'Flexible'}</span>
                      </div>
                      {c.features && (
                        <CourseHighlightsPanel
                          features={c.features}
                          title="Highlights & Privileges"
                          maxItems={4}
                        />
                      )}
                    </div>

                    <div className="pt-4 border-t border-gray-100 flex items-center justify-between gap-2 mt-4">
                      <div className="text-left">
                        <span className="text-[10px] text-gray-400 font-bold uppercase block">Course Fee</span>
                        <PriceDisplay item={c} size="sm" priceClassName="text-gray-900" />
                      </div>
                      <Link href="/courses">
                        <Button size="sm">Explore</Button>
                      </Link>
                    </div>
                  </Card>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* Core Features Grid */}
        {showFeatures && (
          <section className="py-20 bg-canvas">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="text-center max-w-3xl mx-auto mb-16">
                {getField('features_badge', 'INTEGRATED ARCHITECTURE') && (
                  <Badge variant="success" size="md" className="mb-3">
                    {getField('features_badge', 'INTEGRATED ARCHITECTURE')}
                  </Badge>
                )}
                <h2
                  className="text-3xl font-extrabold tracking-tight"
                  style={{ color: config.color_features_title || 'var(--text-heading, #0f172a)' }}
                >
                  {config.features_title || 'Everything You Need for Learning & Examination'}
                </h2>
                <p
                  className="text-base mt-3"
                  style={{ color: config.color_features_subtitle || 'var(--text-body, #475569)' }}
                >
                  {config.features_subtitle || 'Built to rigorous academic standards with server-authoritative integrity, anti-cheat signals, and offline OMR compatibility.'}
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                {highlights.map((item, idx) => {
                  const Icon = item.icon;
                  return (
                    <Card key={idx} hover className="p-8 bg-white border-gray-200">
                      <div className={`w-12 h-12 rounded-xl flex items-center justify-center mb-5 ${item.color}`}>
                        <Icon className="w-6 h-6" />
                      </div>
                      <h3 className="text-lg font-bold text-gray-900 mb-2">{item.title}</h3>
                      <p className="text-sm text-gray-600 leading-relaxed">{item.description}</p>
                    </Card>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {/* Dynamic CTA Banner */}
        {showCtaBanner && (
          <section
            className="py-16 text-center transition-colors"
            style={{
              backgroundColor: config.color_cta_banner_bg || '#047857',
            }}
          >
            <div className="max-w-4xl mx-auto px-4 sm:px-6">
              <h2
                className="text-2xl sm:text-3xl font-extrabold tracking-tight"
                style={{ color: config.color_cta_banner_title || '#ffffff' }}
              >
                {config.cta_banner_title || 'Ready to Begin Your Educational Journey?'}
              </h2>
              <p
                className="mt-3 text-sm sm:text-base max-w-xl mx-auto"
                style={{ color: config.color_cta_banner_subtitle || '#f0fdf4' }}
              >
                {config.cta_banner_subtitle || 'Join Learn Study Center today. Register online to receive your official Student ID and get access to expert course notes and exams.'}
              </p>
              <div className="mt-8 flex flex-col sm:flex-row justify-center items-center gap-3 sm:gap-4">
                <Link href={config.hero_cta_primary_link || '/register'} className="w-full sm:w-auto">
                  <button
                    type="button"
                    className="w-full sm:w-auto inline-flex items-center justify-center font-semibold text-base px-6 py-2.5 transition-all duration-150 cursor-pointer select-none shadow-sm hover:opacity-95"
                    style={{
                      backgroundColor: config.color_cta_btn_primary_bg || '#ffffff',
                      color: config.color_cta_btn_primary_text || '#047857',
                      border: `${config.cta_btn_primary_border_width || '1px'} solid ${config.color_cta_btn_primary_border || '#ffffff'}`,
                      borderRadius: config.cta_btn_border_radius || config.btn_border_radius || '8px',
                    }}
                  >
                    {config.cta_banner_btn_text || 'Get Started Today'}
                  </button>
                </Link>
                <Link href={config.cta_banner_btn_secondary_link || '/courses'} className="w-full sm:w-auto">
                  <button
                    type="button"
                    className="w-full sm:w-auto inline-flex items-center justify-center font-semibold text-base px-6 py-2.5 transition-all duration-150 cursor-pointer select-none hover:bg-white/10"
                    style={{
                      backgroundColor: config.color_cta_btn_secondary_bg || 'transparent',
                      color: config.color_cta_btn_secondary_text || '#ffffff',
                      border: `${config.cta_btn_secondary_border_width || '2px'} solid ${config.color_cta_btn_secondary_border || '#ffffff'}`,
                      borderRadius: config.cta_btn_border_radius || config.btn_border_radius || '8px',
                    }}
                  >
                    {config.cta_banner_btn_secondary_text || 'Browse Courses'}
                  </button>
                </Link>
              </div>
            </div>
          </section>
        )}
      </main>

      <PublicFooter />
    </div>
  );
}
