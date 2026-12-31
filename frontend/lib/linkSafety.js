/**
 * ExamHub Frontend Vulgar & Inappropriate Link Detector
 *
 * Mirrors backend link filtering rules:
 * 1) Validates links on creation/editing so admins/staff receive instant rejection feedback.
 * 2) Verifies links before opening, rendering, previewing, or sharing so unsafe URLs are never used.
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

export function analyzeLinkSafety(rawUrl) {
  if (rawUrl === undefined || rawUrl === null) {
    return { safe: true, reason: null };
  }
  const trimmed = String(rawUrl).trim();
  if (!trimmed) {
    return { safe: true, reason: null };
  }
  if (/^data:image\/(png|jpeg|jpg|webp|gif|svg\+xml);base64,/i.test(trimmed)) {
    return { safe: true, reason: null };
  }
  if (/^(javascript:|vbscript:|data:text\/html)/i.test(trimmed.toLowerCase())) {
    return {
      safe: false,
      reason: 'Executable or unsafe script links are not allowed.',
    };
  }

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

  if (hostname) {
    const hostLabels = hostname.split('.').filter(Boolean);
    const tld = hostLabels[hostLabels.length - 1] || '';
    if (ADULT_TLDS.has(tld)) {
      return {
        safe: false,
        reason: `Vulgar or adult link detected (.${tld} domain is prohibited) and automatically rejected.`,
      };
    }
  }

  const rawLower = inspectTarget.toLowerCase();
  const rawChunks = rawLower.match(/[a-z0-9@!$]+/g) || [];
  for (const chunk of rawChunks) {
    const rawSubTokens = chunk.split(/[^a-z0-9]+/).filter(Boolean);
    for (const tok of rawSubTokens) {
      if (VULGAR_EXACT_TOKENS.has(tok)) {
        return {
          safe: false,
          reason: 'Vulgar, adult, or inappropriate link detected and automatically rejected.',
        };
      }
    }
    if (!/^\d+$/.test(chunk)) {
      const leetTokens = normalizeLeetspeak(chunk).split(/[^a-z0-9]+/).filter(Boolean);
      for (const tok of leetTokens) {
        if (VULGAR_EXACT_TOKENS.has(tok)) {
          return {
            safe: false,
            reason: 'Vulgar, adult, or inappropriate link detected and automatically rejected.',
          };
        }
      }
    }
  }

  const leetLower = normalizeLeetspeak(inspectTarget);
  const variants = rawLower === leetLower ? [rawLower] : [rawLower, leetLower];

  for (const variant of variants) {
    for (const sub of VULGAR_SUBSTRINGS) {
      if (variant.includes(sub)) {
        return {
          safe: false,
          reason: 'Vulgar, adult, or inappropriate link detected and automatically rejected.',
        };
      }
    }

    if (hostname) {
      const compactHost = normalizeLeetspeak(hostname).replace(/[^a-z0-9]/g, '');
      for (const sub of VULGAR_SUBSTRINGS) {
        if (compactHost.includes(sub)) {
          return {
            safe: false,
            reason: 'Vulgar, adult, or inappropriate domain detected and automatically rejected.',
          };
        }
      }
      if (compactHost.includes('xxx')) {
        return {
          safe: false,
          reason: 'Vulgar, adult, or inappropriate domain detected and automatically rejected.',
        };
      }
    }
  }

  return { safe: true, reason: null };
}

export function extractUrlsFromText(text) {
  if (!text || typeof text !== 'string') return [];
  const found = new Set();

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

  const bareDomainRegex = /\b([a-z0-9-]{2,}\.(?:com|net|org|xxx|porn|sex|adult|sexy|cam|io|tv|me|cc|xyz|co|in|live|club|site|online)(?:\/[^\s"'<>()]*)?)\b/gi;
  while ((match = bareDomainRegex.exec(text)) !== null) {
    if (match[1] && !found.has(match[1])) {
      const idx = match.index;
      if (idx > 0 && text[idx - 1] === '@') continue;
      found.add(match[1].trim().replace(/[),.;!?]+$/, ''));
    }
  }

  return Array.from(found);
}

export function inspectTextForVulgarLinks(text) {
  for (const url of extractUrlsFromText(text)) {
    const res = analyzeLinkSafety(url);
    if (!res.safe) return res;
  }
  return { safe: true, reason: null };
}

export function isSafeUrlForUse(url) {
  if (!url) return true;
  return analyzeLinkSafety(url).safe;
}
