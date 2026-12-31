export const MAX_STUDENT_DOC_BYTES = 200 * 1024; // 200 KB

export function formatBytesCompact(bytes) {
  const num = Number(bytes) || 0;
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(2)} MB`;
}

export function isRasterImageFile(file) {
  if (!file) return false;
  const mime = (file.type || '').toLowerCase();
  const name = (file.name || '').toLowerCase();
  return mime.startsWith('image/') || /\.(png|jpe?g|webp|bmp|gif)$/i.test(name);
}

function loadImageElement(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(objectUrl);
      reject(err || new Error('Unable to decode image file.'));
    };
    img.src = objectUrl;
  });
}

function canvasToJpegBlob(canvas, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) return reject(new Error('Image encoding failed.'));
        resolve(blob);
      },
      'image/jpeg',
      quality
    );
  });
}

/**
 * Automatically compresses an uploaded registration/student document or photo
 * to fit strictly under 200 KB while preserving aspect ratio and visual sharpness.
 */
export async function compressDocumentFile(file, maxBytes = MAX_STUDENT_DOC_BYTES) {
  if (!file) {
    return { file: null, originalSize: 0, finalSize: 0, wasCompressed: false };
  }

  if (!isRasterImageFile(file)) {
    if (file.size > maxBytes) {
      throw new Error(
        `File "${file.name}" (${formatBytesCompact(file.size)}) exceeds 200 KB. Please upload an image (auto-compressed cleanly under 200 KB) or a PDF under 200 KB.`
      );
    }
    return {
      file,
      originalSize: file.size,
      finalSize: file.size,
      wasCompressed: false,
    };
  }

  if (file.size <= maxBytes) {
    return {
      file,
      originalSize: file.size,
      finalSize: file.size,
      wasCompressed: false,
    };
  }

  const img = await loadImageElement(file);
  const srcWidth = img.naturalWidth || img.width || 1200;
  const srcHeight = img.naturalHeight || img.height || 900;

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');

  const drawScaled = (maxDim) => {
    let targetW = srcWidth;
    let targetH = srcHeight;
    if (targetW > maxDim || targetH > maxDim) {
      if (targetW >= targetH) {
        targetH = Math.max(1, Math.round((targetH * maxDim) / targetW));
        targetW = maxDim;
      } else {
        targetW = Math.max(1, Math.round((targetW * maxDim) / targetH));
        targetH = maxDim;
      }
    }
    canvas.width = targetW;
    canvas.height = targetH;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, targetW, targetH);
  };

  let bestBlob = null;
  const initialDims = [1800];
  const initialQualities = [0.92, 0.86, 0.80, 0.74, 0.68, 0.60, 0.52];

  drawScaled(initialDims[0]);
  for (const q of initialQualities) {
    const blob = await canvasToJpegBlob(canvas, q);
    bestBlob = blob;
    if (blob.size <= maxBytes) {
      break;
    }
  }

  if (!bestBlob || bestBlob.size > maxBytes) {
    const stepDims = [1440, 1152, 920, 740, 580, 460];
    const stepQualities = [0.84, 0.74, 0.64, 0.54, 0.44];
    outer: for (const maxDim of stepDims) {
      drawScaled(maxDim);
      for (const q of stepQualities) {
        const blob = await canvasToJpegBlob(canvas, q);
        bestBlob = blob;
        if (blob.size <= maxBytes) {
          break outer;
        }
      }
    }
  }

  if (!bestBlob || bestBlob.size > maxBytes) {
    bestBlob = await canvasToJpegBlob(canvas, 0.32);
  }

  if (bestBlob.size > maxBytes) {
    throw new Error('Could not compress image under 200 KB. Please choose a smaller resolution file.');
  }

  const baseName = (file.name || 'document').replace(/\.[^.]+$/, '');
  const compressedFile = new File([bestBlob], `${baseName}.jpg`, {
    type: 'image/jpeg',
    lastModified: Date.now(),
  });

  return {
    file: compressedFile,
    originalSize: file.size,
    finalSize: compressedFile.size,
    wasCompressed: true,
  };
}
