const express = require('express');
const router = express.Router();
const { getDb } = require('../db');
const jwt = require('jsonwebtoken');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const { ensureSiteMediaReady, restoreDefaultSiteMedia } = require('../utils/siteMedia');
const { upload, storeUploadedFile, destroyStoredAsset } = require('../utils/mediaStorage');

const JWT_SECRET = process.env.JWT_SECRET || 'super_secret_jwt_key_for_ze_fashion_brand_2024_production_ready';


const adminMiddleware = (req, res, next) => {
    const header = req.headers.authorization;
    if (!header) return res.status(401).json({ error: 'Unauthorized' });
    const token = header.split(' ')[1];
    try {
        const payload = jwt.verify(token, JWT_SECRET);
        if (payload.role !== 'admin') return res.status(403).json({ error: 'Forbidden' });
        req.user = payload;
        next();
    } catch (e) {
        res.status(401).json({ error: 'Invalid token' });
    }
};

/**
 * Persist an array of multer memory files via storeUploadedFile and return their public URLs.
 */
async function persistUploadedFiles(files, req) {
    if (!files || files.length === 0) return [];
    const db = await getDb();
    const urls = [];
    for (const file of files) {
        const stored = await storeUploadedFile(db, file, req);
        if (stored && stored.url) urls.push(stored.url);
    }
    return urls;
}

// Create Product
router.post('/products', adminMiddleware, runUploadMiddleware(upload.array('images', 10)), async (req, res) => {
    try {
        const { title, description, price, compare_at_price, category, bestseller, new_arrival } = req.body;
        const images = await persistUploadedFiles(req.files, req);
        const slug = title.toLowerCase().replace(/ /g, '-').replace(/[^\w-]+/g, '');

        const db = await getDb();
        // Look up category ID
        let categoryId = null;
        if (category) {
            const catRow = await db.get('SELECT id FROM categories WHERE slug = ?', [category.toLowerCase()]);
            if (catRow) categoryId = catRow.id;
        }

        await db.run(
            'INSERT INTO products (title, slug, description, price, compare_at_price, category_id, images, bestseller, new_arrival, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP) RETURNING id',
            [title, slug, description, price, compare_at_price || null, categoryId, JSON.stringify(images), bestseller === 'true' || bestseller === true ? 1 : 0, new_arrival === 'true' || new_arrival === true ? 1 : 0]
        );

        res.json({ success: true });
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Failed to create product' });
    }
});

// Update Product
router.put('/products/:id', adminMiddleware, runUploadMiddleware(upload.array('images', 10)), async (req, res) => {
    try {
        const { title, description, price, compare_at_price, category, bestseller, new_arrival } = req.body;
        const db = await getDb();

        // 1. Fetch existing product
        const existing = await db.get('SELECT images FROM products WHERE id = ?', [req.params.id]);
        if (!existing) return res.status(404).json({ error: 'Product not found' });

        let finalImages = existing.images;
        // If new images are uploaded, replace old ones
        if (req.files && req.files.length > 0) {
            const newImages = await persistUploadedFiles(req.files, req);
            finalImages = JSON.stringify(newImages);
        }

        // 2. Look up category ID
        let categoryId = null;
        if (category) {
            const catRow = await db.get('SELECT id FROM categories WHERE slug = ?', [category.toLowerCase()]);
            if (catRow) categoryId = catRow.id;
        }

        // 3. Update
        await db.run(
            `UPDATE products 
             SET title = ?, description = ?, price = ?, compare_at_price = ?, category_id = ?, images = ?, bestseller = ?, new_arrival = ?
             WHERE id = ?`,
            [
                title,
                description,
                price,
                compare_at_price || null,
                categoryId,
                finalImages,
                bestseller === 'true' || bestseller === true ? 1 : 0,
                new_arrival === 'true' || new_arrival === true ? 1 : 0,
                req.params.id
            ]
        );

        res.json({ success: true });
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Failed to update product' });
    }
});

// Get All Users (Admin)
router.get('/users', adminMiddleware, async (req, res) => {
    try {
        const db = await getDb();
        const users = await db.all('SELECT id, name, email, role, is_verified, created_at FROM users ORDER BY created_at DESC');
        res.json(users);
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Failed to fetch users' });
    }
});

// Update User Role
router.put('/users/:id/role', adminMiddleware, async (req, res) => {
    const { role } = req.body;
    if (!['admin', 'customer'].includes(role)) {
        return res.status(400).json({ error: 'Invalid role' });
    }
    try {
        const db = await getDb();
        await db.run('UPDATE users SET role = ? WHERE id = ?', [role, req.params.id]);
        res.json({ success: true });
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Failed to update user role' });
    }
});

