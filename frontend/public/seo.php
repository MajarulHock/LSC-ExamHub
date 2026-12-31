<?php
/**
 * LSC ExamHub - Centralized SEO Configuration Registry
 * Learn Study Center (https://learnstudycenter.com)
 */

if (!defined('LSC_SITE_NAME')) {
  define('LSC_SITE_NAME', 'LSC ExamHub — Learn Study Center');
}

if (!defined('LSC_ORG_NAME')) {
  define('LSC_ORG_NAME', 'Learn Study Center');
}

if (!defined('LSC_SITE_MOTTO')) {
  define('LSC_SITE_MOTTO', 'Your education is an investment in yourself and your future');
}

/**
 * Resolve canonical base URL safely.
 */
function lsc_get_base_url(): string {
  $envUrl = getenv('NEXT_PUBLIC_SITE_URL') ?: getenv('SITE_URL');
  if ($envUrl) {
    return rtrim($envUrl, '/');
  }
  if (!empty($_SERVER['HTTP_HOST'])) {
    $isHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (($_SERVER['SERVER_PORT'] ?? '') == '443');
    $scheme = $isHttps ? 'https' : 'http';
    $host = preg_replace('/[^a-zA-Z0-9\.\-:]/', '', $_SERVER['HTTP_HOST']);
    return $scheme . '://' . $host;
  }
  return 'https://learnstudycenter.com';
}

/**
 * Returns SEO metadata registry indexed by public route slug.
 */
function lsc_get_seo_registry(): array {
  return [
    'home' => [
      'path' => '/',
      'title' => 'LSC ExamHub — Learn Study Center | Online Exam, LMS & OMR Platform',
      'description' => 'Premier academic coaching, computer education, digital study notes, online server-timed examinations, and printable 300 DPI OMR processing platform.',
      'keywords' => 'LSC ExamHub, Learn Study Center, online exam platform, LMS, OMR scanner, Kolkata coaching, competitive exam preparation',
      'robots' => 'index, follow',
      'og_type' => 'website',
    ],
    'courses' => [
      'path' => '/courses',
      'title' => 'Courses & Batches — LSC ExamHub | Learn Study Center',
      'description' => 'Explore active academic courses, syllabus modules, class levels, study materials, and flexible batch timings offered at Learn Study Center branches.',
      'keywords' => 'courses, batches, computer applications, academic syllabus, study center admissions',
      'robots' => 'index, follow',
      'og_type' => 'website',
    ],
    'pricing' => [
      'path' => '/pricing',
      'title' => 'Subscription Plans & Pricing — LSC ExamHub | Learn Study Center',
      'description' => 'Compare affordable online examination and study material subscription plans for students across all Learn Study Center branches.',
      'keywords' => 'exam subscription pricing, academic plans, online test series fees',
      'robots' => 'index, follow',
      'og_type' => 'website',
    ],
    'register' => [
      'path' => '/register',
      'title' => 'Online Student Admission & Registration — LSC ExamHub',
      'description' => 'Apply online for Learn Study Center courses and online examination plans, upload admission documents, or track your existing registration status.',
      'keywords' => 'student registration, admission form, track admission, LSC Student ID',
      'robots' => 'index, follow',
      'og_type' => 'website',
    ],
    'about' => [
      'path' => '/about',
      'title' => 'About Learn Study Center — LSC ExamHub Academic Mission',
      'description' => 'Learn about our institutional philosophy, multi-branch examination integrity, OMR evaluation workflows, and student performance analytics.',
      'keywords' => 'about Learn Study Center, academic coaching institute, multi-branch LMS',
      'robots' => 'index, follow',
      'og_type' => 'website',
    ],
    'contact' => [
      'path' => '/contact',
      'title' => 'Contact & Campus Location — LSC ExamHub | Learn Study Center',
      'description' => 'Reach Learn Study Center support, view campus coordinates in Kolkata, or apply to affiliate a Physical or Virtual branch.',
      'keywords' => 'Learn Study Center contact, branch partnership, Kolkata campus support',
      'robots' => 'index, follow',
      'og_type' => 'website',
    ],
    'login' => [
      'path' => '/login',
      'title' => 'Portal Login — LSC ExamHub | Student, Faculty & Admin Access',
      'description' => 'Sign in to LSC ExamHub to access study notes, live online examinations, performance reports, and branch administration tools.',
      'keywords' => 'LSC ExamHub login, student portal sign in, exam portal login',
      'robots' => 'index, nofollow',
      'og_type' => 'website',
    ],
  ];
}

/**
 * Retrieve resolved SEO fields for a given slug.
 */
function lsc_get_page_seo(string $slug = 'home', array $overrides = []): array {
  $registry = lsc_get_seo_registry();
  $entry = $registry[$slug] ?? $registry['home'];
  $baseUrl = lsc_get_base_url();
  $canonical = $overrides['canonical'] ?? ($baseUrl . $entry['path']);
  $image = $overrides['image'] ?? ($baseUrl . '/logo/logo.png');

  return array_merge($entry, [
    'site_name' => LSC_SITE_NAME,
    'canonical' => $canonical,
    'image' => $image,
  ], $overrides);
}
