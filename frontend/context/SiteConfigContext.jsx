// ============================================================
// LSC ExamHub - Global Site Configuration & Dynamic Theming Context
// ============================================================

'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api from '../lib/api';

export const DEFAULT_SITE_CONFIG = {
  // Identity & Header/Footer Branding
  system_name: 'LSC ExamHub',
  organization_name: 'Learn Study Center',
  site_motto: 'Your education is an investment in yourself and your future',
  support_email: 'support@learnstudycenter.com',
  support_phone: '+91 98765 43210',
  address: 'Salt Lake Sector V, Kolkata, West Bengal 700091',
  header_logo_url: '/logo/logo.png',
  header_signin_text: 'Sign In',
  header_signin_link: '/login',
  header_register_text: 'Register Student',
  header_register_link: '/register',
  footer_logo_url: '/logo/logo.png',
  footer_registered_badge: 'Government Registered Educational Institute',
  footer_about_text: 'Premier academic coaching & computer education institution dedicated to conceptual mastery and examination excellence.',
  footer_copyright: '© 2026 Learn Study Center. All rights reserved.',

  // Top Announcement Bar
  top_announcement_enabled: 'true',
  top_announcement_text: '🎉 Admissions Open for 2026 Batch — Official Academic Examination Portal',
  top_announcement_bg: '#065f46',
  top_announcement_text_color: '#ffffff',

  // Section Show/Hide Toggles (Granular part-by-part control)
  show_header_announcement: 'true',
  show_header_links: 'true',
  show_header_buttons: 'true',
  show_home_hero: 'true',
  show_home_hero_stats: 'true',
  show_home_hero_card: 'true',
  show_home_hero_card_stats: 'true',
  show_home_featured_courses: 'true',
  show_home_features: 'true',
  show_home_exam_preview: 'true',
  show_home_cta_banner: 'true',
  show_courses_header: 'true',
  show_pricing_header: 'true',
  show_pricing_cards: 'true',
  show_pricing_upi_card: 'true',
  show_about_header: 'true',
  show_about_philosophy: 'true',
  show_about_stats: 'true',
  show_about_values: 'true',
  show_contact_header: 'true',
  show_contact_info: 'true',
  show_contact_upi: 'true',
  show_contact_form: 'true',
  show_contact_map: 'true',
  show_footer_brand: 'true',
  show_footer_links: 'true',
  show_footer_features: 'true',
  show_footer_contact: 'true',
  show_footer_copyright: 'true',

  // Hero Section (Home)
  hero_badge_text: 'Welcome to Learn Study Center',
  hero_title: 'Modern Academic Excellence & Examination Management',
  hero_subtitle: 'Combining structured course learning, secure online examinations, automated grading, and high-accuracy OMR sheet processing into one unified platform.',
  hero_cta_primary_text: 'Enroll as a Student',
  hero_cta_primary_link: '/register',
  hero_cta_secondary_text: 'Student & Staff Sign In',
  hero_cta_secondary_link: '/login',
  hero_trust_1: 'Role-Based Security',
  hero_trust_2: 'Government Registered',
  hero_trust_3: '1,000+ Students',
  hero_card_logo_url: '',
  hero_card_title: '',
  hero_card_subtitle: '',
  hero_card_quote: '',
  hero_card_box1_label: 'Next Exam',
  hero_card_box1_title: 'Computer Science 101',
  hero_card_box1_tag: 'Live Assessment',
  hero_card_box2_label: 'Avg Accuracy',
  hero_card_box2_title: '88.4% Top Tier',
  hero_card_box2_tag: 'Verified Results',

  // Visual Theme & Button Colors
  color_primary: '#047857',
  color_primary_hover: '#065f46',
  color_secondary: '#2563eb',
  color_btn_primary_bg: '#047857',
  color_btn_primary_text: '#ffffff',
  color_btn_primary_hover: '#065f46',
  color_btn_secondary_bg: '#ffffff',
  color_btn_secondary_text: '#374151',
  color_bg_canvas: '#F7F8FA',
  color_bg_hero: '#f0fdf4',
  color_bg_navbar: '#ffffff',
  color_bg_footer: '#111827',
  color_text_heading: '#0f172a',
  color_text_body: '#475569',

  // Button Geometry & Border Properties
  btn_border_radius: '8px',
  btn_primary_border_color: '#047857',
  btn_primary_border_width: '1px',
  btn_secondary_border_color: '#d1d5db',
  btn_secondary_border_width: '1px',
  color_btn_secondary_hover: '#f3f4f6',
  color_btn_secondary_hover_text: '#111827',

  // Section Typography Colors
  color_hero_title: '#0f172a',
  color_hero_subtitle: '#475569',
  color_hero_badge_bg: '#ffffff',
  color_hero_badge_text: '#047857',
  color_features_title: '#0f172a',
  color_features_subtitle: '#475569',

  // CTA Banner Colors & Button Properties
  color_cta_banner_bg: '#047857',
  color_cta_banner_title: '#ffffff',
  color_cta_banner_subtitle: '#f0fdf4',
  color_cta_btn_primary_bg: '#ffffff',
  color_cta_btn_primary_text: '#047857',
  color_cta_btn_primary_border: '#ffffff',
  cta_btn_primary_border_width: '1px',
  color_cta_btn_secondary_bg: 'transparent',
  color_cta_btn_secondary_text: '#ffffff',
  color_cta_btn_secondary_border: '#ffffff',
  cta_btn_secondary_border_width: '2px',
  cta_banner_btn_secondary_text: 'Browse Courses',
  cta_banner_btn_secondary_link: '/courses',
  cta_btn_border_radius: '8px',

  // Content Sections (Home)
  home_courses_badge: 'LATEST PROGRAMS',
  home_courses_btn_text: 'View All Courses',
  features_badge: 'INTEGRATED ARCHITECTURE',
  features_title: 'Everything You Need for Learning & Examination',
  features_subtitle: 'Built to rigorous academic standards with server-authoritative integrity, anti-cheat signals, and offline OMR compatibility.',
  feature1_title: 'Centralized Learning & Notes',
  feature1_desc: 'Structured course curriculum with chapter-wise high-yield PDF study materials and video lectures.',
  feature2_title: 'Online Examination Engine',
  feature2_desc: 'Real-time assessment platform with authoritative server timers, autosave, and anti-cheat monitoring.',
  feature3_title: 'Automated MCQ Evaluation',
  feature3_desc: 'Immediate authoritative grading with negative marks calculation and comprehensive question breakdowns.',
  feature4_title: 'Printable OMR & Scanning',
  feature4_desc: 'Generate standardized A4 bubble sheets and scan completed submissions with dual-panel verification.',
  feature5_title: 'Performance Analytics',
  feature5_desc: 'Visualize score trends over time, subject-wise strengths and weaknesses, and historical attempt rankings.',
  feature6_title: 'Controlled Retake Management',
  feature6_desc: 'Transparent administrative workflow allowing students to request retakes with verified extra time.',
  courses_section_title: 'Featured Academic Programs & Courses',
  courses_section_subtitle: 'Structured career curriculums, diploma courses, and examination preparation.',
  cta_banner_title: 'Ready to Begin Your Educational Journey?',
  cta_banner_subtitle: 'Join Learn Study Center today. Register online to receive your official Student ID and get access to expert course notes and exams.',
  cta_banner_btn_text: 'Get Started Today',

  // About Us Page CMS
  about_badge: 'ACADEMIC MISSION',
  about_title: 'About Learn Study Center',
  about_subtitle: 'Empowering students with structured educational materials, conceptual depth, and standardized examination methodologies for lifelong achievement.',
  about_story_title: 'Our Institutional Philosophy',
  about_quote: 'Your education is an investment in yourself and your future.',
  about_story: 'Founded with a dedication to academic rigor, Learn Study Center bridges modern digital education with disciplined examination protocols. Our curriculum prepares students across Computer Science, Information Technology, and Professional Vocations.',
  about_stat1_val: '100%',
  about_stat1_lbl: 'Objective Grading',
  about_stat2_val: '50K+',
  about_stat2_lbl: 'Exams Conducted',
  about_stat3_val: '99.8%',
  about_stat3_lbl: 'OMR Precision',
  about_val1_title: 'Uncompromising Integrity',
  about_val1_desc: 'Server-side authoritative evaluation guarantees mathematical correctness and prevents score manipulation.',
  about_val2_title: 'Curated Notes & Media',
  about_val2_desc: 'Faculty-approved study resources structured by course, subject, and chapter for optimal retention.',
  about_val3_title: 'Verified Assessment',
  about_val3_desc: 'Dual-panel bubble inspection and authoritative server timers ensure zero tampering.',

  // Subscription Plans / Pricing Page CMS
  pricing_badge: 'SUBSCRIPTION & ADMISSION',
  pricing_title: 'Transparent, Subscription-Controlled Education',
  pricing_subtitle: 'Select a plan tailored to your learning goals. All payments are verified securely by our administrative office.',
  pricing_plan1_name: 'Basic Academic Plan',
  pricing_plan1_price: '₹999',
  pricing_plan1_period: '3 Months Duration',
  pricing_plan1_desc: 'Ideal for foundational study, core chapter notes, and practice tests.',
  pricing_plan2_name: 'Standard Pro Plan',
  pricing_plan2_price: '₹1,999',
  pricing_plan2_period: '6 Months Duration',
  pricing_plan2_desc: 'Our most comprehensive plan for diploma & semester exam candidates.',
  pricing_plan3_name: 'Premium Career Mastery',
  pricing_plan3_price: '₹3,499',
  pricing_plan3_period: '12 Months (1 Full Year)',
  pricing_plan3_desc: 'Complete all-access pass for academic certification and career placement.',

  // Contact Page & Google Map CMS
  contact_badge: 'CAMPUS & SUPPORT',
  contact_title: 'Get in Touch with Our Academic Team',
  contact_subtitle: 'Have questions regarding admissions, subscription verification, examination schedules, or offline payment? We are here to assist.',
  contact_hours_title: 'Working Hours',
  contact_hours_text: 'Monday - Saturday: 9:00 AM to 7:00 PM IST (Closed Sundays & National Holidays)',
  contact_map_query: 'Salt Lake Sector V, Kolkata, West Bengal 700091',
  contact_map_embed_url: '',

  // Examination defaults
  default_passing_percentage: '40',
  max_tab_switches_allowed: '3',
  strict_fullscreen_required: 'true',
  instant_mcq_results: 'true',
  allow_retake_requests: 'true',

  // UPI & Payments
  upi_id: 'learnstudycenter@oksbi',
  upi_account_name: 'Learn Study Center Educational Trust',
  payment_instructions: 'Pay via any UPI app (Google Pay, PhonePe, Paytm). Enter your 12-digit UTR/Transaction ID and attach receipt screenshot.',
  manual_payment_expiry_hours: '48',
  payment_qr_code_url: '',
  payment_qr_code_enabled: 'true',
  payment_dynamic_qr_enabled: 'true',
  payment_upi_id: 'learnstudycenter@oksbi',
  payment_account_name: 'Learn Study Center Educational Trust',

  // Sign In Portal CMS & Developer Accounts Control
  show_login_left_panel: 'true',
  login_show_dev_accounts: 'false',
  login_dev_accounts_default_expanded: 'false',
  login_brand_title: 'LEARN STUDY CENTER',
  login_brand_subtitle: 'LSC ExamHub',
  login_top_logo_url: '/logo/logo.png',
  login_main_logo_url: '/logo/logo.png',
  login_show_main_logo: 'true',
  login_title: 'Unified Portal for Students, Teachers & Examination Officers',
  login_quote: 'Your education is an investment in yourself and your future.',
  login_show_quote: 'true',
  login_description: 'Log in using your registered Student ID (e.g. LSC2026-000001) or email address. All examinations are synchronized with our authoritative evaluation engine.',
  login_bg_gradient_from: '#064e3b',
  login_bg_gradient_via: '#022c22',
  login_bg_gradient_to: '#030712',
  login_glow_color: '#047857',
  login_title_color: '#ffffff',
  login_quote_color: '#a7f3d0',
  login_quote_border_color: '#10b981',
  login_description_color: '#9ca3af',
  login_brand_title_color: '#ffffff',
  login_brand_subtitle_color: '#34d399',

  // Session Security & Inactivity Timeout
  session_inactivity_timeout_minutes: '60',
  session_logout_on_browser_close: 'true',
};

