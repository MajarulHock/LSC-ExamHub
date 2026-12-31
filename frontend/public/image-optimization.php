<?php
/**
 * LSC ExamHub - Optimized Image Delivery & Dimension Helpers
 */

function lsc_get_image_config(): array {
  return [
    'max_student_doc_kb' => 200,
    'max_material_image_kb' => 1024,
    'default_loading' => 'lazy',
    'default_decoding' => 'async',
    'allowed_formats' => ['webp', 'avif', 'jpeg', 'jpg', 'png'],
  ];
}

/**
 * Safely resolves image dimensions inside the public root to avoid layout shifts (CLS).
 */
function lsc_image_dimensions(string $relativePath): ?array {
  $cleanRel = ltrim(str_replace(['..', '\\'], ['', '/'], $relativePath), '/');
  $fullPath = __DIR__ . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $cleanRel);
  if (!is_file($fullPath)) {
    return null;
  }
  $info = @getimagesize($fullPath);
  if (!is_array($info) || empty($info[0]) || empty($info[1])) {
    return null;
  }
  return [
    'width' => (int) $info[0],
    'height' => (int) $info[1],
    'mime' => (string) ($info['mime'] ?? 'image/png'),
  ];
}

/**
 * Renders an optimized <img> tag with lazy loading, async decoding, and intrinsic dimensions.
 */
function lsc_render_optimized_img(string $src, string $alt, array $attrs = []): string {
  $safeSrc = htmlspecialchars($src, ENT_QUOTES, 'UTF-8');
  $safeAlt = htmlspecialchars($alt, ENT_QUOTES, 'UTF-8');
  $isHero = !empty($attrs['priority']) || (($attrs['fetchpriority'] ?? '') === 'high');

  $loading = $isHero ? 'eager' : (string) ($attrs['loading'] ?? 'lazy');
  $decoding = (string) ($attrs['decoding'] ?? 'async');
  $className = htmlspecialchars((string) ($attrs['class'] ?? ''), ENT_QUOTES, 'UTF-8');

  $dims = (!empty($attrs['width']) && !empty($attrs['height']))
    ? ['width' => (int) $attrs['width'], 'height' => (int) $attrs['height']]
    : lsc_image_dimensions($src);

  $parts = [
    "src=\"{$safeSrc}\"",
    "alt=\"{$safeAlt}\"",
    "loading=\"" . htmlspecialchars($loading, ENT_QUOTES, 'UTF-8') . "\"",
    "decoding=\"" . htmlspecialchars($decoding, ENT_QUOTES, 'UTF-8') . "\"",
  ];

  if ($isHero) {
    $parts[] = 'fetchpriority="high"';
  }
  if ($dims) {
    $parts[] = 'width="' . $dims['width'] . '"';
    $parts[] = 'height="' . $dims['height'] . '"';
  }
  if ($className !== '') {
    $parts[] = "class=\"{$className}\"";
  }

  return '<img ' . implode(' ', $parts) . ' />';
}
