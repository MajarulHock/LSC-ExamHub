<?php
/**
 * LSC ExamHub - Central Privacy-Safe Analytics Integration
 * Reads IDs from environment variables; renders scripts only when configured.
 */

function lsc_get_analytics_config(): array {
  return [
    'ga4_measurement_id' => trim((string) (getenv('NEXT_PUBLIC_GA_MEASUREMENT_ID') ?: getenv('LSC_GA4_ID') ?: '')),
    'clarity_project_id' => trim((string) (getenv('NEXT_PUBLIC_CLARITY_PROJECT_ID') ?: getenv('LSC_CLARITY_ID') ?: '')),
    'plausible_domain' => trim((string) (getenv('NEXT_PUBLIC_PLAUSIBLE_DOMAIN') ?: '')),
    'respect_dnt' => true,
  ];
}

/**
 * Outputs configured analytics snippets safely (skips empty/unconfigured providers).
 */
function lsc_render_analytics_scripts(): string {
  $cfg = lsc_get_analytics_config();
  $blocks = [];

  if ($cfg['ga4_measurement_id'] !== '' && preg_match('/^(G|GT|AW)-[A-Z0-9]+$/i', $cfg['ga4_measurement_id'])) {
    $gaId = htmlspecialchars($cfg['ga4_measurement_id'], ENT_QUOTES, 'UTF-8');
    $blocks[] = <<<HTML
<script async src="https://www.googletagmanager.com/gtag/js?id={$gaId}"></script>
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  if (navigator.doNotTrack !== '1') {
    gtag('js', new Date());
    gtag('config', '{$gaId}', { anonymize_ip: true });
  }
</script>
HTML;
  }

  if ($cfg['plausible_domain'] !== '') {
    $domain = htmlspecialchars($cfg['plausible_domain'], ENT_QUOTES, 'UTF-8');
    $blocks[] = "<script defer data-domain=\"{$domain}\" src=\"https://plausible.io/js/script.js\"></script>";
  }

  if ($cfg['clarity_project_id'] !== '' && preg_match('/^[a-z0-9]+$/i', $cfg['clarity_project_id'])) {
    $clarityId = htmlspecialchars($cfg['clarity_project_id'], ENT_QUOTES, 'UTF-8');
    $blocks[] = <<<HTML
<script>
  if (navigator.doNotTrack !== '1') {
    (function(c,l,a,r,i,t,y){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};
      t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;
      y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);
    })(window, document, "clarity", "script", "{$clarityId}");
  }
</script>
HTML;
  }

  $blocks[] = '<script defer src="/search-tracking.js"></script>';

  return implode("\n", $blocks);
}
