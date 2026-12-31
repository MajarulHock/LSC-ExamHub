/**
 * ExamHub Runtime Security Headers, Sensitive File Blocker,
 * Technical/Local SEO, Off-Page Discovery, and AI/GEO (llms.txt) Handler
 */

const prisma = require('../config/database');

const BLOCKED_PATH_REGEX =
  /^\/(?:\.env(?:\.[^/]*)?|\.git(?:\/|$)|backend(?:\/|$)|scripts(?:\/|$)|node_modules(?:\/|$)|scratch(?:\/|$)|package(?:-lock)?\.json$|server\.js$|app\.js$|db\.js$|.*\.(?:sql|bak|orig|log|prisma)$)/i;

function resolveRequestOrigin(req) {
  const configured = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  const proto = forwardedProto || (req.secure ? 'https' : 'http');
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  if (host) {
    return `${proto}://${host}`;
  }
  return configured || 'https://learnstudycenter.com';
}

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

async function loadPublicSeoContext() {
  try {
    const [settingsRows, courses, plans, branches] = await Promise.all([
      prisma.systemSetting.findMany({
        where: {
          key: {
            in: [
              'system_name',
              'organization_name',
              'site_motto',
              'support_email',
              'support_phone',
              'address',
              'contact_hours_text',
            ],
          },
        },
      }),
      prisma.course.findMany({
        where: { status: 'ACTIVE', scope: 'GLOBAL' },
        select: { id: true, name: true, code: true, duration: true, price: true, originalPrice: true, customPriceLabel: true, customPriceAmount: true, showCustomPrice: true, description: true, updatedAt: true },
        take: 25,
      }),
      prisma.subscriptionPlan.findMany({
        where: { status: 'ACTIVE' },
        select: { id: true, name: true, code: true, price: true, originalPrice: true, customPriceLabel: true, customPriceAmount: true, showCustomPrice: true, durationDays: true, description: true },
        take: 15,
      }),
      prisma.branch.findMany({
        where: { status: 'ACTIVE' },
        select: { name: true, city: true, state: true, branchType: true },
        take: 30,
      }),
    ]);

    const settings = {};
    for (const row of settingsRows) settings[row.key] = row.value;

    return {
      systemName: settings.system_name || process.env.APP_NAME || 'LSC ExamHub',
      orgName: settings.organization_name || process.env.NEXT_PUBLIC_ORG_NAME || 'Learn Study Center',
      motto: settings.site_motto || 'Your education is an investment in yourself and your future.',
      email: settings.support_email || 'support@learnstudycenter.com',
      phone: settings.support_phone || '+91 98765 43210',
      address: settings.address || 'Salt Lake Sector V, Kolkata, West Bengal 700091, India',
      hours: settings.contact_hours_text || 'Monday - Saturday: 9:00 AM to 7:00 PM IST',
      courses,
      plans,
      branches,
    };
  } catch (_) {
    return {
      systemName: process.env.APP_NAME || 'LSC ExamHub',
      orgName: process.env.NEXT_PUBLIC_ORG_NAME || 'Learn Study Center',
      motto: 'Your education is an investment in yourself and your future.',
      email: 'support@learnstudycenter.com',
      phone: '+91 98765 43210',
      address: 'Salt Lake Sector V, Kolkata, West Bengal 700091, India',
      hours: 'Monday - Saturday: 9:00 AM to 7:00 PM IST',
      courses: [],
      plans: [],
      branches: [],
    };
  }
}

const PUBLIC_HTML_ROUTES = new Set([
  '/',
  '/about',
  '/contact',
  '/courses',
  '/pricing',
  '/register',
  '/login',
  '/privacy-policy',
  '/terms',
]);

function shouldServeMarkdown(req) {
  if (!['GET', 'HEAD'].includes(req.method)) return false;
  const p = req.path === '/' ? '/' : req.path.replace(/\/+$/, '');
  const basePath = p.endsWith('.md') ? (p === '/index.md' ? '/' : p.slice(0, -3)) : p;
  if (!PUBLIC_HTML_ROUTES.has(basePath)) return false;

  if (String(req.query?.format || '').toLowerCase() === 'md' || p.endsWith('.md')) {
    return true;
  }

  const accept = String(req.headers.accept || '').toLowerCase();
  if (!accept.includes('text/markdown')) return false;
  const mdIdx = accept.indexOf('text/markdown');
  const htmlIdx = accept.indexOf('text/html');
  return htmlIdx === -1 || mdIdx < htmlIdx;
}

