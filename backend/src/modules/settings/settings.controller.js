// ============================================================
// LSC ExamHub - System Settings Controller
// ============================================================

const prisma = require('../../config/database');
const { recordAudit } = require('../../services/auditService');
const { assertSafeLink, isSafeLinkForUse } = require('../../utils/linkFilter');

// Default public theme, branding, and full-site CMS settings
const DEFAULT_SETTINGS = {
  // Institutional Identity & Header/Footer Branding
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

  // Visual Theme & Colors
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

  // Section Headlines (Home)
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
  payment_bank_name: 'HDFC Bank',
  payment_branch: 'College Street Branch, Kolkata',
  payment_account_number: '50200012345678',
  payment_ifsc_code: 'HDFC0001234',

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
  login_description: 'Log in using your registered Student ID or email address. All examinations are synchronized with our authoritative evaluation engine.',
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

  // System
  maintenance_mode: 'false',
  allow_student_registration: 'true',
};

// Keys that are publicly readable by anyone visiting the site
const PUBLIC_KEY_PREFIXES = [
  'color_',
  'hero_',
  'site_',
  'top_announcement_',
  'features_',
  'feature',
  'home_',
  'courses_section_',
  'cta_',
  'cta_banner_',
  'btn_',
  'footer_',
  'header_',
  'logo_url',
  'show_',
  'about_',
  'pricing_',
  'contact_',
  'system_name',
  'organization_name',
  'support_email',
  'support_phone',
  'address',
  'upi_id',
  'upi_account_name',
  'payment_',
  'payment_instructions',
  'allow_student_registration',
  'ORG_',
  'login_',
  'session_',
];

const PRIVATE_SECRET_PREFIXES = ['smtp_', 'whatsapp_'];

function isKeyPublic(key) {
  const lower = String(key || '').toLowerCase();
  if (PRIVATE_SECRET_PREFIXES.some((prefix) => lower.startsWith(prefix))) {
    return false;
  }
  return PUBLIC_KEY_PREFIXES.some(prefix => key.startsWith(prefix) || key === prefix);
}

const DEFAULT_CANONICAL_BY_LOWER = new Map(
  Object.keys(DEFAULT_SETTINGS).map((k) => [k.toLowerCase(), k])
);

function canonicalizeSettingKey(key) {
  const raw = String(key || '').trim();
  if (!raw) return '';
  return DEFAULT_CANONICAL_BY_LOWER.get(raw.toLowerCase()) || raw;
}

function invalidateSettingsCache() {
  // Settings are queried directly to keep all worker processes immediately consistent.
}

function normalizeMapEmbedInput(value) {
  const str = String(value ?? '').trim();
  if (!str) return '';
  if (/<iframe/i.test(str)) {
    const srcMatch = str.match(/\bsrc\s*=\s*["']([^"']+)["']/i);
    if (srcMatch && srcMatch[1]) {
      return srcMatch[1].trim();
    }
  }
  return str;
}

async function getSettings(req, res, next) {
  try {
    const isStaff = req.user && ['SUPER_ADMIN', 'ADMIN'].includes(req.user.role);

    const dbSettings = await prisma.systemSetting.findMany({
      where: isStaff ? {} : { isPublic: true },
    });

    // Start with defaults, overlay DB settings mapped to canonical keys (blocking unsafe URL values)
    const settingsMap = { ...DEFAULT_SETTINGS };
    dbSettings.forEach((s) => {
      const targetKey = canonicalizeSettingKey(s.key);
      if (!targetKey) return;
      if (typeof s.value === 'string' && !isSafeLinkForUse(s.value)) {
        settingsMap[targetKey] = '';
      } else {
        settingsMap[targetKey] = s.value;
      }
    });

    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('Vary', 'Authorization');

    // If not staff, filter only public keys
    if (!isStaff) {
      const publicMap = {};
      for (const [k, v] of Object.entries(settingsMap)) {
        if (isKeyPublic(k)) {
          publicMap[k] = v;
        }
      }
      return res.status(200).json({
        success: true,
        data: publicMap,
      });
    }

    return res.status(200).json({
      success: true,
      data: settingsMap,
    });
  } catch (error) {
    next(error);
  }
}

