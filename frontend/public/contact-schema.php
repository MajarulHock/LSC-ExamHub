<?php
/**
 * LSC ExamHub - Business Contact Schema.org Generator
 */

require_once __DIR__ . '/local-seo.php';

/**
 * Builds structured ContactPage & Organization ContactPoint JSON-LD.
 */
function lsc_get_contact_page_schema(): array {
  $biz = lsc_get_primary_business_info();
  $baseUrl = lsc_get_base_url();

  return [
    '@context' => 'https://schema.org',
    '@type' => 'ContactPage',
    'name' => 'Contact Learn Study Center — LSC ExamHub',
    'url' => $baseUrl . '/contact',
    'mainEntity' => [
      '@type' => 'EducationalOrganization',
      'name' => $biz['name'],
      'alternateName' => $biz['alternateName'],
      'url' => $baseUrl,
      'logo' => $biz['logo'],
      'email' => $biz['email'],
      'telephone' => $biz['telephone'],
      'address' => [
        '@type' => 'PostalAddress',
        'streetAddress' => $biz['streetAddress'],
        'addressLocality' => $biz['addressLocality'],
        'addressRegion' => $biz['addressRegion'],
        'postalCode' => $biz['postalCode'],
        'addressCountry' => $biz['addressCountry'],
      ],
      'contactPoint' => [
        [
          '@type' => 'ContactPoint',
          'contactType' => 'admissions and student support',
          'telephone' => $biz['telephone'],
          'email' => $biz['email'],
          'areaServed' => 'IN',
          'availableLanguage' => ['English', 'Bengali', 'Hindi'],
        ],
        [
          '@type' => 'ContactPoint',
          'contactType' => 'branch partnership inquiries',
          'telephone' => $biz['telephone'],
          'email' => $biz['email'],
          'areaServed' => 'IN',
          'availableLanguage' => ['English', 'Bengali', 'Hindi'],
        ],
      ],
    ],
  ];
}

/**
 * Outputs JSON-LD ContactPage script tag.
 */
function lsc_render_contact_schema(): string {
  $json = json_encode(lsc_get_contact_page_schema(), JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
  return $json !== false ? "<script type=\"application/ld+json\">\n{$json}\n</script>" : '';
}
