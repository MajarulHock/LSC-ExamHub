<?php
/**
 * LSC ExamHub - Location-Specific Schema.org JSON-LD Generator
 */

require_once __DIR__ . '/local-seo.php';

/**
 * Builds structured EducationalOrganization + LocalBusiness JSON-LD for HQ or a specific branch.
 */
function lsc_build_location_schema(?array $branch = null): array {
  $biz = lsc_get_primary_business_info();
  $baseUrl = lsc_get_base_url();

  $name = !empty($branch['name']) ? (string) $branch['name'] : $biz['name'];
  $branchCode = !empty($branch['branchCode']) ? (string) $branch['branchCode'] : null;
  $branchType = strtoupper((string) ($branch['branchType'] ?? 'PHYSICAL'));
  $email = !empty($branch['email']) ? (string) $branch['email'] : $biz['email'];
  $telephone = !empty($branch['phone']) ? (string) $branch['phone'] : $biz['telephone'];
  $street = !empty($branch['address']) ? (string) $branch['address'] : $biz['streetAddress'];
  $city = !empty($branch['city']) ? (string) $branch['city'] : $biz['addressLocality'];
  $district = !empty($branch['district']) ? (string) $branch['district'] : null;
  $state = !empty($branch['state']) ? (string) $branch['state'] : $biz['addressRegion'];
  $postalCode = !empty($branch['postalCode']) ? (string) $branch['postalCode'] : $biz['postalCode'];
  $country = !empty($branch['country']) ? (string) $branch['country'] : 'IN';

  $schema = [
    '@context' => 'https://schema.org',
    '@type' => ['EducationalOrganization', 'LocalBusiness'],
    'name' => $name,
    'alternateName' => 'LSC ExamHub' . ($branchCode ? " ({$branchCode})" : ''),
    'url' => !empty($branch['slug']) ? ($baseUrl . '/branches/' . rawurlencode((string) $branch['slug'])) : $baseUrl,
    'logo' => $biz['logo'],
    'email' => $email,
    'telephone' => $telephone,
    'priceRange' => $biz['priceRange'],
    'address' => array_filter([
      '@type' => 'PostalAddress',
      'streetAddress' => $street,
      'addressLocality' => $city,
      'addressRegion' => $district ? "{$district}, {$state}" : $state,
      'postalCode' => $postalCode,
      'addressCountry' => $country,
    ]),
    'openingHoursSpecification' => [
      [
        '@type' => 'OpeningHoursSpecification',
        'dayOfWeek' => ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
        'opens' => '09:00',
        'closes' => '18:00',
      ],
    ],
    'additionalType' => $branchType === 'VIRTUAL'
      ? 'https://schema.org/OnlineBusiness'
      : 'https://schema.org/EducationalOrganization',
  ];

  if (empty($branch)) {
    $schema['geo'] = [
      '@type' => 'GeoCoordinates',
      'latitude' => $biz['geo']['latitude'],
      'longitude' => $biz['geo']['longitude'],
    ];
  }

  return $schema;
}

/**
 * Renders the location Schema.org JSON-LD <script> element.
 */
function lsc_render_location_schema(?array $branch = null): string {
  $json = json_encode(lsc_build_location_schema($branch), JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
  return $json !== false ? "<script type=\"application/ld+json\">\n{$json}\n</script>" : '';
}