// Delete User
router.delete('/users/:id', adminMiddleware, async (req, res) => {
    try {
        const db = await getDb();
        await db.run('DELETE FROM users WHERE id = ?', [req.params.id]);
        res.json({ success: true });
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Failed to delete user' });
    }
});

// Get All Orders (Admin)
router.get('/orders', adminMiddleware, async (req, res) => {
    try {
        const db = await getDb();
        const orders = await db.all('SELECT * FROM orders ORDER BY created_at DESC');
        res.json(orders);
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Failed to fetch orders' });
    }
});

// Update Order Status
router.put('/orders/:id/status', adminMiddleware, async (req, res) => {
    console.log(`[PUT] /orders/${req.params.id}/status`, req.body);
    const { status } = req.body;
    if (!status) {
        console.error('Status missing in body');
        return res.status(400).json({ error: 'Status is required' });
    }

    try {
        const db = await getDb();
        await db.run('UPDATE orders SET status = ? WHERE id = ?', [status, req.params.id]);
        console.log('Order status updated in DB');
        res.json({ success: true });
    } catch (e) {
        console.error('DB Update Error:', e);
        res.status(500).json({ error: 'Failed to update order status' });
    }
});

// Delete Product
router.delete('/products/:id', adminMiddleware, async (req, res) => {
    try {
        const db = await getDb();
        await db.run('DELETE FROM products WHERE id = ?', [req.params.id]);
        res.json({ success: true });
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Failed to delete product' });
    }
});

// Bulk Delete Products
router.post('/products/bulk-delete', adminMiddleware, async (req, res) => {
    const { ids } = req.body;
    if (!ids || !Array.isArray(ids) || ids.length === 0) {
        return res.status(400).json({ error: 'No product IDs provided' });
    }

    try {
        const db = await getDb();
        const placeholders = ids.map(() => '?').join(',');
        await db.run(`DELETE FROM products WHERE id IN (${placeholders})`, ids);
        res.json({ success: true });
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Failed to delete products' });
    }
});

// ---------------------------------------------------------------------
// Site Media Management (Hero Banners, Lookbook, Backgrounds, Editorial)
// ---------------------------------------------------------------------
const ALLOWED_MEDIA_SECTIONS = new Set(['hero_banner', 'lookbook', 'lookbook_still', 'background', 'editorial']);

function runUploadMiddleware(mw) {
    return (req, res, next) => {
        mw(req, res, (err) => {
            if (err) {
                console.error('Media upload error:', err);
                return res.status(400).json({ error: err.message || 'Image upload failed' });
            }
            next();
        });
    };
}

router.get('/media', adminMiddleware, async (req, res) => {
    try {
        const db = await getDb();
        await ensureSiteMediaReady(db);
        const items = await db.all(
            'SELECT * FROM site_media ORDER BY section ASC, sort_order ASC, id ASC'
        );
        res.json({ items });
    } catch (e) {
        console.error('Admin fetch media error:', e);
        res.status(500).json({ error: 'Failed to load site media' });
    }
});

