<?php
/**
 * LSC ExamHub - Performance & Delivery Configuration Helpers
 */

function lsc_get_performance_config(): array {
  return [
    'enable_gzip' => true,
    'cache_ttl_seconds' => 3600,
    'static_cache_seconds' => 2592000, // 30 days
    'defer_non_critical_js' => true,
    'preconnect_origins' => [
      'https://fonts.googleapis.com',
      'https://fonts.gstatic.com',
    ],
    'preload_styles' => [
      '/critical.css',
    ],
    'preload_images' => [
      '/logo/logo.png',
    ],
  ];
}

/**
 * Enables gzip compression safely when supported and headers have not been sent.
 */
function lsc_enable_output_compression(): void {
  $cfg = lsc_get_performance_config();
  if (!$cfg['enable_gzip'] || headers_sent()) {
    return;
  }
  if (extension_loaded('zlib') && !ini_get('zlib.output_compression')) {
    @ob_start('ob_gzhandler');
  }
}

/**
 * Sends cache-friendly HTTP performance headers.
 */
function lsc_send_performance_headers(int $maxAge = 3600, bool $isPrivate = false): void {
  if (headers_sent()) {
    return;
  }
  $scope = $isPrivate ? 'private, no-store, max-age=0' : "public, max-age={$maxAge}, stale-while-revalidate=60";
  header("Cache-Control: {$scope}");
  header('Vary: Accept-Encoding');
  header('X-DNS-Prefetch-Control: on');
}

/**
 * Outputs preconnect, dns-prefetch, and critical preload resource hints.
 */
function lsc_render_resource_hints(): string {
  $cfg = lsc_get_performance_config();
  $tags = [];

  foreach ($cfg['preconnect_origins'] as $origin) {
    $safe = htmlspecialchars($origin, ENT_QUOTES, 'UTF-8');
    $tags[] = "<link rel=\"dns-prefetch\" href=\"{$safe}\" />";
    $tags[] = "<link rel=\"preconnect\" href=\"{$safe}\" crossorigin />";
  }

  foreach ($cfg['preload_styles'] as $cssPath) {
    $safe = htmlspecialchars($cssPath, ENT_QUOTES, 'UTF-8');
    $tags[] = "<link rel=\"preload\" href=\"{$safe}\" as=\"style\" />";
  }

  foreach ($cfg['preload_images'] as $imgPath) {
    $safe = htmlspecialchars($imgPath, ENT_QUOTES, 'UTF-8');
    $tags[] = "<link rel=\"preload\" href=\"{$safe}\" as=\"image\" />";
  }

  return implode("\n", $tags);
}
