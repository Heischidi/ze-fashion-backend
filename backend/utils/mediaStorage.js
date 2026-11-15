const cloudinary = require('cloudinary').v2;
const multer = require('multer');
const { v4: uuidv4 } = require('uuid');

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024 // 10 MB per image
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype && file.mimetype.startsWith('image/')) {
      return cb(null, true);
    }
    cb(new Error('Only image files (JPG, PNG, WebP, etc.) are allowed'));
  }
});

let assetsTablePromise = null;

async function ensureAssetsTable(db) {
  if (!assetsTablePromise) {
    assetsTablePromise = db.exec(`CREATE TABLE IF NOT EXISTS uploaded_assets (
      id VARCHAR(64) PRIMARY KEY,
      mime_type VARCHAR(120) NOT NULL,
      filename TEXT DEFAULT '',
      size_bytes INTEGER DEFAULT 0,
      data BYTEA NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );`).catch(err => {
      assetsTablePromise = null;
      throw err;
    });
  }
  return assetsTablePromise;
}

function hasCloudinaryConfig() {
  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = process.env;
  return Boolean(
    CLOUDINARY_CLOUD_NAME &&
    CLOUDINARY_API_KEY &&
    CLOUDINARY_API_SECRET &&
    CLOUDINARY_CLOUD_NAME !== 'test'
  );
}

function uploadBufferToCloudinary(buffer, publicId) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: 'ze-fashion',
        public_id: publicId,
        resource_type: 'image'
      },
      (error, result) => {
        if (error) return reject(error);
        resolve(result);
      }
    );
    stream.end(buffer);
  });
}

function buildPublicBaseUrl(req) {
  if (process.env.BACKEND_PUBLIC_URL) {
    return process.env.BACKEND_PUBLIC_URL.replace(/\/+$/, '');
  }
  const forwardedProto = req.headers && req.headers['x-forwarded-proto'];
  const proto = String(forwardedProto || req.protocol || 'https').split(',')[0].trim();
  const host = typeof req.get === 'function' ? req.get('host') : '';
  if (!host) return 'https://ze-fashion-backend.onrender.com';
  return `${proto}://${host}`;
}

/**
 * Uploads an image via Cloudinary if configured and working; automatically
 * falls back to persistent PostgreSQL storage served via /api/media/asset/:id.
 */
async function storeUploadedFile(db, file, req) {
  if (!file || !file.buffer) {
    throw new Error('Missing uploaded image file');
  }

  const assetId = uuidv4();

  if (hasCloudinaryConfig()) {
    try {
      const result = await uploadBufferToCloudinary(file.buffer, assetId);
      if (result && result.secure_url) {
        return {
          url: result.secure_url,
          storageId: result.public_id || `ze-fashion/${assetId}`
        };
      }
    } catch (err) {
      console.warn('Cloudinary upload unavailable, using database storage:', err.message);
    }
  }

  await ensureAssetsTable(db);
  await db.run(
    'INSERT INTO uploaded_assets (id, mime_type, filename, size_bytes, data) VALUES (?, ?, ?, ?, ?)',
    [assetId, file.mimetype || 'image/jpeg', file.originalname || '', file.size || file.buffer.length, file.buffer]
  );

  const baseUrl = buildPublicBaseUrl(req);
  return {
    url: `${baseUrl}/api/media/asset/${assetId}`,
    storageId: `db_asset:${assetId}`
  };
}

async function destroyStoredAsset(db, storageId) {
  if (!storageId) return;
  try {
    if (String(storageId).startsWith('db_asset:')) {
      const id = String(storageId).slice('db_asset:'.length);
      await ensureAssetsTable(db);
      await db.run('DELETE FROM uploaded_assets WHERE id = ?', [id]);
      return;
    }
    if (hasCloudinaryConfig()) {
      await cloudinary.uploader.destroy(storageId);
    }
  } catch (err) {
    console.warn('Asset cleanup warning:', err.message);
  }
}

module.exports = {
  upload,
  ensureAssetsTable,
  storeUploadedFile,
  destroyStoredAsset
};