router.post('/media', adminMiddleware, runUploadMiddleware(upload.single('image')), async (req, res) => {
    try {
        const db = await getDb();
        await ensureSiteMediaReady(db);

        const section = String(req.body.section || '').trim();
        if (!ALLOWED_MEDIA_SECTIONS.has(section)) {
            return res.status(400).json({ error: 'Invalid media section' });
        }

        const slotKey = req.body.slot_key ? String(req.body.slot_key).trim() : null;
        const stored = req.file ? await storeUploadedFile(db, req.file, req) : null;
        const uploadedUrl = stored ? stored.url : '';
        const uploadedPublicId = stored ? (stored.storageId || null) : null;
        const providedUrl = String(req.body.image_url || '').trim();
        const imageUrl = uploadedUrl || providedUrl;

        if (!imageUrl) {
            return res.status(400).json({ error: 'Please upload an image file or provide an image URL' });
        }

        if (slotKey) {
            const existingSlot = await db.get('SELECT * FROM site_media WHERE slot_key = ?', [slotKey]);
            if (existingSlot) {
                const nextPublicId = uploadedPublicId || (imageUrl === existingSlot.image_url ? existingSlot.cloudinary_public_id : null);
                if (existingSlot.cloudinary_public_id && existingSlot.cloudinary_public_id !== nextPublicId) {
                    await destroyStoredAsset(db, existingSlot.cloudinary_public_id);
                }
                await db.run(
                    `UPDATE site_media
                     SET title = ?, subtitle = ?, alt_text = ?, image_url = ?, cloudinary_public_id = ?, is_active = 1
                     WHERE id = ?`,
                    [
                        req.body.title !== undefined ? req.body.title : existingSlot.title,
                        req.body.subtitle !== undefined ? req.body.subtitle : existingSlot.subtitle,
                        req.body.alt_text !== undefined ? req.body.alt_text : (req.body.title || existingSlot.alt_text),
                        imageUrl,
                        nextPublicId,
                        existingSlot.id
                    ]
                );
                const updated = await db.get('SELECT * FROM site_media WHERE id = ?', [existingSlot.id]);
                return res.json({ success: true, item: updated });
            }
        }

        const maxSortRow = await db.get('SELECT COALESCE(MAX(sort_order), 0) as max_sort FROM site_media WHERE section = ?', [section]);
        const sortOrder = req.body.sort_order !== undefined && req.body.sort_order !== ''
            ? Number(req.body.sort_order)
            : Number(maxSortRow?.max_sort || 0) + 1;

        const insertRes = await db.run(
            `INSERT INTO site_media (
                section, slot_key, title, eyebrow, subtitle,
                cta_text, cta_href, secondary_cta_text, secondary_cta_href,
                image_url, cloudinary_public_id, alt_text, sort_order, is_active
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1) RETURNING id`,
            [
                section,
                slotKey,
                req.body.title || '',
                req.body.eyebrow || '',
                req.body.subtitle || '',
                req.body.cta_text || '',
                req.body.cta_href || '',
                req.body.secondary_cta_text || '',
                req.body.secondary_cta_href || '',
                imageUrl,
                uploadedPublicId,
                req.body.alt_text || req.body.title || '',
                sortOrder
            ]
        );

        const created = await db.get('SELECT * FROM site_media WHERE id = ?', [insertRes.lastID]);
        res.json({ success: true, item: created });
    } catch (e) {
        console.error('Admin create media error:', e);
        res.status(500).json({ error: 'Failed to save media item' });
    }
});

router.post('/media/batch', adminMiddleware, runUploadMiddleware(upload.array('images', 10)), async (req, res) => {
    try {
        const db = await getDb();
        await ensureSiteMediaReady(db);

        const section = String(req.body.section || 'lookbook').trim();
        if (!['hero_banner', 'lookbook', 'lookbook_still'].includes(section)) {
            return res.status(400).json({ error: 'Batch upload supports hero_banner, lookbook, or lookbook_still' });
        }
        if (!req.files || req.files.length === 0) {
            return res.status(400).json({ error: 'Select at least one image file to upload' });
        }

        const maxSortRow = await db.get('SELECT COALESCE(MAX(sort_order), 0) as max_sort FROM site_media WHERE section = ?', [section]);
        let nextSort = Number(maxSortRow?.max_sort || 0);
        const createdItems = [];

        for (const file of req.files) {
            nextSort += 1;
            const stored = await storeUploadedFile(db, file, req);
            const numLabel = String(nextSort).padStart(2, '0');
            const defaultEyebrow = section === 'lookbook'
                ? `Look ${numLabel}`
                : section === 'lookbook_still'
                    ? `Still Life ${numLabel}`
                    : `Editorial ${numLabel}`;
            const defaultTitle = req.body.title || (section === 'hero_banner' ? 'New *Season* Edit' : `Archive Study ${numLabel}`);
            const defaultHref = req.body.cta_href || (section === 'lookbook' ? 'collections.html' : 'collections.html');

            const insertRes = await db.run(
                `INSERT INTO site_media (
                    section, title, eyebrow, subtitle, cta_text, cta_href,
                    image_url, cloudinary_public_id, alt_text, sort_order, is_active
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1) RETURNING id`,
                [
                    section,
                    defaultTitle,
                    req.body.eyebrow || defaultEyebrow,
                    req.body.subtitle || '',
                    req.body.cta_text || (section === 'hero_banner' ? 'Explore Collection' : 'Shop'),
                    defaultHref,
                    stored.url,
                    stored.storageId || null,
                    req.body.alt_text || defaultTitle,
                    nextSort
                ]
            );
            const row = await db.get('SELECT * FROM site_media WHERE id = ?', [insertRes.lastID]);
            if (row) createdItems.push(row);
        }

        res.json({ success: true, items: createdItems });
    } catch (e) {
        console.error('Admin batch upload media error:', e);
        res.status(500).json({ error: 'Failed to batch upload images' });
    }
});

