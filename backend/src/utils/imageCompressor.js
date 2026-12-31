const fs = require('fs');
const path = require('path');
const { Jimp, JimpMime } = require('jimp');

const MAX_STUDENT_DOCUMENT_BYTES = 200 * 1024; // 200 KB hard ceiling
const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.bmp', '.tiff']);

/**
 * Checks whether an uploaded file (or path) represents a raster image.
 */
function isImageFile(file) {
  if (!file) return false;
  const mime = (file.mimetype || '').toLowerCase();
  const ext = path.extname(file.filename || file.originalname || file.path || '').toLowerCase();
  return mime.startsWith('image/') || IMAGE_EXTENSIONS.has(ext);
}

/**
 * Removes an uploaded file inside /uploads safely if it exists.
 */
function deleteUploadedFileIfLocal(urlPath) {
  if (!urlPath || typeof urlPath !== 'string' || !urlPath.startsWith('/uploads/')) return;
  try {
    const uploadsRoot = path.resolve(process.cwd(), 'uploads');
    const relative = urlPath.replace(/^\/uploads\//, '');
    const resolved = path.resolve(uploadsRoot, relative);
    if (!resolved.startsWith(uploadsRoot + path.sep)) return;
    fs.promises.unlink(resolved).catch(() => {});
  } catch (err) {
    console.warn('Non-fatal error cleaning uploaded file:', urlPath, err.message);
  }
}

/**
 * Ensures an uploaded student document, photo, or payment proof fits within maxBytes (default 200 KB)
 * while preserving visual clarity. Images exceeding maxBytes are adaptively compressed via Jimp.
 */
async function ensureCompressedDocument(file, urlPrefix, maxBytes = MAX_STUDENT_DOCUMENT_BYTES) {
  if (!file || !file.path) return null;

  const currentStat = await fs.promises.stat(file.path);
  const currentSize = currentStat.size;

  if (!isImageFile(file)) {
    if (currentSize > maxBytes) {
      await fs.promises.unlink(file.path).catch(() => {});
      const err = new Error(
        `Uploaded file "${file.originalname || file.filename}" is ${Math.ceil(currentSize / 1024)} KB, exceeding the 200 KB limit. Please upload an image (auto-compressed to <= 200 KB) or a compressed PDF <= 200 KB.`
      );
      err.statusCode = 400;
      throw err;
    }
    return {
      urlPath: `${urlPrefix}/${file.filename}`,
      filename: file.filename,
      size: currentSize,
      mimetype: file.mimetype || 'application/octet-stream',
      compressed: false,
      originalSize: currentSize,
    };
  }

  if (currentSize <= maxBytes) {
    return {
      urlPath: `${urlPrefix}/${file.filename}`,
      filename: file.filename,
      size: currentSize,
      mimetype: file.mimetype || 'image/jpeg',
      compressed: false,
      originalSize: currentSize,
    };
  }

  const yieldEventLoop = () => new Promise((resolve) => setImmediate(resolve));

  await yieldEventLoop();
  let img = await Jimp.read(file.path);
  const { width, height } = img.bitmap;
  const initialMaxDim = currentSize > maxBytes * 3 ? 1280 : 1800;
  if (width > initialMaxDim || height > initialMaxDim) {
    img = width >= height ? img.resize({ w: initialMaxDim }) : img.resize({ h: initialMaxDim });
  }

  let bestBuffer = null;
  const qualitySteps = [84, 70, 56];

  for (const quality of qualitySteps) {
    await yieldEventLoop();
    const buf = await img.getBuffer(JimpMime.jpeg, { quality });
    bestBuffer = buf;
    if (buf.length <= maxBytes) {
      break;
    }
  }

  if (bestBuffer && bestBuffer.length > maxBytes) {
    const dimensionSteps = [960, 720, 540, 420];
    const scaledQualities = [68, 52];

    outer: for (const maxDim of dimensionSteps) {
      await yieldEventLoop();
      const curW = img.bitmap.width;
      const curH = img.bitmap.height;
      if (curW > maxDim || curH > maxDim) {
        img = curW >= curH ? img.resize({ w: maxDim }) : img.resize({ h: maxDim });
      }
      for (const quality of scaledQualities) {
        await yieldEventLoop();
        const buf = await img.getBuffer(JimpMime.jpeg, { quality });
        bestBuffer = buf;
        if (buf.length <= maxBytes) {
          break outer;
        }
      }
    }
  }

  if (!bestBuffer || bestBuffer.length > maxBytes) {
    const buf = await img.getBuffer(JimpMime.jpeg, { quality: 32 });
    bestBuffer = buf;
  }

  if (bestBuffer.length > maxBytes) {
    await fs.promises.unlink(file.path).catch(() => {});
    const err = new Error('Unable to compress uploaded image within 200 KB. Please choose a clearer smaller scan.');
    err.statusCode = 400;
    throw err;
  }

  const parsed = path.parse(file.path);
  const newFilename = `${parsed.name}.jpg`;
  const newPath = path.join(parsed.dir, newFilename);

  await fs.promises.writeFile(newPath, bestBuffer);
  if (path.resolve(newPath) !== path.resolve(file.path)) {
    await fs.promises.unlink(file.path).catch(() => {});
  }

  return {
    urlPath: `${urlPrefix}/${newFilename}`,
    filename: newFilename,
    size: bestBuffer.length,
    mimetype: 'image/jpeg',
    compressed: true,
    originalSize: currentSize,
  };
}

module.exports = {
  MAX_STUDENT_DOCUMENT_BYTES,
  isImageFile,
  deleteUploadedFileIfLocal,
  ensureCompressedDocument,
};
