<?php
/**
 * LSC ExamHub - Local Business & Institutional Branch SEO Registry
 * Learn Study Center
 */

require_once __DIR__ . '/seo.php';

/**
 * Official Primary Institutional NAP (Name, Address, Phone) & Coordinates.
 */
function lsc_get_primary_business_info(): array {
  return [
    'name' => 'Learn Study Center',
    'alternateName' => 'LSC ExamHub',
    'legalName' => 'Learn Study Center',
    'motto' => LSC_SITE_MOTTO,
    'description' => 'Academic coaching center, computer education institute, online examination hub, and OMR assessment platform.',
    'telephone' => '+91-98765-43210',
    'email' => 'support@learnstudycenter.com',
    'url' => lsc_get_base_url(),
    'logo' => lsc_get_base_url() . '/logo/logo.png',
    'streetAddress' => 'Learn Study Center Campus, Knowledge Park',
    'addressLocality' => 'Kolkata',
    'addressRegion' => 'West Bengal',
    'postalCode' => '700001',
    'addressCountry' => 'IN',
    'geo' => [
      'latitude' => 22.5726,
      'longitude' => 88.3639,
    ],
    'openingHours' => 'Mo-Sa 09:00-18:00',
    'priceRange' => '₹₹',
  ];
}

/**
 * Dynamically fetches active branches from the backend public API (no fabricated branches).
 */
function lsc_fetch_active_branches_for_seo(?string $apiBaseUrl = null): array {
  $apiBase = $apiBaseUrl ?: (getenv('NEXT_PUBLIC_API_URL') ?: 'http://localhost:5000/api/v1');
  $endpoint = rtrim($apiBase, '/') . '/branches/public';

  $context = stream_context_create([
    'http' => [
      'method' => 'GET',
      'timeout' => 2,
      'ignore_errors' => true,
      'header' => "Accept: application/json\r\n",
    ],
  ]);

  $raw = @file_get_contents($endpoint, false, $context);
  if ($raw === false) {
    return [];
  }

  $decoded = json_decode($raw, true);
  if (!is_array($decoded) || empty($decoded['success']) || !is_array($decoded['data'] ?? null)) {
    return [];
  }

  return $decoded['data'];
}

/**
 * Renders Local GEO & Business meta tags cleanly.
 */
function lsc_render_local_business_meta(?array $branch = null): string {
  $biz = lsc_get_primary_business_info();
  $city = htmlspecialchars((string) ($branch['city'] ?? $biz['addressLocality']), ENT_QUOTES, 'UTF-8');
  $state = htmlspecialchars((string) ($branch['state'] ?? $biz['addressRegion']), ENT_QUOTES, 'UTF-8');
  $country = htmlspecialchars((string) ($branch['country'] ?? 'IN'), ENT_QUOTES, 'UTF-8');
  $lat = (string) ($biz['geo']['latitude']);
  $lng = (string) ($biz['geo']['longitude']);

  return implode("\n", [
    "<meta name=\"geo.region\" content=\"{$country}-WB\" />",
    "<meta name=\"geo.placename\" content=\"{$city}, {$state}\" />",
    "<meta name=\"geo.position\" content=\"{$lat};{$lng}\" />",
    "<meta name=\"ICBM\" content=\"{$lat}, {$lng}\" />",
  ]);
}
