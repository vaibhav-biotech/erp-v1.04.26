/**
 * Resize and compress images to WebP before S3 upload. Uses sharp when installed.
 */
let sharp = null;
try {
  sharp = require('sharp');
} catch {
  console.warn('[imageOptimize] sharp not installed — images upload without optimization');
}

const DEFAULT_MAX_WIDTH = parseInt(process.env.BULK_IMAGE_MAX_WIDTH || '1000', 10);
const DEFAULT_WEBP_QUALITY = parseInt(process.env.BULK_IMAGE_WEBP_QUALITY || '78', 10);

const OPTIMIZABLE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/avif',
  'image/tiff',
  'image/heic',
  'image/heif',
]);

const isOptimizableImage = (contentType = '') => {
  const normalized = String(contentType || '').toLowerCase().split(';')[0].trim();
  return OPTIMIZABLE_MIME_TYPES.has(normalized);
};

/**
 * @param {Buffer} inputBuffer
 * @param {{ maxWidth?: number, quality?: number, fallbackContentType?: string }} [options]
 * @returns {Promise<{ buffer: Buffer, contentType: string, ext: string, optimized: boolean, originalBytes: number, outputBytes: number }>}
 */
const optimizeImage = async (inputBuffer, options = {}) => {
  const originalBytes = inputBuffer?.length || 0;
  const fallbackContentType = options.fallbackContentType || 'image/jpeg';
  const maxWidth = Number.isFinite(options.maxWidth) && options.maxWidth > 0
    ? options.maxWidth
    : DEFAULT_MAX_WIDTH;
  const quality = Number.isFinite(options.quality) && options.quality > 0 && options.quality <= 100
    ? options.quality
    : DEFAULT_WEBP_QUALITY;

  if (!sharp || !inputBuffer || originalBytes === 0) {
    return {
      buffer: inputBuffer,
      contentType: fallbackContentType,
      ext: fallbackContentType.includes('webp') ? 'webp' : fallbackContentType.includes('png') ? 'png' : 'jpg',
      optimized: false,
      originalBytes,
      outputBytes: originalBytes,
    };
  }

  try {
    const buffer = await sharp(inputBuffer, { failOn: 'none' })
      .rotate()
      .resize({
        width: maxWidth,
        height: maxWidth,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .webp({ quality, effort: 4 })
      .toBuffer();

    return {
      buffer,
      contentType: 'image/webp',
      ext: 'webp',
      optimized: true,
      originalBytes,
      outputBytes: buffer.length,
    };
  } catch (error) {
    console.warn('[imageOptimize] Failed, using original:', error.message);
    return {
      buffer: inputBuffer,
      contentType: fallbackContentType,
      ext: fallbackContentType.includes('webp') ? 'webp' : fallbackContentType.includes('png') ? 'png' : 'jpg',
      optimized: false,
      originalBytes,
      outputBytes: originalBytes,
    };
  }
};

module.exports = { optimizeImage, isOptimizableImage };
