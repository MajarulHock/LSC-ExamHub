// ============================================================
// LSC ExamHub - Pure Node SMTP Email & WhatsApp Webhook Dispatcher
// Zero external dependencies; works with Hostinger/Gmail/Custom SMTP
// via .env or SystemSetting keys (`smtp_*`, `whatsapp_*`).
// ============================================================

const net = require('net');
const tls = require('tls');
const prisma = require('../config/database');
const env = require('../config/env');
const { getCircuitBreaker } = require('../utils/circuitBreaker');
const { defaultQueue } = require('../utils/jobQueue');

async function resolveMessagingConfig() {
  const keys = [
    'smtp_host',
    'smtp_port',
    'smtp_secure',
    'smtp_user',
    'smtp_pass',
    'smtp_from',
    'whatsapp_webhook_url',
    'whatsapp_api_token',
  ];

  const rows = await prisma.systemSetting.findMany({
    where: { key: { in: keys } },
    select: { key: true, value: true },
  }).catch(() => []);

  const dbMap = new Map(rows.map((r) => [r.key, r.value]));
  const pick = (dbKey, envKey, fallback = '') => {
    const dbVal = dbMap.get(dbKey);
    if (dbVal !== undefined && String(dbVal).trim() !== '') return String(dbVal).trim();
    const envVal = process.env[envKey];
    if (envVal !== undefined && String(envVal).trim() !== '') return String(envVal).trim();
    return fallback;
  };

  const smtpHost = pick('smtp_host', 'SMTP_HOST', '');
  const smtpPortRaw = parseInt(pick('smtp_port', 'SMTP_PORT', '587'), 10);
  const smtpPort = Number.isFinite(smtpPortRaw) && smtpPortRaw > 0 ? smtpPortRaw : 587;
  const smtpSecureRaw = pick('smtp_secure', 'SMTP_SECURE', smtpPort === 465 ? 'true' : 'false').toLowerCase();
  const smtpSecure = smtpSecureRaw === 'true' || smtpPort === 465;
  const smtpUser = pick('smtp_user', 'SMTP_USER', '');
  const smtpPass = pick('smtp_pass', 'SMTP_PASS', '');
  const smtpFrom = pick('smtp_from', 'SMTP_FROM', smtpUser || `no-reply@${smtpHost || 'learnstudycenter.com'}`);

  const whatsappWebhookUrl = pick('whatsapp_webhook_url', 'WHATSAPP_WEBHOOK_URL', '');
  const whatsappApiToken = pick('whatsapp_api_token', 'WHATSAPP_API_TOKEN', '');

  return {
    smtpHost,
    smtpPort,
    smtpSecure,
    smtpUser,
    smtpPass,
    smtpFrom,
    emailConfigured: Boolean(smtpHost),
    whatsappWebhookUrl,
    whatsappApiToken,
    whatsappConfigured: Boolean(whatsappWebhookUrl),
  };
}

function readSmtpReply(socket, timeoutMs = 10000) {
  return new Promise((resolve, reject) => {
    let buffer = '';
    const onTimeout = () => {
      cleanup();
      reject(new Error('SMTP connection timed out waiting for server response.'));
    };
    const onError = (err) => {
      cleanup();
      reject(err);
    };
    const onClose = () => {
      cleanup();
      reject(new Error('SMTP connection closed unexpectedly.'));
    };
    const onData = (chunk) => {
      buffer += chunk.toString('utf8');
      const lines = buffer.split(/\r?\n/);
      // Keep last partial line
      const trailing = lines.pop();
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        // Final line of SMTP reply has space at index 3 (e.g. "250 OK" vs "250-PIPELINING")
        if (/^\d{3} /.test(line)) {
          cleanup();
          resolve({
            code: parseInt(line.slice(0, 3), 10),
            lines: [...lines.slice(0, i + 1)],
            raw: buffer,
          });
          return;
        }
      }
      buffer = trailing !== undefined ? lines.join('\r\n') + (lines.length ? '\r\n' : '') + trailing : buffer;
    };

    const timer = setTimeout(onTimeout, timeoutMs);
    function cleanup() {
      clearTimeout(timer);
      socket.removeListener('data', onData);
      socket.removeListener('error', onError);
      socket.removeListener('close', onClose);
    }

    socket.on('data', onData);
    socket.once('error', onError);
    socket.once('close', onClose);
  });
}