router.put('/media/:id', adminMiddleware, runUploadMiddleware(upload.single('image')), async (req, res) => {
    try {
        const db = await getDb();
        await ensureSiteMediaReady(db);

        const existing = await db.get('SELECT * FROM site_media WHERE id = ?', [req.params.id]);
        if (!existing) {
            return res.status(404).json({ error: 'Media item not found' });
        }

        const removeImage = req.body.remove_image === 'true' || req.body.remove_image === true;
        let nextImageUrl = existing.image_url;
        let nextPublicId = existing.cloudinary_public_id;
        let nextActive = req.body.is_active !== undefined
            ? (req.body.is_active === '1' || req.body.is_active === 'true' || req.body.is_active === 1 || req.body.is_active === true ? 1 : 0)
            : existing.is_active;

        if (req.file) {
            const stored = await storeUploadedFile(db, req.file, req);
            if (existing.cloudinary_public_id && existing.cloudinary_public_id !== stored.storageId) {
                await destroyStoredAsset(db, existing.cloudinary_public_id);
            }
            nextImageUrl = stored.url;
            nextPublicId = stored.storageId || null;
            nextActive = 1;
        } else if (removeImage) {
            await destroyStoredAsset(db, existing.cloudinary_public_id);
            nextImageUrl = '';
            nextPublicId = null;
            nextActive = 0;
        } else if (req.body.image_url !== undefined) {
            const cleaned = String(req.body.image_url).trim();
            if (cleaned !== existing.image_url && existing.cloudinary_public_id) {
                await destroyStoredAsset(db, existing.cloudinary_public_id);
                nextPublicId = null;
            }
            nextImageUrl = cleaned;
            if (cleaned) nextActive = 1;
        }

        await db.run(
            `UPDATE site_media
             SET title = ?, eyebrow = ?, subtitle = ?, cta_text = ?, cta_href = ?,
                 secondary_cta_text = ?, secondary_cta_href = ?, image_url = ?,
                 cloudinary_public_id = ?, alt_text = ?, sort_order = ?, is_active = ?
             WHERE id = ?`,
            [
                req.body.title !== undefined ? req.body.title : existing.title,
                req.body.eyebrow !== undefined ? req.body.eyebrow : existing.eyebrow,
                req.body.subtitle !== undefined ? req.body.subtitle : existing.subtitle,
                req.body.cta_text !== undefined ? req.body.cta_text : existing.cta_text,
                req.body.cta_href !== undefined ? req.body.cta_href : existing.cta_href,
                req.body.secondary_cta_text !== undefined ? req.body.secondary_cta_text : existing.secondary_cta_text,
                req.body.secondary_cta_href !== undefined ? req.body.secondary_cta_href : existing.secondary_cta_href,
                nextImageUrl,
                nextPublicId,
                req.body.alt_text !== undefined ? req.body.alt_text : existing.alt_text,
                req.body.sort_order !== undefined && req.body.sort_order !== '' ? Number(req.body.sort_order) : existing.sort_order,
                nextActive,
                existing.id
            ]
        );

        const updated = await db.get('SELECT * FROM site_media WHERE id = ?', [existing.id]);
        res.json({ success: true, item: updated });
    } catch (e) {
        console.error('Admin update media error:', e);
        res.status(500).json({ error: 'Failed to update media item' });
    }
});

router.delete('/media/:id', adminMiddleware, async (req, res) => {
    try {
        const db = await getDb();
        await ensureSiteMediaReady(db);

        const existing = await db.get('SELECT * FROM site_media WHERE id = ?', [req.params.id]);
        if (!existing) {
            return res.status(404).json({ error: 'Media item not found' });
        }

        await destroyStoredAsset(db, existing.cloudinary_public_id);

        if (existing.slot_key) {
            await db.run(
                "UPDATE site_media SET image_url = '', cloudinary_public_id = NULL, is_active = 0 WHERE id = ?",
                [existing.id]
            );
            const cleared = await db.get('SELECT * FROM site_media WHERE id = ?', [existing.id]);
            return res.json({ success: true, cleared: true, item: cleared });
        }

        await db.run('DELETE FROM site_media WHERE id = ?', [existing.id]);
        res.json({ success: true, deleted: true });
    } catch (e) {
        console.error('Admin delete media error:', e);
        res.status(500).json({ error: 'Failed to remove media item' });
    }
});

router.post('/media/restore-defaults', adminMiddleware, async (req, res) => {
    try {
        const db = await getDb();
        await ensureSiteMediaReady(db);
        const storedRows = await db.all('SELECT cloudinary_public_id FROM site_media WHERE cloudinary_public_id IS NOT NULL');
        for (const row of storedRows) {
            await destroyStoredAsset(db, row.cloudinary_public_id);
        }
        await restoreDefaultSiteMedia(db);
        const items = await db.all('SELECT * FROM site_media ORDER BY section ASC, sort_order ASC, id ASC');
        res.json({ success: true, items });
    } catch (e) {
        console.error('Admin restore media error:', e);
        res.status(500).json({ error: 'Failed to restore default media' });
    }
});

module.exports = router;