async function updateSetting(req, res, next) {
  try {
    // Check if bulk update format: { settings: { ... } } or array { settings: [ ... ] } or direct object
    let itemsToUpdate = [];

    if (Array.isArray(req.body.settings)) {
      itemsToUpdate = req.body.settings;
    } else if (req.body.settings && typeof req.body.settings === 'object') {
      itemsToUpdate = Object.entries(req.body.settings).map(([key, value]) => ({ key, value }));
    } else if (req.body.key !== undefined) {
      itemsToUpdate = [req.body];
    } else if (typeof req.body === 'object' && Object.keys(req.body).length > 0) {
      itemsToUpdate = Object.entries(req.body).map(([key, value]) => ({ key, value }));
    }

    if (itemsToUpdate.length === 0) {
      return res.status(400).json({ success: false, message: 'No settings provided to update.' });
    }

    // Deduplicate case-insensitively (MySQL utf8mb4_unicode_ci unique key is case-insensitive),
    // preferring canonical keys over legacy uppercase aliases like SUPPORT_EMAIL / PAYMENT_UPI_ID.
    const dedupedByLower = new Map();
    for (const rawItem of itemsToUpdate) {
      if (!rawItem || !rawItem.key) continue;
      const lower = String(rawItem.key).trim().toLowerCase();
      const canonicalKey = canonicalizeSettingKey(rawItem.key);
      const existingEntry = dedupedByLower.get(lower);
      if (!existingEntry || rawItem.key === canonicalKey) {
        dedupedByLower.set(lower, { ...rawItem, key: canonicalKey });
      }
    }

    const existingRows = await prisma.systemSetting.findMany({
      select: { key: true, value: true, isPublic: true, category: true, description: true },
    });
    const existingByLower = new Map(existingRows.map((r) => [r.key.toLowerCase(), r]));

    const savedKeys = [];
    const changedOps = [];

    for (const item of dedupedByLower.values()) {
      const { key, description, isPublic, category } = item;
      let { value } = item;
      if (!key) continue;

      if (key === 'contact_map_embed_url' && value !== undefined && value !== null) {
        value = normalizeMapEmbedInput(value);
      }

      if (value !== undefined && value !== null) {
        const isUrlSetting = /(url|link|website|qr)/i.test(key);
        assertSafeLink(String(value), `Setting "${key}"`, isUrlSetting);
      }

      const normalizedValue = String(value ?? '');
      const isPrivateSecretKey = PRIVATE_SECRET_PREFIXES.some((p) => key.toLowerCase().startsWith(p));
      const determinedPublic = isPrivateSecretKey
        ? false
        : (isPublic !== undefined ? Boolean(isPublic) : isKeyPublic(key));
      const determinedCategory = category || (isPrivateSecretKey ? 'MESSAGING' : (key.startsWith('color_') ? 'THEME' : key.startsWith('hero_') ? 'CONTENT' : 'GENERAL'));

      const existing = existingByLower.get(key.toLowerCase());
      const isUnchanged =
        existing &&
        existing.key === key &&
        existing.value === normalizedValue &&
        existing.isPublic === determinedPublic &&
        existing.category === determinedCategory &&
        (description === undefined || existing.description === description);

      savedKeys.push(key);
      if (isUnchanged) continue;

      changedOps.push({
        whereKey: existing ? existing.key : key,
        key,
        value: normalizedValue,
        description: description || null,
        hasDescription: description !== undefined,
        isPublic: determinedPublic,
        category: determinedCategory,
      });
    }

    // Batch modified upserts cleanly in chunks to avoid MySQL transaction timeouts on shared hosting
    const CHUNK_SIZE = 25;
    for (let i = 0; i < changedOps.length; i += CHUNK_SIZE) {
      const chunk = changedOps.slice(i, i + CHUNK_SIZE);
      await prisma.$transaction(
        chunk.map((op) =>
          prisma.systemSetting.upsert({
            where: { key: op.whereKey },
            update: {
              key: op.key,
              value: op.value,
              ...(op.hasDescription ? { description: op.description } : {}),
              isPublic: op.isPublic,
              category: op.category,
            },
            create: {
              key: op.key,
              value: op.value,
              description: op.description,
              isPublic: op.isPublic,
              category: op.category,
            },
          })
        ),
        { timeout: 20000 }
      );
    }
    invalidateSettingsCache();

    const changedKeys = changedOps.map((op) => op.key);
    const auditKeys = changedKeys.length > 0 ? changedKeys : savedKeys;
    const summaryEntityId =
      auditKeys.length > 5
        ? `${auditKeys.slice(0, 5).join(',')} (+${auditKeys.length - 5})`
        : auditKeys.join(',');

    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.email,
      actorRole: req.user.role,
      action: 'SYSTEM_SETTINGS_UPDATED',
      entityType: 'SETTING',
      entityId: summaryEntityId.slice(0, 180),
      afterState: { updatedKeys: auditKeys },
      req,
    });

    return res.status(200).json({
      success: true,
      message:
        changedKeys.length > 0
          ? `Successfully saved ${changedKeys.length} updated setting(s).`
          : 'All settings are up to date.',
      updatedKeys: savedKeys,
      changedKeys,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Upload Payment QR Code image
 * Accessible by SUPER_ADMIN and ADMIN
 */
async function uploadPaymentQr(req, res, next) {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'QR Code image file is required.',
        code: 'NO_FILE_UPLOADED',
      });
    }

    const qrUrl = `/uploads/branding/${req.file.filename}`;

    // Upsert into system_settings
    await prisma.systemSetting.upsert({
      where: { key: 'payment_qr_code_url' },
      update: { value: qrUrl, isPublic: true },
      create: {
        key: 'payment_qr_code_url',
        value: qrUrl,
        category: 'BRANDING',
        isPublic: true,
        description: 'Official Payment QR Code image path',
      },
    });
    invalidateSettingsCache();

    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.name || 'Admin',
      actorRole: req.user.role,
      action: 'PAYMENT_QR_UPLOADED',
      entityType: 'SETTINGS',
      entityId: 'payment_qr_code_url',
      afterState: { qrUrl },
      req,
    });

    return res.status(200).json({
      success: true,
      message: 'Payment QR Code uploaded successfully.',
      data: { url: qrUrl },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Upload System/Portal Logo image
 * Accessible by SUPER_ADMIN and ADMIN
 */
async function uploadLogo(req, res, next) {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'Logo image file is required.',
        code: 'NO_FILE_UPLOADED',
      });
    }

    const logoUrl = `/uploads/branding/${req.file.filename}`;
    const allowedLogoKeys = new Set([
      'header_logo_url',
      'footer_logo_url',
      'hero_card_logo_url',
      'login_top_logo_url',
      'login_main_logo_url',
      'logo_url',
    ]);
    const targetSettingKey = String(req.body?.settingKey || '').trim();
    if (allowedLogoKeys.has(targetSettingKey)) {
      await prisma.systemSetting.upsert({
        where: { key: targetSettingKey },
        update: { value: logoUrl, isPublic: true, category: 'BRANDING' },
        create: {
          key: targetSettingKey,
          value: logoUrl,
          category: 'BRANDING',
          isPublic: true,
          description: `Uploaded portal logo (${targetSettingKey})`,
        },
      });
    }

    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.name || req.user.email || 'Admin',
      actorRole: req.user.role,
      action: 'LOGO_UPLOADED',
      entityType: 'SETTINGS',
      entityId: targetSettingKey || 'logo_url',
      afterState: { logoUrl, settingKey: targetSettingKey || null },
      req,
    });

    return res.status(200).json({
      success: true,
      message: 'Logo uploaded successfully.',
      data: { url: logoUrl },
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getSettings,
  updateSetting,
  uploadPaymentQr,
  uploadLogo,
};