async function sendSmtpCommand(socket, cmd, expectedCodes) {
  socket.write(`${cmd}\r\n`);
  const reply = await readSmtpReply(socket);
  if (!expectedCodes.includes(reply.code)) {
    throw new Error(`SMTP error (${reply.code}) on "${cmd.split(' ')[0]}": ${reply.lines.join(' | ')}`);
  }
  return reply;
}

function dotStuffBody(text) {
  return String(text || '')
    .replace(/\r?\n/g, '\r\n')
    .replace(/^\./gm, '..');
}

function extractEmailAddress(addr) {
  const match = String(addr || '').match(/<([^>]+)>/);
  return (match ? match[1] : String(addr || '')).trim();
}

/**
 * Send email directly via RFC 5321 SMTP over net/tls.
 */
async function sendEmail({ to, subject, text, html = null, configOverride = null }) {
  const smtpBreaker = getCircuitBreaker('smtp', { failureThreshold: 5, resetTimeoutMs: 30000 });
  return smtpBreaker.execute(() => sendEmailDirect({ to, subject, text, html, configOverride }));
}

async function sendEmailDirect({ to, subject, text, html = null, configOverride = null }) {
  const cfg = configOverride || (await resolveMessagingConfig());
  if (!cfg.smtpHost) {
    return { delivered: false, reason: 'SMTP_NOT_CONFIGURED' };
  }

  const recipient = extractEmailAddress(to);
  if (!recipient || !recipient.includes('@')) {
    throw new Error('A valid recipient email address is required.');
  }

  const sender = extractEmailAddress(cfg.smtpFrom || cfg.smtpUser || `noreply@${cfg.smtpHost}`);
  const timeoutMs = 10000;

  let socket = await new Promise((resolve, reject) => {
    const rejectUnauthorized = process.env.SMTP_TLS_REJECT_UNAUTHORIZED !== 'false';
    const sock = cfg.smtpSecure
      ? tls.connect({ host: cfg.smtpHost, port: cfg.smtpPort, rejectUnauthorized }, () => resolve(sock))
      : net.createConnection({ host: cfg.smtpHost, port: cfg.smtpPort }, () => resolve(sock));
    sock.setTimeout(timeoutMs);
    sock.once('error', reject);
  });

  try {
    const greeting = await readSmtpReply(socket, timeoutMs);
    if (greeting.code !== 220) {
      throw new Error(`Unexpected SMTP greeting code: ${greeting.code}`);
    }

    const ehloHost = 'examhub.local';
    const ehloReply = await sendSmtpCommand(socket, `EHLO ${ehloHost}`, [250]);
    const supportsStartTls = ehloReply.lines.some((l) => /STARTTLS/i.test(l));

    if (!cfg.smtpSecure && supportsStartTls && process.env.SMTP_DISABLE_STARTTLS !== 'true') {
      await sendSmtpCommand(socket, 'STARTTLS', [220]);
      const rejectUnauthorized = process.env.SMTP_TLS_REJECT_UNAUTHORIZED !== 'false';
      socket = await new Promise((resolve, reject) => {
        const tlsSock = tls.connect({ socket, servername: cfg.smtpHost, rejectUnauthorized }, () => resolve(tlsSock));
        tlsSock.once('error', reject);
      });
      await sendSmtpCommand(socket, `EHLO ${ehloHost}`, [250]);
    }

    if (cfg.smtpUser && cfg.smtpPass) {
      await sendSmtpCommand(socket, 'AUTH LOGIN', [334]);
      await sendSmtpCommand(socket, Buffer.from(cfg.smtpUser, 'utf8').toString('base64'), [334]);
      await sendSmtpCommand(socket, Buffer.from(cfg.smtpPass, 'utf8').toString('base64'), [235]);
    }

    await sendSmtpCommand(socket, `MAIL FROM:<${sender}>`, [250]);
    await sendSmtpCommand(socket, `RCPT TO:<${recipient}>`, [250, 251]);
    await sendSmtpCommand(socket, 'DATA', [354]);

    const boundary = `lsc_boundary_${Date.now()}`;
    const safeSubject = String(subject || 'Learn Study Center Notification').replace(/[\r\n]+/g, ' ');
    const headers = [
      `From: "${env.appName || 'LSC ExamHub'}" <${sender}>`,
      `To: <${recipient}>`,
      `Subject: ${safeSubject}`,
      `Date: ${new Date().toUTCString()}`,
      `MIME-Version: 1.0`,
    ];

    let payload;
    if (html) {
      headers.push(`Content-Type: multipart/alternative; boundary="${boundary}"`);
      payload =
        headers.join('\r\n') +
        '\r\n\r\n' +
        `--${boundary}\r\n` +
        `Content-Type: text/plain; charset=UTF-8\r\n\r\n` +
        dotStuffBody(text || '') +
        `\r\n--${boundary}\r\n` +
        `Content-Type: text/html; charset=UTF-8\r\n\r\n` +
        dotStuffBody(html) +
        `\r\n--${boundary}--\r\n.`;
    } else {
      headers.push(`Content-Type: text/plain; charset=UTF-8`);
      payload = headers.join('\r\n') + '\r\n\r\n' + dotStuffBody(text || '') + '\r\n.';
    }

    const dataReply = await sendSmtpCommand(socket, payload, [250]);
    await sendSmtpCommand(socket, 'QUIT', [221, 250]).catch(() => {});

    return {
      delivered: true,
      mode: 'SMTP',
      recipient,
      serverReply: dataReply.lines[0] || '250 OK',
    };
  } finally {
    if (socket && !socket.destroyed) {
      socket.destroy();
    }
  }
}

