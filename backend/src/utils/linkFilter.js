/**
 * ExamHub Vulgar & Inappropriate Link Detector and Guard
 *
 * Detects vulgar, adult, sexually explicit, profanity-laden, or unsafe links
 * across domains, subdomains, paths, query parameters, leetspeak/obfuscated forms,
 * percent-encoded segments, HTML href/src attributes, and plain-text URLs —
 * while preventing false positives on legitimate educational vocabulary
 * (e.g., assignment, assistance, class, classroom, password, assessment, specialist, glass).
 */

const VULGAR_EXACT_TOKENS = new Set([
  'sex',
  'sexy',
  'nude',
  'nudes',
  'nudity',
  'naked',
  'erotic',
  'erotica',
  'escort',
  'escorts',
  'dick',
  'cock',
  'cocks',
  'pussy',
  'cunt',
  'twat',
  'boob',
  'boobs',
  'tits',
  'tit',
  'vagina',
  'vaginal',
  'penis',
  'anal',
  'cum',
  'cumshot',
  'orgy',
  'threesome',
  'foursome',
  'fetish',
  'bdsm',
  'bondage',
  'milf',
  'dilf',
  'whore',
  'whores',
  'slut',
  'sluts',
  'slutty',
  'bitch',
  'bitches',
  'fuck',
  'fucked',
  'fucker',
  'fuckers',
  'fucking',
  'shit',
  'shits',
  'asshole',
  'arsehole',
  'bastard',
  'horny',
  'stripper',
  'striptease',
  'voyeur',
  'upskirt',
  'cuckold',
  'incest',
  'wank',
  'wanker',
  'fap',
  'fapping',
  'jerkoff',
  'masturbate',
  'masturbation',
  'vibrator',
  'dildo',
  'playboy',
  'penthouse',
  'hustler',
  'omegle',
  'nsfw',
  'kink',
  'kinky',
  'callgirl',
  'callgirls',
  'camgirl',
  'camgirls',
  'camshow',
  'porn',
  'porno',
  'pornography',
  'xxx',
]);

// Unambiguous adult brands, compound vulgar words, and profanity stems
// that never appear as benign substrings inside educational English words.
const VULGAR_SUBSTRINGS = [
  'pornhub',
  'xvideos',
  'xnxx',
  'xhamster',
  'redtube',
  'youporn',
  'tube8',
  'spankbang',
  'brazzers',
  'bangbros',
  'realitykings',
  'naughtyamerica',
  'onlyfans',
  'fansly',
  'chaturbate',
  'stripchat',
  'bongacams',
  'livejasmin',
  'myfreecams',
  'cam4',
  'fapello',
  'rule34',
  'e621',
  'nhentai',
  'hanime',
  'hentai',
  'fakku',
  'erome',
  'motherless',
  'efukt',
  'beeg',
  'tnaflix',
  'empflix',
  'keezmovies',
  'xtube',
  'drtuber',
  'txxx',
  'hclips',
  'hdzog',
  'upornia',
  'vporn',
  '4tube',
  'porntrex',
  'daftsex',
  'hqporner',
  'eporner',
  'yespornplease',
  'spankwire',
  'sexvid',
  'sexvideo',
  'sextape',
  'sexfilm',
  'sexpic',
  'sexpics',
  'sexphoto',
  'sexchat',
  'livesex',
  'freeporn',
  'hotporn',
  'gayporn',
  'lesbianporn',
  'amateurporn',
  'hardcoreporn',
  'freesex',
  'hotsex',
  'camgirl',
  'camshow',
  'blowjob',
  'handjob',
  'rimjob',
  'creampie',
  'bukkake',
  'gangbang',
  'motherfucker',
  'adultfriendfinder',
  'ashleymadison',
  'fetlife',
  'porno',
  'pornography',
  'porn',
  'masturbat',
  'fuck',
  'whore',
  'bitch',
  'slut',
  'cunt',
  'dildo',
  'boobs',
  'pussy',
  'nudes',
  'chaturbat',
];

const ADULT_TLDS = new Set(['xxx', 'porn', 'sex', 'adult', 'sexy', 'cam']);

const SKIP_BODY_KEYS = new Set([
  'password',
  'passwordhash',
  'currentpassword',
  'newpassword',
  'confirmpassword',
  'token',
  'accesstoken',
  'refreshtoken',
  'securityanswer',
  'csrf',
  'csrftoken',
]);

