<?php
/**
 * LSC ExamHub - Individual Location Landing Page Registry & Renderer
 */

require_once __DIR__ . '/location-schema.php';

/**
 * Builds landing page definitions from live registered branches + primary campus.
 */
function lsc_get_location_pages(): array {
  $baseUrl = lsc_get_base_url();
  $biz = lsc_get_primary_business_info();

  $pages = [
    'kolkata-campus' => [
      'slug' => 'kolkata-campus',
      'name' => $biz['name'] . ' — Central Campus',
      'branchCode' => 'HQ-KOL',
      'branchType' => 'PHYSICAL',
      'city' => $biz['addressLocality'],
      'district' => 'Kolkata',
      'state' => $biz['addressRegion'],
      'postalCode' => $biz['postalCode'],
      'country' => 'India',
      'address' => $biz['streetAddress'],
      'email' => $biz['email'],
      'phone' => $biz['telephone'],
      'title' => 'Learn Study Center Kolkata — Courses, Online Exams & OMR Center',
      'description' => 'Visit Learn Study Center HQ in Kolkata for computer education, academic coaching batches, digital study notes, and online examination registration.',
      'canonical' => $baseUrl . '/contact',
    ],
  ];

  $branches = lsc_fetch_active_branches_for_seo();
  foreach ($branches as $branch) {
    $slug = trim((string) ($branch['slug'] ?? ''));
    if ($slug === '') {
      continue;
    }
    $city = (string) ($branch['city'] ?? 'Regional Center');
    $state = (string) ($branch['state'] ?? 'West Bengal');
    $name = (string) ($branch['name'] ?? 'Learn Study Center Branch');

    $pages[$slug] = array_merge($branch, [
      'title' => "{$name} ({$city}) — LSC ExamHub Authorized Center",
      'description' => "Authorized Learn Study Center branch in {$city}, {$state}. Enroll for courses, access notes, and appear for online & OMR exams.",
      'canonical' => $baseUrl . '/register',
    ]);
  }

  return $pages;
}

/**
 * Resolves a single location landing page by slug.
 */
function lsc_resolve_location_page(string $slug): ?array {
  $pages = lsc_get_location_pages();
  return $pages[$slug] ?? null;
}

/**
 * Renders complete SEO + local schema markup for a specific location landing page.
 */
function lsc_render_location_landing_head(string $slug = 'kolkata-campus'): string {
  $page = lsc_resolve_location_page($slug) ?? lsc_resolve_location_page('kolkata-campus');
  $title = htmlspecialchars((string) $page['title'], ENT_QUOTES, 'UTF-8');
  $desc = htmlspecialchars((string) $page['description'], ENT_QUOTES, 'UTF-8');
  $canonical = htmlspecialchars((string) $page['canonical'], ENT_QUOTES, 'UTF-8');

  return implode("\n", [
    "<title>{$title}</title>",
    "<meta name=\"description\" content=\"{$desc}\" />",
    "<link rel=\"canonical\" href=\"{$canonical}\" />",
    lsc_render_local_business_meta($page),
    lsc_render_location_schema($page),
  ]);
}
