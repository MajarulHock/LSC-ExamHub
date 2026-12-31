<?php
/**
 * LSC ExamHub - Institutional Service Area Definitions & Schema
 */

require_once __DIR__ . '/local-seo.php';

/**
 * Returns geographic & online service areas covered by Learn Study Center.
 */
function lsc_get_service_areas(): array {
  $areas = [
    [
      'type' => 'City',
      'name' => 'Kolkata',
      'region' => 'West Bengal',
      'country' => 'India',
      'mode' => 'PHYSICAL_AND_VIRTUAL',
    ],
    [
      'type' => 'AdministrativeArea',
      'name' => 'South 24 Parganas',
      'region' => 'West Bengal',
      'country' => 'India',
      'mode' => 'PHYSICAL_AND_VIRTUAL',
    ],
    [
      'type' => 'AdministrativeArea',
      'name' => 'North 24 Parganas',
      'region' => 'West Bengal',
      'country' => 'India',
      'mode' => 'PHYSICAL_AND_VIRTUAL',
    ],
    [
      'type' => 'State',
      'name' => 'West Bengal',
      'region' => 'West Bengal',
      'country' => 'India',
      'mode' => 'PHYSICAL_AND_VIRTUAL',
    ],
    [
      'type' => 'Country',
      'name' => 'India',
      'region' => 'Pan-India Online Examinations & Virtual Branches',
      'country' => 'India',
      'mode' => 'VIRTUAL_AND_AFFILIATED',
    ],
  ];

  // Append active dynamic branch cities from backend without fabricating entries
  $liveBranches = lsc_fetch_active_branches_for_seo();
  $seenCities = ['kolkata'];
  foreach ($liveBranches as $branch) {
    $city = trim((string) ($branch['city'] ?? ''));
    if ($city !== '' && !in_array(strtolower($city), $seenCities, true)) {
      $seenCities[] = strtolower($city);
      $areas[] = [
        'type' => 'City',
        'name' => $city,
        'region' => (string) ($branch['state'] ?? 'West Bengal'),
        'country' => (string) ($branch['country'] ?? 'India'),
        'mode' => strtoupper((string) ($branch['branchType'] ?? 'PHYSICAL')),
      ];
    }
  }

  return $areas;
}

/**
 * Generates Schema.org Educational Service JSON-LD with areaServed mappings.
 */
function lsc_get_service_area_schema(): array {
  $biz = lsc_get_primary_business_info();
  $areas = lsc_get_service_areas();

  $areaServed = array_map(function ($a) {
    return [
      '@type' => $a['type'],
      'name' => $a['name'],
    ];
  }, $areas);

  return [
    '@context' => 'https://schema.org',
    '@type' => 'Service',
    'serviceType' => 'Academic Coaching, Computer Education, Online Examination & OMR Assessment',
    'provider' => [
      '@type' => 'EducationalOrganization',
      'name' => $biz['name'],
      'url' => $biz['url'],
    ],
    'areaServed' => $areaServed,
  ];
}

function lsc_render_service_area_schema(): string {
  $json = json_encode(lsc_get_service_area_schema(), JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
  return $json !== false ? "<script type=\"application/ld+json\">\n{$json}\n</script>" : '';
}