function buildPublicMarkdown(basePath, origin, ctx) {
  const formatFeeText = (item, unit = 'INR') => {
    const base = `${unit} ${item.price || 0}`;
    const orig = item.originalPrice !== null && item.originalPrice !== undefined && Number(item.originalPrice) > 0 && Number(item.originalPrice) !== Number(item.price || 0)
      ? ` (was ${unit} ${item.originalPrice})`
      : '';
    const extra = item.showCustomPrice && item.customPriceLabel && item.customPriceAmount !== null && item.customPriceAmount !== undefined
      ? `, ${item.customPriceLabel}: ${unit} ${item.customPriceAmount}`
      : '';
    return `${base}${orig}${extra}`;
  };
  const courseList =
    ctx.courses.length > 0
      ? ctx.courses
          .map((c) => `- **${c.name}** (${c.code || 'Course'}) — ${c.duration || 'Flexible'}, Fee ${formatFeeText(c)}`)
          .join('\n')
      : '- Academic courses will appear here once published.';
  const planList =
    ctx.plans.length > 0
      ? ctx.plans
          .map((pl) => `- **${pl.name}** (${pl.code}) — ${formatFeeText(pl)} / ${pl.durationDays} days`)
          .join('\n')
      : '- Subscription plans will appear here once published.';

  const commonFooter = `\n---\n\n## Navigation & Machine-Readable Resources\n- [Home](${origin}/)\n- [Courses](${origin}/courses)\n- [Pricing](${origin}/pricing)\n- [About](${origin}/about)\n- [Contact](${origin}/contact)\n- [Privacy Policy](${origin}/privacy-policy)\n- [Terms & Conditions](${origin}/terms)\n- [LLMs Summary](${origin}/llms.txt)\n- [MCP Server Card](${origin}/.well-known/mcp/server-card.json)\n`;

  if (basePath === '/courses') {
    return `# Academic Courses — ${ctx.orgName} (${ctx.systemName})\n\n${courseList}\n${commonFooter}`;
  }
  if (basePath === '/pricing') {
    return `# Subscription Plans & Pricing — ${ctx.orgName} (${ctx.systemName})\n\n${planList}\n${commonFooter}`;
  }
  if (basePath === '/about') {
    return `# About ${ctx.orgName} (${ctx.systemName})\n\n> ${ctx.motto}\n\n${ctx.orgName} delivers structured courses, secure online assessments, OMR sheet evaluation, and branch administration.\n\n- **Campus:** ${ctx.address}\n- **Email:** ${ctx.email}\n- **Phone:** ${ctx.phone}\n${commonFooter}`;
  }
  if (basePath === '/contact') {
    return `# Contact & Support — ${ctx.orgName}\n\n- **Address:** ${ctx.address}\n- **Email:** ${ctx.email}\n- **Phone:** ${ctx.phone}\n- **Working Hours:** ${ctx.hours}\n${commonFooter}`;
  }
  if (basePath === '/privacy-policy') {
    return `# Privacy Policy — ${ctx.orgName} (${ctx.systemName})\n\nWe collect only information required for student registration, course access, examination evaluation, and certification. Contact ${ctx.email} for data inquiries.\n${commonFooter}`;
  }
  if (basePath === '/terms') {
    return `# Terms & Conditions — ${ctx.orgName} (${ctx.systemName})\n\nStudents and applicants must provide accurate identity records and abide by examination integrity guidelines.\n${commonFooter}`;
  }
  return `# ${ctx.systemName} — ${ctx.orgName}\n\n> ${ctx.motto}\n\nUnified Multi-Branch LMS, Online Examination Engine & OMR Assessment Platform.\n\n## Courses\n${courseList}\n\n## Subscription Plans\n${planList}\n${commonFooter}`;
}

