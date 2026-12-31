<?php
/**
 * LSC ExamHub - HTML Meta Tags, OpenGraph & Twitter Card Renderer
 */

require_once __DIR__ . '/seo.php';

function lsc_escape_attr(string $value): string {
  return htmlspecialchars($value, ENT_QUOTES | ENT_HTML5, 'UTF-8');
}

/**
 * Outputs complete SEO, OpenGraph, Twitter Card, and PWA <meta>/<link> tags.
 */
function lsc_render_meta_tags(string $slug = 'home', array $overrides = []): string {
  $seo = lsc_get_page_seo($slug, $overrides);
  $baseUrl = lsc_get_base_url();

  $title = lsc_escape_attr($seo['title']);
  $desc = lsc_escape_attr($seo['description']);
  $keywords = lsc_escape_attr($seo['keywords']);
  $robots = lsc_escape_attr($seo['robots']);
  $canonical = lsc_escape_attr($seo['canonical']);
  $image = lsc_escape_attr($seo['image']);
  $siteName = lsc_escape_attr($seo['site_name']);
  $ogType = lsc_escape_attr($seo['og_type']);
  $manifestUrl = lsc_escape_attr($baseUrl . '/manifest.json');
  $iconUrl = lsc_escape_attr($baseUrl . '/logo/logo.png');

  return implode("\n", [
    "<meta charset=\"UTF-8\" />",
    "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1.0\" />",
    "<title>{$title}</title>",
    "<meta name=\"description\" content=\"{$desc}\" />",
    "<meta name=\"keywords\" content=\"{$keywords}\" />",
    "<meta name=\"robots\" content=\"{$robots}\" />",
    "<meta name=\"author\" content=\"Learn Study Center\" />",
    "<meta name=\"theme-color\" content=\"#065f46\" />",
    "<link rel=\"canonical\" href=\"{$canonical}\" />",
    "<link rel=\"manifest\" href=\"{$manifestUrl}\" />",
    "<link rel=\"icon\" type=\"image/png\" href=\"{$iconUrl}\" />",
    "<meta property=\"og:site_name\" content=\"{$siteName}\" />",
    "<meta property=\"og:type\" content=\"{$ogType}\" />",
    "<meta property=\"og:title\" content=\"{$title}\" />",
    "<meta property=\"og:description\" content=\"{$desc}\" />",
    "<meta property=\"og:url\" content=\"{$canonical}\" />",
    "<meta property=\"og:image\" content=\"{$image}\" />",
    "<meta property=\"og:locale\" content=\"en_IN\" />",
    "<meta name=\"twitter:card\" content=\"summary_large_image\" />",
    "<meta name=\"twitter:title\" content=\"{$title}\" />",
    "<meta name=\"twitter:description\" content=\"{$desc}\" />",
    "<meta name=\"twitter:image\" content=\"{$image}\" />",
  ]);
}