const SiteConfigContext = createContext({
  config: DEFAULT_SITE_CONFIG,
  loading: false,
  updateLocalConfig: () => {},
  reloadConfig: async () => {},
});

const SITE_CONFIG_CACHE_KEY = 'lsc_site_config_cache_v1';

export function SiteConfigProvider({ children }) {
  const [config, setConfig] = useState(DEFAULT_SITE_CONFIG);
  const [loading, setLoading] = useState(true);

  // Apply CSS variables dynamically to document root
  const applyCssVariables = useCallback((cfg) => {
    if (typeof window === 'undefined') return;
    const root = document.documentElement;

    const cssMap = {
      '--btn-primary-bg': cfg.color_btn_primary_bg,
      '--btn-primary-text': cfg.color_btn_primary_text,
      '--btn-primary-hover': cfg.color_btn_primary_hover,
      '--btn-primary-border-color': cfg.btn_primary_border_color || cfg.color_btn_primary_bg,
      '--btn-primary-border-width': cfg.btn_primary_border_width || '1px',
      '--btn-secondary-bg': cfg.color_btn_secondary_bg,
      '--btn-secondary-text': cfg.color_btn_secondary_text,
      '--btn-secondary-border-color': cfg.btn_secondary_border_color || '#d1d5db',
      '--btn-secondary-border-width': cfg.btn_secondary_border_width || '1px',
      '--btn-secondary-hover': cfg.color_btn_secondary_hover || '#f3f4f6',
      '--btn-secondary-hover-text': cfg.color_btn_secondary_hover_text || '#111827',
      '--btn-border-radius': cfg.btn_border_radius || '8px',
      '--canvas': cfg.color_bg_canvas,
      '--hero-bg': cfg.color_bg_hero,
      '--navbar-bg': cfg.color_bg_navbar,
      '--footer-bg': cfg.color_bg_footer,
      '--color-primary': cfg.color_primary,
      '--color-primary-hover': cfg.color_primary_hover,
      '--color-secondary': cfg.color_secondary,
      '--text-heading': cfg.color_text_heading,
      '--text-body': cfg.color_text_body,
      '--hero-title-color': cfg.color_hero_title || cfg.color_text_heading,
      '--hero-subtitle-color': cfg.color_hero_subtitle || cfg.color_text_body,
      '--hero-badge-bg': cfg.color_hero_badge_bg || '#ffffff',
      '--hero-badge-text': cfg.color_hero_badge_text || cfg.color_primary || '#047857',
      '--features-title-color': cfg.color_features_title || cfg.color_text_heading,
      '--features-subtitle-color': cfg.color_features_subtitle || cfg.color_text_body,
      '--cta-banner-bg': cfg.color_cta_banner_bg || cfg.color_primary || '#047857',
      '--cta-banner-title': cfg.color_cta_banner_title || '#ffffff',
      '--cta-banner-subtitle': cfg.color_cta_banner_subtitle || '#f0fdf4',
    };

    for (const [varName, varVal] of Object.entries(cssMap)) {
      if (varVal) {
        root.style.setProperty(varName, varVal);
      }
    }
  }, []);

  const loadConfig = useCallback(async () => {
    try {
      if (typeof window !== 'undefined') {
        try {
          const cachedRaw = localStorage.getItem(SITE_CONFIG_CACHE_KEY);
          if (cachedRaw) {
            const parsed = JSON.parse(cachedRaw);
            if (parsed && typeof parsed === 'object') {
              const cachedMerged = { ...DEFAULT_SITE_CONFIG, ...parsed };
              setConfig(cachedMerged);
              applyCssVariables(cachedMerged);
              setLoading(false);
            }
          }
        } catch (_) {}
      }

      const res = await api.request('/settings', {
        method: 'GET',
        cache: 'no-store',
        headers: {
          'Cache-Control': 'no-cache',
          Pragma: 'no-cache',
        },
      });
      if (res.success && res.data) {
        const merged = { ...DEFAULT_SITE_CONFIG, ...res.data };
        setConfig(merged);
        applyCssVariables(merged);
        if (typeof window !== 'undefined') {
          try {
            localStorage.setItem(SITE_CONFIG_CACHE_KEY, JSON.stringify(res.data));
          } catch (_) {}
        }
      }
    } catch (err) {
      console.warn('Could not load dynamic site configuration, using defaults:', err.message);
      applyCssVariables(DEFAULT_SITE_CONFIG);
    } finally {
      setLoading(false);
    }
  }, [applyCssVariables]);

  useEffect(() => {
    loadConfig();
    if (typeof window === 'undefined') return;

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        loadConfig();
      }
    };
    const handleStorageSync = (e) => {
      if (e.key === SITE_CONFIG_CACHE_KEY && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          if (parsed && typeof parsed === 'object') {
            const merged = { ...DEFAULT_SITE_CONFIG, ...parsed };
            setConfig(merged);
            applyCssVariables(merged);
          }
        } catch (_) {}
      }
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('storage', handleStorageSync);
    return () => {
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('storage', handleStorageSync);
    };
  }, [loadConfig, applyCssVariables]);

  // Allows instant live preview in admin settings without waiting for network request
  const updateLocalConfig = useCallback((partial) => {
    setConfig((prev) => {
      const updated = { ...prev, ...partial };
      applyCssVariables(updated);
      return updated;
    });
  }, [applyCssVariables]);

  return (
    <SiteConfigContext.Provider
      value={{
        config,
        loading,
        updateLocalConfig,
        reloadConfig: loadConfig,
      }}
    >
      {children}
    </SiteConfigContext.Provider>
  );
}

export function useSiteConfig() {
  const context = useContext(SiteConfigContext);
  if (!context) {
    return {
      config: DEFAULT_SITE_CONFIG,
      loading: false,
      updateLocalConfig: () => {},
      reloadConfig: async () => {},
    };
  }
  return context;
}