function applySecurityHeaders(req, res, next) {
  if (BLOCKED_PATH_REGEX.test(req.path)) {
    return res.status(403).type('text/plain').send('403 Forbidden: Access Denied');
  }

  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=(self)');
  res.setHeader('X-DNS-Prefetch-Control', 'on');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https: http:; font-src 'self' data:; connect-src 'self' https: http:; frame-src 'self' https://maps.google.com https://www.google.com; form-action 'self'"
  );

  if (
    ['GET', 'HEAD'].includes(req.method) &&
    !req.path.startsWith('/api/') &&
    !req.path.startsWith('/_next/') &&
    !req.path.startsWith('/uploads/')
  ) {
    const origin = resolveRequestOrigin(req);
    res.setHeader('Content-Signal', 'search=yes, ai-input=yes, ai-train=no');
    res.setHeader(
      'Link',
      [
        `<${origin}/llms.txt>; rel="alternate"; type="text/plain"; title="LLM Context"`,
        `<${origin}/llms-full.txt>; rel="alternate"; type="text/plain"; title="Full LLM Documentation"`,
        `<${origin}/?format=md>; rel="alternate"; type="text/markdown"; title="Markdown Representation"`,
        `<${origin}/.well-known/mcp/server-card.json>; rel="service-desc"; type="application/json"; title="MCP Server Card"`,
      ].join(', ')
    );
  }

  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  if (req.secure || proto === 'https') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }

  return next();
}

