/**
 * Parses & formats course highlights and privileges stored as newline-, pipe-,
 * comma-separated strings, or JSON arrays (matching Subscription Plans format).
 */

export function parseFeatureList(rawFeatures) {
  if (!rawFeatures) return [];
  if (Array.isArray(rawFeatures)) {
    return rawFeatures.map((item) => String(item || '').trim()).filter(Boolean);
  }

  const trimmed = String(rawFeatures).trim();
  if (!trimmed) return [];

  if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed.map((item) => String(item || '').trim()).filter(Boolean);
      }
    } catch {
      // Fallback to delimited parsing below
    }
  }

  if (trimmed.includes('\n')) {
    return trimmed
      .split(/\r?\n/)
      .map((line) => line.replace(/^[-*•✓✔]\s*/, '').trim())
      .filter(Boolean);
  }

  if (trimmed.includes('|')) {
    return trimmed
      .split('|')
      .map((line) => line.trim())
      .filter(Boolean);
  }

  if (trimmed.includes(',')) {
    return trimmed
      .split(',')
      .map((line) => line.trim())
      .filter(Boolean);
  }

  return [trimmed];
}

export function formatFeatureLinesForInput(rawFeatures) {
  return parseFeatureList(rawFeatures).join('\n');
}