const EXPLICIT_LINK_KEY_PATTERN =
  /(url|link|website|href|src|meetinglink|linkurl|filepath|certificateurl|featuredimage|thumbnail|logo|coverimage|qr|redirect|callback|returnurl)$/i;

/**
 * Recursively percent-decode a URL fragment safely (handles double encoding).
 */
function safeRecursiveDecode(str) {
  let current = String(str || '');
  for (let i = 0; i < 3; i += 1) {
    try {
      const decoded = decodeURIComponent(current.replace(/\+/g, ' '));
      if (decoded === current) break;
      current = decoded;
    } catch (_) {
      break;
    }
  }
  return current;
}

/**
 * Convert common leetspeak/symbol obfuscations into standard ASCII letters.
 */
function normalizeLeetspeak(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/0/g, 'o')
    .replace(/1/g, 'i')
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/5/g, 's')
    .replace(/7/g, 't')
    .replace(/@/g, 'a')
    .replace(/\$/g, 's')
    .replace(/!/g, 'i');
}

/**
 * Check whether a string looks like a URL, domain reference, or unsafe URI scheme.
 */
function looksLikeUrlOrDomain(value) {
  const s = String(value || '').trim();
  if (!s) return false;
  if (/^data:image\//i.test(s)) return false;
  if (/^(https?:\/\/|ftp:\/\/|www\.|javascript:|vbscript:|data:text\/html)/i.test(s)) {
    return true;
  }
  // Domain-like value without scheme, e.g. pornhub.com/video or badsite.xxx
  if (!/\s/.test(s) && /^[a-z0-9-]+(\.[a-z0-9-]+)+([/:?#].*)?$/i.test(s)) {
    return true;
  }
  return false;
}

/**
 * Analyze a single link string for vulgar, adult, or dangerous content.
 * @returns {{ safe: boolean, reason: string|null, code: string|null, matchedTerm: string|null }}
 */
function analyzeLinkSafety(rawUrl) {
  if (rawUrl === undefined || rawUrl === null) {
    return { safe: true, reason: null, code: null, matchedTerm: null };
  }

  const trimmed = String(rawUrl).trim();
  if (!trimmed) {
    return { safe: true, reason: null, code: null, matchedTerm: null };
  }

  // Allow safe uploaded image data URIs and relative local upload paths if safe
  if (/^data:image\/(png|jpeg|jpg|webp|gif|svg\+xml);base64,/i.test(trimmed)) {
    return { safe: true, reason: null, code: null, matchedTerm: null };
  }

  // Reject active script schemes immediately
  const lowerTrimmed = trimmed.toLowerCase();
  if (/^(javascript:|vbscript:|data:text\/html)/i.test(lowerTrimmed)) {
    return {
      safe: false,
      code: 'VULGAR_LINK_REJECTED',
      reason: 'Executable or unsafe script links are not allowed.',
      matchedTerm: 'unsafe-scheme',
    };
  }

  // Decode percent-encoding and parse URL structure if possible
  const decoded = safeRecursiveDecode(trimmed);
  let inspectTarget = decoded;
  let hostname = '';

  try {
    const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(decoded) ? decoded : `https://${decoded}`;
    const parsed = new URL(withScheme);
    hostname = safeRecursiveDecode(parsed.hostname || '').toLowerCase();
    inspectTarget = `${hostname} ${safeRecursiveDecode(parsed.pathname)} ${safeRecursiveDecode(parsed.search)} ${safeRecursiveDecode(parsed.hash)}`;
  } catch (_) {
    inspectTarget = decoded;
  }

  // 1. Check Adult TLDs (e.g. .xxx, .porn, .adult, .sex, .sexy, .cam)
  if (hostname) {
    const hostLabels = hostname.split('.').filter(Boolean);
    const tld = hostLabels[hostLabels.length - 1] || '';
    if (ADULT_TLDS.has(tld)) {
      return {
        safe: false,
        code: 'VULGAR_LINK_REJECTED',
        reason: `Vulgar or adult link detected (.${tld} domain is prohibited) and automatically rejected.`,
        matchedTerm: `.${tld}`,
      };
    }
  }

  // 2. Inspect raw tokens plus leetspeak-normalized non-numeric tokens
  const rawLower = inspectTarget.toLowerCase();
  const rawChunks = rawLower.match(/[a-z0-9@!$]+/g) || [];
  for (const chunk of rawChunks) {
    const rawSubTokens = chunk.split(/[^a-z0-9]+/).filter(Boolean);
    for (const tok of rawSubTokens) {
      if (VULGAR_EXACT_TOKENS.has(tok)) {
        return {
          safe: false,
          code: 'VULGAR_LINK_REJECTED',
          reason: 'Vulgar, adult, or inappropriate link detected and automatically rejected.',
          matchedTerm: tok,
        };
      }
    }
    // Only apply leetspeak decoding when chunk isn't purely digits (prevents meeting IDs like "717" -> "tit")
    if (!/^\d+$/.test(chunk)) {
      const leetTokens = normalizeLeetspeak(chunk).split(/[^a-z0-9]+/).filter(Boolean);
      for (const tok of leetTokens) {
        if (VULGAR_EXACT_TOKENS.has(tok)) {
          return {
            safe: false,
            code: 'VULGAR_LINK_REJECTED',
            reason: 'Vulgar, adult, or inappropriate link detected and automatically rejected.',
            matchedTerm: tok,
          };
        }
      }
    }
  }

  const leetLower = normalizeLeetspeak(inspectTarget);
  const variants = rawLower === leetLower ? [rawLower] : [rawLower, leetLower];

  for (const variant of variants) {
    // 2b. Compact alphanumeric check for compound vulgar domains/brands (e.g., my-xxx-hub -> xxx inside compact if brand)
    for (const sub of VULGAR_SUBSTRINGS) {
      if (variant.includes(sub)) {
        return {
          safe: false,
          code: 'VULGAR_LINK_REJECTED',
          reason: 'Vulgar, adult, or inappropriate link detected and automatically rejected.',
          matchedTerm: sub,
        };
      }
    }

    // 2c. Compact concatenated hostname labels without separators (e.g. free-hot-xxx-videos.com -> freehotxxxvideos)
    if (hostname) {
      const compactHost = normalizeLeetspeak(hostname).replace(/[^a-z0-9]/g, '');
      for (const sub of VULGAR_SUBSTRINGS) {
        if (compactHost.includes(sub)) {
          return {
            safe: false,
            code: 'VULGAR_LINK_REJECTED',
            reason: 'Vulgar, adult, or inappropriate domain detected and automatically rejected.',
            matchedTerm: sub,
          };
        }
      }
      if (compactHost.includes('xxx')) {
        return {
          safe: false,
          code: 'VULGAR_LINK_REJECTED',
          reason: 'Vulgar, adult, or inappropriate domain detected and automatically rejected.',
          matchedTerm: 'xxx',
        };
      }
    }
  }

  return { safe: true, reason: null, code: null, matchedTerm: null };
}

/**
 * Extract URLs and href/src targets embedded inside free text or HTML markup.
 */
function extractUrlsFromText(text) {
  if (!text || typeof text !== 'string') return [];
  const found = new Set();

  // Skip base64 embedded data URIs from false triggers while extracting explicit URLs
  const attrRegex = /\b(?:href|src|action|poster)\s*=\s*["']([^"']+)["']/gi;
  let match;
  while ((match = attrRegex.exec(text)) !== null) {
    if (match[1] && !/^data:image\//i.test(match[1].trim())) {
      found.add(match[1].trim());
    }
  }

  const urlRegex = /(?:https?:\/\/|ftp:\/\/|www\.|javascript:|vbscript:)[^\s"'<>()]+/gi;
  while ((match = urlRegex.exec(text)) !== null) {
    if (match[0]) {
      found.add(match[0].trim().replace(/[),.;!?]+$/, ''));
    }
  }

  // Also catch bare domain links mentioned in plain text (e.g. "join at pornhub.com/123")
  const bareDomainRegex = /\b([a-z0-9-]{2,}\.(?:com|net|org|xxx|porn|sex|adult|sexy|cam|io|tv|me|cc|xyz|co|in|live|club|site|online)(?:\/[^\s"'<>()]*)?)\b/gi;
  while ((match = bareDomainRegex.exec(text)) !== null) {
    if (match[1] && !found.has(match[1])) {
      // Avoid matching email local-part suffixes by checking preceding '@'
      const idx = match.index;
      if (idx > 0 && text[idx - 1] === '@') continue;
      found.add(match[1].trim().replace(/[),.;!?]+$/, ''));
    }
  }

  return Array.from(found);
}

/**
 * Check a string that might either be a link field or rich text/HTML containing links.
 */
function inspectValueForVulgarLinks(value, isExplicitLinkField = false) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  // Base64 images uploaded via canvas/file reader are image payloads, not external URLs
  if (/^data:image\/(png|jpeg|jpg|webp|gif|svg\+xml);base64,/i.test(trimmed)) {
    return null;
  }

  if (isExplicitLinkField || looksLikeUrlOrDomain(trimmed)) {
    const check = analyzeLinkSafety(trimmed);
    if (!check.safe) {
      return { ...check, url: trimmed };
    }
  }

  const embedded = extractUrlsFromText(trimmed);
  for (const url of embedded) {
    const check = analyzeLinkSafety(url);
    if (!check.safe) {
      return { ...check, url };
    }
  }

  return null;
}

/**
 * Recursively inspect request JSON/form payloads (including settings `{ items: [{ key, value }] }`).
 */
function findUnsafeLinkInPayload(payload, keyPath = '') {
  if (payload === null || payload === undefined) return null;

  if (typeof payload === 'string') {
    const lastKey = keyPath.split('.').pop() || '';
    const isLinkField = EXPLICIT_LINK_KEY_PATTERN.test(lastKey);
    const finding = inspectValueForVulgarLinks(payload, isLinkField);
    if (finding) {
      return { ...finding, field: keyPath || 'link' };
    }
    return null;
  }

  if (Array.isArray(payload)) {
    for (let i = 0; i < payload.length; i += 1) {
      const finding = findUnsafeLinkInPayload(payload[i], `${keyPath}[${i}]`);
      if (finding) return finding;
    }
    return null;
  }

  if (typeof payload === 'object') {
    // Special handling for CMS settings objects { key, value }
    if (
      typeof payload.key === 'string' &&
      typeof payload.value === 'string' &&
      (EXPLICIT_LINK_KEY_PATTERN.test(payload.key) || looksLikeUrlOrDomain(payload.value))
    ) {
      const finding = inspectValueForVulgarLinks(payload.value, true);
      if (finding) {
        return { ...finding, field: payload.key };
      }
    }

    for (const [k, v] of Object.entries(payload)) {
      if (SKIP_BODY_KEYS.has(k.toLowerCase())) continue;
      const nextPath = keyPath ? `${keyPath}.${k}` : k;
      const finding = findUnsafeLinkInPayload(v, nextPath);
      if (finding) return finding;
    }
  }

  return null;
}

/**
 * Assert that a link or text field contains no vulgar URL; throws HTTP 400 error if detected.
 */
function assertSafeLink(value, fieldLabel = 'Link', isExplicitLinkField = true) {
  const finding = inspectValueForVulgarLinks(value, isExplicitLinkField);
  if (finding) {
    const err = new Error(
      `${fieldLabel} rejected: vulgar, adult, or inappropriate links are strictly prohibited in this system.`
    );
    err.statusCode = 400;
    err.code = 'VULGAR_LINK_REJECTED';
    err.field = fieldLabel;
    throw err;
  }
}

/**
 * Boolean check intended for use-time verification right before opening, rendering,
 * redirecting, or sharing any stored link.
 */
function isSafeLinkForUse(url) {
  if (!url) return true;
  const result = analyzeLinkSafety(url);
  return result.safe;
}

/**
 * Express middleware that automatically scans incoming write requests (POST/PUT/PATCH)
 * for vulgar or adult links anywhere in request body or URL query parameters.
 */
function vulgarLinkMiddleware(req, res, next) {
  try {
    if (['POST', 'PUT', 'PATCH'].includes(req.method) && req.body && typeof req.body === 'object') {
      const finding = findUnsafeLinkInPayload(req.body);
      if (finding) {
        return res.status(400).json({
          success: false,
          message:
            'Security Policy: Vulgar, adult, or inappropriate links are not allowed and have been automatically rejected.',
          code: 'VULGAR_LINK_REJECTED',
          field: finding.field,
        });
      }
    }

    if (req.query && typeof req.query === 'object') {
      for (const [k, v] of Object.entries(req.query)) {
        if (typeof v === 'string' && (EXPLICIT_LINK_KEY_PATTERN.test(k) || looksLikeUrlOrDomain(v))) {
          const finding = inspectValueForVulgarLinks(v, true);
          if (finding) {
            return res.status(400).json({
              success: false,
              message:
                'Security Policy: Vulgar, adult, or inappropriate links are not allowed and have been automatically rejected.',
              code: 'VULGAR_LINK_REJECTED',
              field: k,
            });
          }
        }
      }
    }

    return next();
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  analyzeLinkSafety,
  extractUrlsFromText,
  inspectValueForVulgarLinks,
  findUnsafeLinkInPayload,
  assertSafeLink,
  isSafeLinkForUse,
  vulgarLinkMiddleware,
};