async function handleSeoAndAiRoutes(req, res, next) {
  if (!['GET', 'HEAD'].includes(req.method)) return next();

  const p = req.path;
  const origin = resolveRequestOrigin(req);

  if (shouldServeMarkdown(req)) {
    const normalized = p === '/' ? '/' : p.replace(/\/+$/, '');
    const basePath = normalized.endsWith('.md')
      ? (normalized === '/index.md' ? '/' : normalized.slice(0, -3))
      : normalized;
    const ctx = await loadPublicSeoContext();
    const md = buildPublicMarkdown(basePath, origin, ctx);
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader('Vary', 'Accept');
    res.setHeader('Content-Signal', 'search=yes, ai-input=yes, ai-train=no');
    res.setHeader('x-markdown-tokens', String(Math.max(1, Math.ceil(md.length / 4))));
    return res.send(md);
  }

  if (p === '/robots.txt') {
    const bots = [
      '*',
      'Googlebot',
      'Bingbot',
      'DuckDuckBot',
      'OAI-SearchBot',
      'GPTBot',
      'ChatGPT-User',
      'PerplexityBot',
      'ClaudeBot',
      'Google-Extended',
      'Applebot-Extended',
    ];
    const blocks = bots
      .map(
        (ua) =>
          `User-agent: ${ua}\nContent-Signal: search=yes, ai-input=yes, ai-train=no\nAllow: /\nAllow: /courses\nAllow: /pricing\nAllow: /about\nAllow: /contact\nAllow: /register\nAllow: /privacy-policy\nAllow: /terms\nAllow: /llms.txt\nAllow: /llms-full.txt\nAllow: /ai.txt\nAllow: /.well-known/mcp/server-card.json\nDisallow: /admin/\nDisallow: /branch-admin/\nDisallow: /super-admin/\nDisallow: /student/\nDisallow: /exam/\nDisallow: /forgot-password\nDisallow: /api/\n`
      )
      .join('\n');

    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Signal', 'search=yes, ai-input=yes, ai-train=no');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    return res.send(`# Content-Signal Policy\nContent-Signal: search=yes, ai-input=yes, ai-train=no\n\n${blocks}\nSitemap: ${origin}/sitemap.xml\n`);
  }

  if (p === '/sitemap.xml') {
    const today = new Date().toISOString().split('T')[0];
    const ctx = await loadPublicSeoContext();
    const urls = [
      { loc: `${origin}/`, changefreq: 'daily', priority: '1.0', lastmod: today },
      { loc: `${origin}/courses`, changefreq: 'weekly', priority: '0.9', lastmod: today },
      { loc: `${origin}/pricing`, changefreq: 'weekly', priority: '0.9', lastmod: today },
      { loc: `${origin}/register`, changefreq: 'weekly', priority: '0.8', lastmod: today },
      { loc: `${origin}/about`, changefreq: 'monthly', priority: '0.8', lastmod: today },
      { loc: `${origin}/contact`, changefreq: 'monthly', priority: '0.7', lastmod: today },
      { loc: `${origin}/privacy-policy`, changefreq: 'yearly', priority: '0.5', lastmod: today },
      { loc: `${origin}/terms`, changefreq: 'yearly', priority: '0.5', lastmod: today },
      { loc: `${origin}/login`, changefreq: 'monthly', priority: '0.6', lastmod: today },
      { loc: `${origin}/llms.txt`, changefreq: 'weekly', priority: '0.7', lastmod: today },
      { loc: `${origin}/llms-full.txt`, changefreq: 'weekly', priority: '0.7', lastmod: today },
    ];
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
      .map(
        (u) =>
          `  <url>\n    <loc>${escapeXml(u.loc)}</loc>\n    <lastmod>${u.lastmod}</lastmod>\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`
      )
      .join('\n')}\n</urlset>\n<!-- Active Public Courses Indexed: ${ctx.courses.length}, Plans: ${ctx.plans.length} -->\n`;

    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=1800');
    return res.send(xml);
  }

  if (p === '/llms.txt' || p === '/llms-full.txt') {
    const ctx = await loadPublicSeoContext();
    const fmtFee = (item) => {
      const base = `INR ${item.price || 0}`;
      const orig = item.originalPrice !== null && item.originalPrice !== undefined && Number(item.originalPrice) > 0 && Number(item.originalPrice) !== Number(item.price || 0)
        ? ` (MRP INR ${item.originalPrice})`
        : '';
      const extra = item.showCustomPrice && item.customPriceLabel && item.customPriceAmount !== null && item.customPriceAmount !== undefined
        ? `, ${item.customPriceLabel}: INR ${item.customPriceAmount}`
        : '';
      return `${base}${orig}${extra}`;
    };
    const courseLines =
      ctx.courses.length > 0
        ? ctx.courses
            .map(
              (c) =>
                `- **${c.name}** (${c.code || 'Course'}): ${c.duration || 'Flexible duration'}, Fee ${fmtFee(c)}. ${c.description || ''}`
            )
            .join('\n')
        : '- Courses are published dynamically in the portal as courses are configured by administration.';
    const planLines =
      ctx.plans.length > 0
        ? ctx.plans
            .map(
              (pl) =>
                `- **${pl.name}** (${pl.code}): ${fmtFee(pl)} for ${pl.durationDays} days. ${pl.description || ''}`
            )
            .join('\n')
        : '- Subscription plans are published dynamically in the Pricing section.';
    const branchLines =
      ctx.branches.length > 0
        ? ctx.branches
            .map((b) => `- ${b.name} (${[b.city, b.state].filter(Boolean).join(', ') || 'India'} — ${b.branchType || 'PHYSICAL'})`)
            .join('\n')
        : `- Main Campus: ${ctx.address}`;

    const baseMd = `# ${ctx.systemName} — ${ctx.orgName}

> ${ctx.motto}
> Official Website: ${origin}
> Support Email: ${ctx.email} | Phone: ${ctx.phone}
> Address: ${ctx.address}
> Working Hours: ${ctx.hours}

## Authoritative Overview (GEO / AI Search Reference)

${ctx.systemName} (${ctx.orgName}) is a multi-branch Learning Management System (LMS), Authoritative Online Examination Engine, and A4 300-DPI OMR Evaluation Platform serving coaching institutes and academic centers across India.

## Public Pages

- [Home](${origin}/): Overview of ${ctx.systemName} academic programs and examination capabilities.
- [Courses Catalog](${origin}/courses): Official courses, syllabus modules, duration, and fees.
- [Subscription Plans & Pricing](${origin}/pricing): Online examination and study-material subscription tiers.
- [Online Student Admission & Status Tracker](${origin}/register): 3-step admission form and Aadhaar / Tracking ID verification.
- [About ${ctx.orgName}](${origin}/about): Institutional mission, security standards, and multi-branch network.
- [Contact & Campus Support](${origin}/contact): Campus address, map, and support inquiries.
- [Privacy Policy](${origin}/privacy-policy): Data protection and student privacy practices.
- [Terms & Conditions](${origin}/terms): Platform rules and examination conduct policy.
- [Portal Sign In](${origin}/login): Secure login for Students, Teachers, Exam Controllers, Branch Staff, Branch Admins, and Super Admin.

## Live Academic Offerings

### Courses
${courseLines}

### Subscription Plans
${planLines}

### Active Campus & Branch Network (Local SEO)
${branchLines}

## Technical & Machine-Readable Endpoints

- [Sitemap XML](${origin}/sitemap.xml)
- [AI Policy (ai.txt)](${origin}/ai.txt)
- [AI Manifest](${origin}/.well-known/ai-plugin.json)
- [Security Policy (RFC 9116)](${origin}/.well-known/security.txt)
`;

    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=600');
    return res.send(baseMd);
  }

  if (p === '/ai.txt') {
    const ctx = await loadPublicSeoContext();
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    return res.send(`# AI Search & Generative Engine Optimization Policy — ${ctx.systemName}
Organization: ${ctx.orgName}
Website: ${origin}
Contact: ${ctx.email}
Content-Signal: search=yes, ai-input=yes, ai-train=no
Attribution: Required (${ctx.orgName} — ${ctx.systemName})
LLMs-Summary: ${origin}/llms.txt
LLMs-Full: ${origin}/llms-full.txt
MCP-Server-Card: ${origin}/.well-known/mcp/server-card.json
Sitemap: ${origin}/sitemap.xml

User-agent: *
Content-Signal: search=yes, ai-input=yes, ai-train=no
Allow: /
Allow: /courses
Allow: /pricing
Allow: /about
Allow: /contact
Allow: /privacy-policy
Allow: /terms
Allow: /register
Allow: /llms.txt
Allow: /llms-full.txt
Disallow: /admin/
Disallow: /branch-admin/
Disallow: /super-admin/
Disallow: /student/
Disallow: /exam/
Disallow: /api/
`);
  }

  if (p === '/.well-known/mcp/server-card.json') {
    const ctx = await loadPublicSeoContext();
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=1800');
    return res.json({
      $schema: 'https://modelcontextprotocol.io/schemas/server-card/v1',
      version: '1.0.0',
      protocolVersion: '2025-03-26',
      name: 'lsc-examhub-mcp',
      title: `${ctx.systemName} — ${ctx.orgName}`,
      description: `Read-only MCP interface for ${ctx.orgName} (${ctx.systemName}) public courses, subscription plans, campus metadata, and branch tracking.`,
      endpoint: `${origin}/api/v1/mcp`,
      transport: {
        type: 'streamable-http',
        endpoint: `${origin}/api/v1/mcp`,
      },
      serverInfo: {
        name: 'lsc-examhub-mcp',
        version: '1.0.0',
      },
      capabilities: {
        tools: { listChanged: false },
        resources: { subscribe: false, listChanged: false },
      },
      tools: [
        { name: 'get_institute_info', description: 'Get public institute identity, contact details, and hours.' },
        { name: 'list_courses', description: 'List active published academic courses.' },
        { name: 'list_subscription_plans', description: 'List active examination and material subscription plans.' },
        { name: 'track_branch_request', description: 'Look up public branch request status by trackingId.' },
      ],
      documentationUrl: `${origin}/llms.txt`,
    });
  }

  if (p === '/security.txt' || p === '/.well-known/security.txt') {
    const ctx = await loadPublicSeoContext();
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    return res.send(`# RFC 9116 Security Disclosure Policy — ${ctx.systemName}
Contact: mailto:${ctx.email}
Contact: tel:${ctx.phone.replace(/\s+/g, '')}
Expires: 2027-12-31T23:59:59.000Z
Preferred-Languages: en, bn, hi
Canonical: ${origin}/.well-known/security.txt
Policy: ${origin}/contact
Hiring: ${origin}/about
`);
  }

  if (p === '/ai-plugin.json' || p === '/.well-known/ai-plugin.json') {
    const ctx = await loadPublicSeoContext();
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    return res.json({
      schema_version: 'v1',
      name_for_human: ctx.systemName,
      name_for_model: 'lsc_examhub',
      description_for_human: `${ctx.orgName} LMS, online examination portal, course catalog, admission registration, and multi-branch directory.`,
      description_for_model: `Information hub for ${ctx.orgName} (${ctx.systemName}): public course catalog, subscription plans, online student registration, branch application tracking, and OMR examination system details.`,
      auth: { type: 'none' },
      api: {
        type: 'openapi',
        url: `${origin}/llms-full.txt`,
        is_user_authenticated: false,
      },
      logo_url: `${origin}/logo/logo.png`,
      contact_email: ctx.email,
      legal_info_url: `${origin}/about`,
    });
  }

  return next();
}

const MCP_TOOLS = [
  {
    name: 'get_institute_info',
    description: 'Get public institute identity, campus address, email, phone, and working hours.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'list_courses',
    description: 'List active public academic courses.',
    inputSchema: {
      type: 'object',
      properties: { query: { type: 'string', description: 'Optional keyword filter' } },
      additionalProperties: false,
    },
  },
  {
    name: 'list_subscription_plans',
    description: 'List active subscription plans.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'track_branch_request',
    description: 'Track branch affiliation request status by Temporary Tracking ID.',
    inputSchema: {
      type: 'object',
      properties: { trackingId: { type: 'string' } },
      required: ['trackingId'],
      additionalProperties: false,
    },
  },
];

async function handleMcpRequest(req, res) {
  const origin = resolveRequestOrigin(req);
  if (req.method === 'GET') {
    const ctx = await loadPublicSeoContext();
    return res.status(200).json({
      name: 'lsc-examhub-mcp',
      version: '1.0.0',
      protocolVersion: '2025-03-26',
      title: `${ctx.systemName} — ${ctx.orgName}`,
      endpoint: `${origin}/api/v1/mcp`,
      capabilities: { tools: { listChanged: false }, resources: { subscribe: false, listChanged: false } },
      tools: MCP_TOOLS,
    });
  }

  const rpc = req.body && typeof req.body === 'object' ? req.body : {};
  const id = rpc.id !== undefined ? rpc.id : null;
  const method = rpc.method;

  if (method === 'initialize') {
    return res.status(200).json({
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: '2025-03-26',
        serverInfo: { name: 'lsc-examhub-mcp', version: '1.0.0' },
        capabilities: { tools: { listChanged: false }, resources: { subscribe: false, listChanged: false } },
      },
    });
  }

  if (method === 'notifications/initialized' || method === 'ping') {
    return res.status(200).json({ jsonrpc: '2.0', id, result: {} });
  }

  if (method === 'tools/list') {
    return res.status(200).json({ jsonrpc: '2.0', id, result: { tools: MCP_TOOLS } });
  }

  if (method === 'resources/list') {
    return res.status(200).json({
      jsonrpc: '2.0',
      id,
      result: {
        resources: [
          { uri: `${origin}/llms.txt`, name: 'LLMs Overview', mimeType: 'text/plain' },
          { uri: `${origin}/llms-full.txt`, name: 'Full LLM Reference', mimeType: 'text/plain' },
        ],
      },
    });
  }

  if (method === 'tools/call') {
    const toolName = rpc.params?.name;
    const args = rpc.params?.arguments || {};
    const ctx = await loadPublicSeoContext();

    if (toolName === 'get_institute_info') {
      return res.status(200).json({
        jsonrpc: '2.0',
        id,
        result: {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                {
                  systemName: ctx.systemName,
                  organizationName: ctx.orgName,
                  motto: ctx.motto,
                  email: ctx.email,
                  phone: ctx.phone,
                  address: ctx.address,
                  hours: ctx.hours,
                },
                null,
                2
              ),
            },
          ],
        },
      });
    }

    if (toolName === 'list_courses') {
      const q = String(args.query || '').trim().toLowerCase();
      const filtered = q
        ? ctx.courses.filter(
            (c) => String(c.name || '').toLowerCase().includes(q) || String(c.code || '').toLowerCase().includes(q)
          )
        : ctx.courses;
      return res.status(200).json({
        jsonrpc: '2.0',
        id,
        result: { content: [{ type: 'text', text: JSON.stringify({ count: filtered.length, courses: filtered }, null, 2) }] },
      });
    }

    if (toolName === 'list_subscription_plans') {
      return res.status(200).json({
        jsonrpc: '2.0',
        id,
        result: { content: [{ type: 'text', text: JSON.stringify({ count: ctx.plans.length, plans: ctx.plans }, null, 2) }] },
      });
    }

    if (toolName === 'track_branch_request') {
      const trackingId = String(args.trackingId || '').trim().toUpperCase();
      if (!trackingId) {
        return res.status(200).json({
          jsonrpc: '2.0',
          id,
          result: { isError: true, content: [{ type: 'text', text: 'trackingId is required.' }] },
        });
      }
      const reqRow = await prisma.branchRequest.findUnique({
        where: { trackingId },
        select: { trackingId: true, applicantName: true, branchOption: true, status: true, createdAt: true },
      });
      return res.status(200).json({
        jsonrpc: '2.0',
        id,
        result: { content: [{ type: 'text', text: JSON.stringify(reqRow || { error: 'Tracking ID not found.' }, null, 2) }] },
      });
    }

    return res.status(200).json({
      jsonrpc: '2.0',
      id,
      error: { code: -32601, message: `Unknown tool: ${toolName}` },
    });
  }

  return res.status(200).json({
    jsonrpc: '2.0',
    id,
    error: { code: -32601, message: `Unsupported MCP method: ${method}` },
  });
}

module.exports = {
  applySecurityHeaders,
  handleSeoAndAiRoutes,
  handleMcpRequest,
};
