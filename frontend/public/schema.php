<?php
/**
 * LSC ExamHub - Schema.org JSON-LD Structured Data Generator
 */

require_once __DIR__ . '/seo.php';

function lsc_get_organization_schema(): array {
  $baseUrl = lsc_get_base_url();
  return [
    '@context' => 'https://schema.org',
    '@type' => 'EducationalOrganization',
    'name' => 'Learn Study Center',
    'alternateName' => 'LSC ExamHub',
    'url' => $baseUrl,
    'logo' => $baseUrl . '/logo/logo.png',
    'description' => 'Premier academic coaching and computer education institution with online examination engine, digital study materials, and OMR assessment platform.',
    'slogan' => 'Your education is an investment in yourself and your future',
    'email' => 'support@learnstudycenter.com',
    'telephone' => '+91-98765-43210',
    'address' => [
      '@type' => 'PostalAddress',
      'streetAddress' => 'Learn Study Center Campus, Knowledge Park',
      'addressLocality' => 'Kolkata',
      'addressRegion' => 'West Bengal',
      'addressCountry' => 'IN',
    ],
  ];
}

function lsc_get_website_schema(): array {
  $baseUrl = lsc_get_base_url();
  return [
    '@context' => 'https://schema.org',
    '@type' => 'WebSite',
    'name' => 'LSC ExamHub — Learn Study Center',
    'url' => $baseUrl,
    'inLanguage' => 'en-IN',
    'publisher' => [
      '@type' => 'EducationalOrganization',
      'name' => 'Learn Study Center',
    ],
  ];
}

function lsc_get_course_catalog_schema(): array {
  $baseUrl = lsc_get_base_url();
  return [
    '@context' => 'https://schema.org',
    '@type' => 'WebPage',
    'name' => 'Courses & Batches — LSC ExamHub',
    'url' => $baseUrl . '/courses',
    'description' => 'Academic courses, computer education batches, digital notes, and examination preparation programs.',
    'isPartOf' => [
      '@type' => 'WebSite',
      'url' => $baseUrl,
    ],
  ];
}

function lsc_get_breadcrumb_schema(array $items): array {
  $list = [];
  foreach (array_values($items) as $index => $item) {
    $list[] = [
      '@type' => 'ListItem',
      'position' => $index + 1,
      'name' => (string) ($item['name'] ?? ''),
      'item' => (string) ($item['url'] ?? ''),
    ];
  }

  return [
    '@context' => 'https://schema.org',
    '@type' => 'BreadcrumbList',
    'itemListElement' => $list,
  ];
}

function lsc_render_json_ld(string $slug = 'home'): string {
  $schemas = [
    lsc_get_organization_schema(),
    lsc_get_website_schema(),
  ];

  if ($slug === 'courses') {
    $schemas[] = lsc_get_course_catalog_schema();
  }

  $baseUrl = lsc_get_base_url();
  $seo = lsc_get_page_seo($slug);
  $crumbs = [['name' => 'Home', 'url' => $baseUrl . '/']];
  if ($seo['path'] !== '/') {
    $crumbs[] = ['name' => $seo['title'], 'url' => $seo['canonical']];
  }
  $schemas[] = lsc_get_breadcrumb_schema($crumbs);

  $out = [];
  foreach ($schemas as $schema) {
    $encoded = json_encode($schema, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
    if ($encoded !== false) {
      $out[] = "<script type=\"application/ld+json\">\n{$encoded}\n</script>";
    }
  }
  return implode("\n", $out);
}
