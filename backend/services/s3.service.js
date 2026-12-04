const AWS = require('aws-sdk');
const crypto = require('crypto');

const s3 = new AWS.S3({
  accessKeyId: process.env.AWS_ACCESS_KEY_ID,
  secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
  region: process.env.AWS_REGION
});

const MIME_TO_EXT = {
  'image/webp': 'webp',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif',
  'image/avif': 'avif',
  'image/svg+xml': 'svg',
};

const buildS3ObjectUrl = (bucket, key) => {
  const region = process.env.AWS_REGION || 'us-east-1';
  const encodedKey = key.split('/').map(encodeURIComponent).join('/');
  if (region === 'us-east-1') {
    return `https://${bucket}.s3.amazonaws.com/${encodedKey}`;
  }
  return `https://${bucket}.s3.${region}.amazonaws.com/${encodedKey}`;
};

const isOwnS3Url = (rawUrl) => {
  const bucket = (process.env.AWS_S3_BUCKET_NAME || '').trim().toLowerCase();
  if (!bucket || !rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host === `${bucket}.s3.amazonaws.com` ||
      (host.startsWith(`${bucket}.s3.`) && host.endsWith('.amazonaws.com')) ||
      (host.startsWith('s3.') && host.endsWith('.amazonaws.com') && parsed.pathname.toLowerCase().startsWith(`/${bucket}/`))
    );
  } catch {
    return false;
  }
};

const uploadImageToS3 = async (fileBuffer, fileName, contentType = 'image/webp', folder = 'products') => {
  try {
    const bucket = process.env.AWS_S3_BUCKET_NAME || '';
    const normalizedType = String(contentType || 'image/webp').toLowerCase().split(';')[0].trim();
    const rawExt = String(fileName || '').includes('.')
      ? String(fileName).split('.').pop().toLowerCase().replace(/[^a-z0-9]/g, '')
      : '';
    const fileExtension = MIME_TO_EXT[normalizedType] || rawExt || 'webp';

    // Sanitize folder path (prevent traversal or leading/trailing slashes)
    const safeFolder = String(folder || 'products')
      .replace(/\.\./g, '')
      .replace(/[^a-zA-Z0-9/_-]/g, '')
      .replace(/^\/+|\/+$/g, '') || 'products';

    // Content-addressed key (SHA-256) prevents duplicate files on S3
    const contentHash = crypto.createHash('sha256').update(fileBuffer).digest('hex');
    const uniqueFileName = `${safeFolder}/img-${contentHash}.${fileExtension}`;

    // Skip upload if the exact same file already exists on S3
    try {
      await s3.headObject({ Bucket: bucket, Key: uniqueFileName }).promise();
      return {
        success: true,
        url: buildS3ObjectUrl(bucket, uniqueFileName),
        deduplicated: true,
        key: uniqueFileName,
      };
    } catch (headErr) {
      const code = headErr?.code || headErr?.statusCode;
      if (code !== 'NotFound' && code !== 'NoSuchKey' && code !== 404 && code !== 'Forbidden' && code !== 403) {
        console.warn('[S3] headObject check skipped:', headErr.message);
      }
    }

    const params = {
      Bucket: bucket,
      Key: uniqueFileName,
      Body: fileBuffer,
      ContentType: normalizedType,
      CacheControl: 'public, max-age=31536000, immutable',
    };

    const result = await s3.upload(params).promise();

    return {
      success: true,
      url: result.Location,
      deduplicated: false,
      key: uniqueFileName,
    };
  } catch (error) {
    console.error('S3 Upload Error:', error);
    return {
      success: false,
      error: error.message || 'Failed to upload image to S3'
    };
  }
};

const deleteImageFromS3 = async (imageUrl) => {
  try {
    // Extract key from URL
    const url = new URL(imageUrl);
    const key = url.pathname.substring(1); // Remove leading slash

    const params = {
      Bucket: process.env.AWS_S3_BUCKET_NAME || '',
      Key: key
    };

    await s3.deleteObject(params).promise();

    return {
      success: true
    };
  } catch (error) {
    console.error('S3 Delete Error:', error);
    return {
      success: false,
      error: error.message || 'Failed to delete image from S3'
    };
  }
};

const getS3Client = () => s3;

module.exports = {
  uploadImageToS3,
  deleteImageFromS3,
  getS3Client,
  isOwnS3Url,
};
