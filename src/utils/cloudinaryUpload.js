import { Readable } from 'stream';
import { cloudinary } from '../config/cloudinary.js';
import { env } from '../config/env.js';
import { AppError } from './AppError.js';

const ensureConfigured = () => {
  if (!env.isCloudinaryConfigured) {
    throw new AppError(
      'File storage (Cloudinary) is not configured yet. Please add CLOUDINARY_* keys in server/.env.',
      503,
      'STORAGE_NOT_CONFIGURED'
    );
  }
};

export const uploadBufferToCloudinary = (
  buffer,
  {
    folder = 'coworking/misc',
    resourceType = 'image',
    type = 'upload',
    transformation = undefined,
  } = {}
) => {
  ensureConfigured();

  return new Promise((resolve, reject) => {
    const options = {
      folder,
      resource_type: resourceType,
      type,
      ...(transformation ? { transformation } : {}),
    };

    const uploadStream = cloudinary.uploader.upload_stream(options, (error, result) => {
      if (error || !result) {
        return reject(
          new AppError(error?.message || 'Cloud upload failed.', 502, 'UPLOAD_FAILED')
        );
      }
      return resolve({
        url: result.secure_url,
        publicId: result.public_id,
        format: result.format,
        bytes: result.bytes,
        resourceType: result.resource_type,
      });
    });

    Readable.from(buffer).pipe(uploadStream);
  });
};

export const deleteFromCloudinary = async (publicId, { resourceType = 'image', type = 'upload' } = {}) => {
  if (!publicId || !env.isCloudinaryConfigured) return false;
  try {
    await cloudinary.uploader.destroy(publicId, {
      resource_type: resourceType,
      type,
    });
    return true;
  } catch (_err) {
    return false;
  }
};

export const getSignedDocumentUrl = (
  publicId,
  { fileName = '', expiresInSeconds = 900 } = {}
) => {
  if (!publicId || !env.isCloudinaryConfigured) return null;
  const isPdf = String(fileName || '').toLowerCase().endsWith('.pdf');
  const extMatch = String(fileName || '').toLowerCase().match(/\.([a-z0-9]+)$/);
  const format = isPdf ? '' : extMatch ? extMatch[1] : '';
  const expiresAt = Math.floor(Date.now() / 1000) + expiresInSeconds;

  return cloudinary.utils.private_download_url(publicId, format, {
    resource_type: isPdf ? 'raw' : 'image',
    type: 'authenticated',
    expires_at: expiresAt,
    attachment: false,
  });
};