async function sendWhatsAppWebhook({ mobile, message, mediaUrl = null, meta = {}, configOverride = null }) {
  const waBreaker = getCircuitBreaker('whatsapp', { failureThreshold: 5, resetTimeoutMs: 30000 });
  return waBreaker.execute(() => sendWhatsAppWebhookDirect({ mobile, message, mediaUrl, meta, configOverride }));
}

async function sendWhatsAppWebhookDirect({ mobile, message, mediaUrl = null, meta = {}, configOverride = null }) {
  const cfg = configOverride || (await resolveMessagingConfig());
  if (!cfg.whatsappWebhookUrl) {
    return { delivered: false, reason: 'WHATSAPP_WEBHOOK_NOT_CONFIGURED' };
  }

  const headers = { 'Content-Type': 'application/json' };
  if (cfg.whatsappApiToken) {
    headers.Authorization = `Bearer ${cfg.whatsappApiToken}`;
  }

  const res = await fetch(cfg.whatsappWebhookUrl, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      channel: 'whatsapp',
      to: String(mobile || '').trim(),
      message: String(message || ''),
      mediaUrl: mediaUrl || null,
      meta,
      sentAt: new Date().toISOString(),
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`WhatsApp webhook responded HTTP ${res.status}: ${errText.slice(0, 180)}`);
  }

  return {
    delivered: true,
    mode: 'WEBHOOK',
    status: res.status,
  };
}

async function getMessagingCapabilities() {
  const cfg = await resolveMessagingConfig();
  return {
    emailConfigured: cfg.emailConfigured,
    whatsappConfigured: cfg.whatsappConfigured,
    smtpHost: cfg.smtpHost || null,
    smtpPort: cfg.emailConfigured ? cfg.smtpPort : null,
    smtpFrom: cfg.emailConfigured ? cfg.smtpFrom : null,
  };
}

defaultQueue.registerHandler('SEND_EMAIL', async (payload) => sendEmail(payload));
defaultQueue.registerHandler('SEND_WHATSAPP_WEBHOOK', async (payload) => sendWhatsAppWebhook(payload));

function enqueueEmail(payload, opts = {}) {
  return defaultQueue.enqueue('SEND_EMAIL', payload, opts);
}

function enqueueWhatsApp(payload, opts = {}) {
  return defaultQueue.enqueue('SEND_WHATSAPP_WEBHOOK', payload, opts);
}

module.exports = {
  resolveMessagingConfig,
  sendEmail,
  sendWhatsAppWebhook,
  getMessagingCapabilities,
  enqueueEmail,
  enqueueWhatsApp,
};
