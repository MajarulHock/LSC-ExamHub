<?php
/**
 * LSC ExamHub - IndexNow Search Notification Utility
 * Notifies participating search engines (Bing, Yandex, etc.) when public URLs are updated.
 */

require_once __DIR__ . '/seo.php';

/**
 * Resolves IndexNow API key from environment configuration.
 */
function lsc_get_indexnow_key(): string {
  return trim((string) (getenv('INDEXNOW_KEY') ?: ''));
}

/**
 * Filters URLs so only same-origin public URLs are submitted to IndexNow.
 */
function lsc_sanitize_indexnow_urls(array $urls, string $baseUrl): array {
  $parsedBase = parse_url($baseUrl);
  $host = strtolower((string) ($parsedBase['host'] ?? ''));
  $valid = [];

  foreach ($urls as $raw) {
    $url = trim((string) $raw);
    if ($url === '') {
      continue;
    }
    if (strpos($url, '/') === 0) {
      $url = rtrim($baseUrl, '/') . $url;
    }
    $parts = parse_url($url);
    $scheme = strtolower((string) ($parts['scheme'] ?? ''));
    $uHost = strtolower((string) ($parts['host'] ?? ''));
    if (in_array($scheme, ['http', 'https'], true) && $uHost === $host) {
      $valid[] = $url;
    }
  }

  return array_values(array_unique($valid));
}

/**
 * Submits changed public URLs to https://api.indexnow.org/indexnow
 */
function lsc_indexnow_submit_urls(array $urls, ?string $apiKey = null): array {
  $key = trim((string) ($apiKey ?: lsc_get_indexnow_key()));
  if ($key === '') {
    return [
      'success' => false,
      'status' => 400,
      'message' => 'INDEXNOW_KEY is not configured.',
      'submittedCount' => 0,
    ];
  }

  $baseUrl = lsc_get_base_url();
  $host = (string) (parse_url($baseUrl, PHP_URL_HOST) ?: 'learnstudycenter.com');
  $cleanUrls = lsc_sanitize_indexnow_urls($urls, $baseUrl);

  if (empty($cleanUrls)) {
    return [
      'success' => false,
      'status' => 400,
      'message' => 'No valid same-host URLs provided for IndexNow submission.',
      'submittedCount' => 0,
    ];
  }

  $payload = json_encode([
    'host' => $host,
    'key' => $key,
    'keyLocation' => rtrim($baseUrl, '/') . "/{$key}.txt",
    'urlList' => $cleanUrls,
  ], JSON_UNESCAPED_SLASHES);

  $context = stream_context_create([
    'http' => [
      'method' => 'POST',
      'header' => "Content-Type: application/json; charset=utf-8\r\nAccept: application/json\r\n",
      'content' => $payload,
      'timeout' => 5,
      'ignore_errors' => true,
    ],
  ]);

  $responseBody = @file_get_contents('https://api.indexnow.org/indexnow', false, $context);
  $statusLine = $http_response_header[0] ?? 'HTTP/1.1 503 Service Unavailable';
  preg_match('/\s(\d{3})\s/', $statusLine, $matches);
  $statusCode = isset($matches[1]) ? (int) $matches[1] : 0;

  return [
    'success' => $statusCode >= 200 && $statusCode < 300,
    'status' => $statusCode,
    'submittedCount' => count($cleanUrls),
    'urls' => $cleanUrls,
    'response' => $responseBody === false ? null : $responseBody,
  ];
}
