import multer from 'multer';
import { AppError } from '../utils/AppError.js';

const IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const DOCUMENT_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

const createFilter = (allowedMimeTypes, label) => (_req, file, cb) => {
  if (allowedMimeTypes.includes(file.mimetype)) {
    return cb(null, true);
  }
  return cb(
    new AppError(
      `Unsupported ${label} file type (${file.mimetype}). Allowed: ${allowedMimeTypes.join(', ')}.`,
      400,
      'INVALID_FILE_TYPE'
    ),
    false
  );
};

const storage = multer.memoryStorage();

export const avatarUpload = multer({
  storage,
  limits: { fileSize: 3 * 1024 * 1024, files: 1 },
  fileFilter: createFilter(IMAGE_MIME_TYPES, 'avatar'),
});

export const workspaceImagesUpload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024, files: 10 },
  fileFilter: createFilter(IMAGE_MIME_TYPES, 'image'),
});

export const reviewImagesUpload = multer({
  storage,
  limits: { fileSize: 4 * 1024 * 1024, files: 5 },
  fileFilter: createFilter(IMAGE_MIME_TYPES, 'image'),
});

export const ownerDocumentUpload = multer({
  storage,
  limits: { fileSize: 8 * 1024 * 1024, files: 1 },
  fileFilter: createFilter(DOCUMENT_MIME_TYPES, 'verification document'),
});
