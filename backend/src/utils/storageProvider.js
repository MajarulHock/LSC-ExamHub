// ============================================================
// LSC ExamHub - Pluggable Object Storage Provider (Local Disk | S3/R2 SigV4)
// Enables seamless local Hostinger disk storage OR multi-node S3/R2 cloud
// storage via STORAGE_PROVIDER=s3 + zero external dependencies.
// ============================================================

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { getCircuitBreaker } = require('./circuitBreaker');

function getStorageConfig() {
  const provider = String(process.env.STORAGE_PROVIDER || 'local').trim().toLowerCase() === 's3' ? 's3' : 'local';
  return {
    provider,
    bucket: process.env.S3_BUCKET || '',
    region: process.env.S3_REGION || 'us-east-1',
    endpoint: (process.env.S3_ENDPOINT || '').replace(/\/+$/, ''),
    accessKeyId: process.env.S3_ACCESS_KEY_ID || '',
    secretAccessKey: process.env.S3_SECRET_ACCESS_KEY || '',
    publicBaseUrl: (process.env.S3_PUBLIC_BASE_URL || '').replace(/\/+$/, ''),
    localUploadsDir: path.resolve(__dirname, '../../uploads'),
  };
}

function sha256Hex(data) {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function hmacSha256(key, data) {
  return crypto.createHmac('sha256', key).update(data).digest();
}

/**
 * Compute AWS Signature Version 4 headers for S3 / R2 / MinIO object operations.
 */
function buildAwsSigV4Headers({
  method = 'PUT',
  urlString,
  payloadBuffer = Buffer.alloc(0),
  contentType = 'application/octet-stream',
  region = 'us-east-1',
  service = 's3',
  accessKeyId,
  secretAccessKey,
  now = new Date(),
}) {
  const url = new URL(urlString);
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = sha256Hex(payloadBuffer);

  const canonicalUri = url.pathname || '/';
  const canonicalQuery = url.search ? url.search.slice(1) : '';
  const canonicalHeaders =
    `content-type:${contentType}\n` +
    `host:${url.host}\n` +
    `x-amz-content-sha256:${payloadHash}\n` +
    `x-amz-date:${amzDate}\n`;
  const signedHeaders = 'content-type;host;x-amz-content-sha256;x-amz-date';

  const canonicalRequest = [
    method.toUpperCase(),
    canonicalUri,
    canonicalQuery,
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const kDate = hmacSha256(`AWS4${secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, service);
  const kSigning = hmacSha256(kService, 'aws4_request');
  const signature = crypto.createHmac('sha256', kSigning).update(stringToSign).digest('hex');

  return {
    'Content-Type': contentType,
    'x-amz-date': amzDate,
    'x-amz-content-sha256': payloadHash,
    Authorization: `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
  };
}

/**
 * Store a buffer / file cleanly to Local disk OR remote S3-compatible bucket.
 */
async function storeObject({ key, buffer, contentType = 'application/octet-stream' }) {
  const cleanKey = String(key || '').replace(/^\/+/, '').replace(/\.\.(\/|\\)/g, '');
  if (!cleanKey) throw new Error('Storage object key is required.');
  const cfg = getStorageConfig();

  if (cfg.provider === 's3' && cfg.bucket && cfg.accessKeyId && cfg.secretAccessKey) {
    const base = cfg.endpoint || `https://${cfg.bucket}.s3.${cfg.region}.amazonaws.com`;
    const objectUrl = cfg.endpoint ? `${base}/${cfg.bucket}/${cleanKey}` : `${base}/${cleanKey}`;
    const headers = buildAwsSigV4Headers({
      method: 'PUT',
      urlString: objectUrl,
      payloadBuffer: buffer,
      contentType,
      region: cfg.region,
      accessKeyId: cfg.accessKeyId,
      secretAccessKey: cfg.secretAccessKey,
    });

    const storageBreaker = getCircuitBreaker('object_storage', { failureThreshold: 4, resetTimeoutMs: 25000 });
    const resp = await storageBreaker.execute(async () => {
      const r = await fetch(objectUrl, { method: 'PUT', headers, body: buffer });
      if (!r.ok) {
        throw new Error(`S3 upload failed with HTTP ${r.status}`);
      }
      return r;
    });
    void resp;
    return {
      provider: 's3',
      key: cleanKey,
      urlPath: cfg.publicBaseUrl ? `${cfg.publicBaseUrl}/${cleanKey}` : objectUrl,
    };
  }

  const destPath = path.join(cfg.localUploadsDir, cleanKey);
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  await fs.promises.writeFile(destPath, buffer);
  return {
    provider: 'local',
    key: cleanKey,
    filePath: destPath,
    urlPath: `/uploads/${cleanKey.replace(/\\/g, '/')}`,
  };
}

module.exports = {
  getStorageConfig,
  buildAwsSigV4Headers,
  storeObject,
};
