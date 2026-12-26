const express = require('express');
const {
  processBulkUpload,
  getAllProducts,
  getProductById,
  updateProduct,
  updateProductStatus,
  bulkUpdateProductStatus,
  deleteProduct,
  bulkDeleteProducts,
  searchProducts
} = require('../services/bulkupload.service');
const Category = require('../models/Category');
const Product = require('../models/Product');
const ActivityLog = require('../models/ActivityLog');
const Admin = require('../models/Admin');
const jwt = require('jsonwebtoken');

const router = express.Router();

const requireProductAdminAuth = async (req, res, next) => {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    return res.status(500).json({ success: false, error: 'Server authentication is not configured' });
  }
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
  if (!token) {
    return res.status(401).json({ success: false, error: 'Admin authentication required' });
  }
  try {
    const decoded = jwt.verify(token, secret, { algorithms: ['HS256'] });
    if (decoded.type === 'customer' || !decoded.role) {
      return res.status(403).json({ success: false, error: 'Admin access required' });
    }
    req.adminUser = {
      id: decoded.id || null,
      role: decoded.role,
      storeName: decoded.role === 'store_admin' && decoded.storeName ? decoded.storeName : null,
      email: decoded.email || null,
    };
    if (req.adminUser.storeName) {
      req.storeName = req.adminUser.storeName;
    }
    if (!req.adminUser.email && req.adminUser.id) {
      try {
        const adminObj = await Admin.findById(req.adminUser.id).select('email').lean();
        if (adminObj?.email) req.adminUser.email = adminObj.email;
      } catch {
        // Non-fatal: email is only used for audit logging
      }
    }
    return next();
  } catch {
    return res.status(401).json({ success: false, error: 'Invalid or expired admin token' });
  }
};

/**
 * POST /api/products/migrate
 * Migrate old products with string category to category ID
 * Temporary endpoint for one-time migration
 */
router.post('/migrate', async (req, res) => {
  try {
    console.log('🔄 Starting product migration...');

    // Get all products
    const products = await Product.find({});
    console.log(`📊 Found ${products.length} products to check`);

    let migratedCount = 0;
    const results = [];

    for (const product of products) {
      // Check if category is a string (old format)
      if (typeof product.category === 'string') {
        console.log(`\n🔄 Processing: ${product.name}`);
        console.log(`   Current category: ${product.category}`);

        // Find category by name
        const category = await Category.findOne({
          name: { $regex: new RegExp(`^${product.category}$`, 'i') }
        });

        if (category) {
          // Update product with category ID and name
          product.category = category._id.toString();
          product.categoryName = category.name;
          await product.save();
          console.log(`   ✅ Updated to ID: ${category._id}, Name: ${category.name}`);
          migratedCount++;
          results.push({
            productName: product.name,
            status: 'migrated',
            categoryId: category._id,
            categoryName: category.name
          });
        } else {
          console.log(`   ⚠️ Category not found: ${product.category}`);
          results.push({
            productName: product.name,
            status: 'failed',
            reason: 'Category not found'
          });
        }
      }
    }

    console.log(`\n📈 Migration complete! Migrated: ${migratedCount}/${products.length}`);

    return res.status(200).json({
      success: true,
      message: 'Migration completed',
      migratedCount,
      totalProducts: products.length,
      results
    });
  } catch (error) {
    console.error('Migration error:', error);
    return res.status(500).json({
      success: false,
      error: error.message || 'Migration failed'
    });
  }
});

/**
 * POST /api/products/bulk-check-duplicates
 * Checks an array of products for exact duplicates.
 */
router.post('/bulk-check-duplicates', async (req, res) => {
  try {
    const { products } = req.body;
    if (!Array.isArray(products) || products.length === 0) {
      return res.status(400).json({ success: false, error: 'Products array is required' });
    }
    
    const { checkBulkDuplicates } = require('../services/bulkupload.service');
    const result = await checkBulkDuplicates(products);
    
    if (!result.success) {
      return res.status(500).json(result);
    }
    
    return res.status(200).json(result);
  } catch (error) {
    console.error('Bulk Check Duplicates Error:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/products/bulk-upload
 * Starts async bulk upload; poll GET /bulk-upload/status/:jobId for progress.
 */
router.post('/bulk-upload', async (req, res) => {
  try {
    const { products, allowDuplicates = false } = req.body;

    if (!Array.isArray(products) || products.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'Products array is required and must not be empty',
      });
    }

    const {
      createBulkUploadJob,
      completeBulkUploadJob,
      failBulkUploadJob,
    } = require('../services/bulkUploadJobs');

    const jobId = createBulkUploadJob(products.length);
    console.log(`📨 Bulk upload job ${jobId} — ${products.length} products`);

    res.status(202).json({
      success: true,
      jobId,
      totalProducts: products.length,
      message: 'Upload started. Poll /api/products/bulk-upload/status/:jobId for progress.',
    });

    setImmediate(async () => {
      try {
        const result = await processBulkUpload(products, { jobId, allowDuplicates });
        completeBulkUploadJob(jobId, result);
      } catch (error) {
        console.error('Bulk Upload Job Error:', error);
        failBulkUploadJob(jobId, error.message || 'Bulk upload failed');
      }
    });
  } catch (error) {
    console.error('Bulk Upload Error:', error);
    return res.status(500).json({
      success: false,
      error: error.message || 'Bulk upload failed',
    });
  }
});

/**
 * GET /api/products/bulk-upload/status/:jobId
 */
router.get('/bulk-upload/status/:jobId', (req, res) => {
  const { getBulkUploadJob } = require('../services/bulkUploadJobs');
  const job = getBulkUploadJob(req.params.jobId);

  if (!job) {
    return res.status(404).json({
      success: false,
      error: 'Upload job not found or expired',
    });
  }

  const percent =
    job.totalProducts > 0
      ? Math.round((job.processed / job.totalProducts) * 100)
      : 0;

  return res.status(200).json({
    success: true,
    jobId: job.id,
    status: job.status,
    percent,
    totalProducts: job.totalProducts,
    processed: job.processed,
    currentProduct: job.currentProduct,
    successCount: job.successCount,
    failureCount: job.failureCount,
    results: job.status === 'completed' || job.status === 'failed' ? job.results : undefined,
    error: job.error,
  });
});

/**
 * POST /api/products
 * Create a single product (used by frontend Add Product form)
 */
router.post('/', async (req, res) => {
  try {
    const product = req.body;

    const { validateProduct } = require('../services/validation.service');
    const validation = validateProduct(product);
    if (!validation.isValid) {
      return res.status(400).json({ success: false, errors: validation.errors });
    }

    const Product = require('../models/Product');
    const newProduct = new Product(product);
    const saved = await newProduct.save();

    return res.status(201).json({ success: true, data: saved });
  } catch (error) {
    console.error('Create product error:', error);
    return res.status(500).json({ success: false, error: error.message || 'Failed to create product' });
  }
});

/**
 * GET /api/products
 * Get all products with optional filters
 * Query params: category, status, limit, skip
 */
router.get('/', async (req, res) => {
  try {
    const { category, categoryName, status, stockStatus, limit, skip, search } = req.query;

    const result = await getAllProducts({
      storeName: req.storeName,
      category,
      categoryName,
      search,
      status,
      stockStatus,
      limit: limit ? parseInt(limit) : undefined,
      skip: skip ? parseInt(skip) : undefined
    });

    if (!result.success) {
      return res.status(500).json(result);
    }

    return res.status(200).json({
      success: true,
      data: result.data,
      pagination: result.pagination
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error.message || 'Failed to fetch products'
    });
  }
});

/**
 * GET /api/products/search
 * Search products by name
 * Query params: q (search query), limit
 */
router.get('/search', async (req, res) => {
  try {
    const { q, limit } = req.query;

    if (!q) {
      return res.status(400).json({
        success: false,
        error: 'Search query (q) is required'
      });
    }

    const result = await searchProducts(q, limit ? parseInt(limit) : 20, req.storeName);

    if (!result.success) {
      return res.status(500).json(result);
    }

    return res.status(200).json(result);
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error.message || 'Search failed'
    });
  }
});

/**
 * POST /api/products/bulk-status
 * Bulk toggle Active/Inactive for selected product IDs OR all matching products across pages
 */
router.post('/bulk-status', requireProductAdminAuth, async (req, res) => {
  try {
    const { productIds, applyToAll = false, filters = {}, status } = req.body || {};

    if (!applyToAll && (!Array.isArray(productIds) || productIds.length === 0)) {
      return res.status(400).json({ success: false, error: 'productIds array or applyToAll=true is required' });
    }

    const scopedStoreName = req.adminUser.storeName || req.storeName || null;
    const result = await bulkUpdateProductStatus({
      productIds,
      applyToAll: Boolean(applyToAll),
      filters,
      status,
      storeName: scopedStoreName,
    });

    if (!result.success) {
      return res.status(400).json(result);
    }

    if (result.matchedCount > 0) {
      try {
        await ActivityLog.create({
          adminId: req.adminUser.id,
          adminEmail: req.adminUser.email || 'Unknown',
          role: req.adminUser.role,
          action: 'BULK_UPDATE_PRODUCT_STATUS',
          details: `Bulk updated ${result.matchedCount} product(s) to ${result.status}${applyToAll ? ' (all matching products)' : ''}.`,
        });
      } catch (logErr) {
        console.error('Failed to log bulk product status update:', logErr);
      }
    }

    return res.status(200).json(result);
  } catch (error) {
    console.error('Bulk Status Update Error:', error);
    return res.status(500).json({ success: false, error: 'Failed to bulk update product status' });
  }
});

const { isOwnS3Url } = require('../services/s3.service');

const isAllowedOgImageUrl = (rawUrl) => {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return false;
    if (isOwnS3Url(rawUrl)) return true;
    const host = parsed.hostname.toLowerCase();
    return /^[a-z0-9.-]+\.s3(?:\.[a-z0-9-]+)?\.amazonaws\.com$/.test(host);
  } catch {
    return false;
  }
};

/**
 * GET /api/products/:id/og-image
 * Serves a WhatsApp/Meta-compatible 1200x630 JPEG thumbnail for social share previews
 * (especially useful when product images are stored as WebP/AVIF on S3).
 */
router.get('/:id/og-image', async (req, res) => {
  try {
    const { id } = req.params;
    const result = await getProductById(id);
    if (!result.success || !result.data) {
      return res.status(404).json({ success: false, error: 'Product not found' });
    }

    const images = Array.isArray(result.data.images) ? result.data.images : [];
    const firstUrl = images
      .map((img) => (typeof img === 'string' ? img.trim() : String(img?.url || '').trim()))
      .find((u) => isAllowedOgImageUrl(u));

    if (!firstUrl) {
      return res.status(404).json({ success: false, error: 'No valid product image available' });
    }

    const imgResponse = await fetch(firstUrl, {
      redirect: 'error',
      signal: AbortSignal.timeout(6000),
    });
    if (!imgResponse.ok) {
      return res.status(502).json({ success: false, error: 'Failed to load source product image' });
    }

    const declaredLength = Number(imgResponse.headers.get('content-length') || 0);
    if (declaredLength > 10 * 1024 * 1024) {
      return res.status(413).json({ success: false, error: 'Source image too large' });
    }

    const arrayBuffer = await imgResponse.arrayBuffer();
    const inputBuffer = Buffer.from(arrayBuffer);
    if (inputBuffer.length === 0 || inputBuffer.length > 10 * 1024 * 1024) {
      return res.status(413).json({ success: false, error: 'Invalid source image size' });
    }

    let sharp = null;
    try {
      sharp = require('sharp');
    } catch {
      sharp = null;
    }

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=86400');

    if (sharp) {
      const jpegBuffer = await sharp(inputBuffer, { failOn: 'none' })
        .rotate()
        .resize({
          width: 1200,
          height: 630,
          fit: 'contain',
          background: { r: 255, g: 255, b: 255, alpha: 1 },
        })
        .jpeg({ quality: 82, mozjpeg: true })
        .toBuffer();

      res.setHeader('Content-Type', 'image/jpeg');
      return res.status(200).send(jpegBuffer);
    }

    const fallbackType = imgResponse.headers.get('content-type') || 'image/jpeg';
    res.setHeader('Content-Type', fallbackType.split(';')[0].trim());
    return res.status(200).send(inputBuffer);
  } catch (error) {
    console.error('[products/og-image]', error.message);
    return res.status(500).json({ success: false, error: 'Failed to generate preview image' });
  }
});

/**
 * GET /api/products/:id
 * Get product by ID
 */
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const result = await getProductById(id);

    if (!result.success) {
      return res.status(404).json(result);
    }

    return res.status(200).json({
      success: true,
      data: result.data
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error.message || 'Failed to fetch product'
    });
  }
});

/**
 * PATCH /api/products/:id/status
 * One-click individual Active/Inactive product status toggle
 */
router.patch('/:id/status', requireProductAdminAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body || {};
    const scopedStoreName = req.adminUser.storeName || req.storeName || null;

    const result = await updateProductStatus(id, status, scopedStoreName);
    if (!result.success) {
      const code = result.error === 'Product not found' ? 404 : 400;
      return res.status(code).json(result);
    }

    try {
      await ActivityLog.create({
        adminId: req.adminUser.id,
        adminEmail: req.adminUser.email || 'Unknown',
        role: req.adminUser.role,
        action: 'UPDATE_PRODUCT_STATUS',
        details: `Set ${result.data.name} status to ${result.data.status}.`,
      });
    } catch (logErr) {
      console.error('Failed to log product status update:', logErr);
    }

    return res.status(200).json({
      success: true,
      message: `Product marked as ${result.data.status}`,
      data: result.data,
    });
  } catch (error) {
    console.error('Product Status Toggle Error:', error);
    return res.status(500).json({ success: false, error: 'Failed to update product status' });
  }
});

/**
 * PUT /api/products/:id
 * Update product by ID
 */
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const updates = req.body;

    // Capture user making the request
    let adminRole = null;
    let adminEmail = null;
    let adminId = null;

    const token = req.headers.authorization?.split(' ')[1];
    if (token) {
      try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET || 'your-super-secret-key-change-in-production');
        adminRole = decoded.role;
        adminId = decoded.id;
        
        if (adminId) {
          const adminObj = await Admin.findById(adminId);
          if (adminObj) adminEmail = adminObj.email;
        }
      } catch (err) {
        console.error('Invalid token during product update');
      }
    }

    const oldProduct = await Product.findById(id);

    const result = await updateProduct(id, updates);

    if (!result.success) {
      return res.status(400).json(result);
    }

    // Log Activity for inventory_admin
    if (adminRole === 'inventory_admin' && oldProduct) {
      const details = [];
      if (updates.stock !== undefined && Number(oldProduct.stock) !== Number(updates.stock)) {
        details.push(`stock from ${oldProduct.stock} to ${updates.stock}`);
      }
      if (updates.costPrice !== undefined && Number(oldProduct.costPrice) !== Number(updates.costPrice)) {
        details.push(`cost price from ₹${oldProduct.costPrice || 0} to ₹${updates.costPrice}`);
      }

      if (details.length > 0) {
        try {
          await ActivityLog.create({
            adminId,
            adminEmail: adminEmail || 'Unknown',
            role: adminRole,
            action: 'UPDATE_PRODUCT',
            details: `Updated ${oldProduct.name}: changed ${details.join(', ')}`,
          });
        } catch (logErr) {
          console.error('Failed to log product update activity:', logErr);
        }
      }
    }

    return res.status(200).json({
      success: true,
      message: 'Product updated successfully',
      data: result.data
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error.message || 'Failed to update product'
    });
  }
});

/**
 * DELETE /api/products/:id
 * Delete product by ID
 */
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const result = await deleteProduct(id);

    if (!result.success) {
      return res.status(404).json(result);
    }

    return res.status(200).json({
      success: true,
      message: 'Product deleted successfully'
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error.message || 'Failed to delete product'
    });
  }
});
/**
 * POST /api/products/bulk-image-update
 * Update images for products either by Name + Category + Subcategory matching (preferred)
 * or by SKU.
 * Body: { updates: [...] } or { products: [...] }
 */
router.post('/bulk-image-update', async (req, res) => {
  try {
    const rawItems = req.body.products || req.body.updates || req.body.rows || (Array.isArray(req.body) ? req.body : []);
    
    if (!Array.isArray(rawItems) || rawItems.length === 0) {
      return res.status(400).json({ success: false, error: 'Array of products/updates is required' });
    }

    const { bulkUpdateProductImagesByMatch } = require('../services/bulkupload.service');
    
    // Check if items are match-based (have name, category, or subcategory)
    const isMatchBased = rawItems.some(item => item && (item.name || item.Names || item.category || item.subcategory));

    if (isMatchBased) {
      const normalizedItems = rawItems.map(item => ({
        name: item.name || item.Names || item.productName || item['Product Name'],
        category: item.category || item.Category,
        subcategory: item.subcategory || item.Subcategory,
        images: item.images || item.imageUrls || item['Images Link'] || item['Image URLs'] || item['Images'] || []
      }));

      const matchResult = await bulkUpdateProductImagesByMatch(normalizedItems);
      return res.status(200).json(matchResult);
    }

    // Fallback: SKU-based updates
    const Product = require('../models/Product');
    let successCount = 0;
    let notFoundSkus = [];

    for (const update of rawItems) {
      const { sku, images } = update;
      if (!sku || !Array.isArray(images) || images.length === 0) continue;

      const product = await Product.findOne({ sku });
      if (!product) {
        notFoundSkus.push(sku);
        continue;
      }

      product.images = images;
      await product.save({ validateBeforeSave: false });
      successCount++;
    }

    return res.status(200).json({
      success: true,
      message: `Successfully updated images for ${successCount} products.`,
      notFoundSkus
    });
  } catch (error) {
    console.error('Error in bulk image update:', error);
    return res.status(500).json({
      success: false,
      error: error.message || 'Failed to process bulk image updates'
    });
  }
});


/**
 * POST /api/products/bulk-delete
 * Delete multiple products by IDs
 */
router.post('/bulk-delete', async (req, res) => {
  try {
    const { productIds } = req.body;

    if (!Array.isArray(productIds) || productIds.length === 0) {
      return res.status(400).json({ success: false, error: 'productIds array is required' });
    }

    // Capture user making the request
    let adminRole = null;
    let adminEmail = null;
    let adminId = null;

    const token = req.headers.authorization?.split(' ')[1];
    if (token) {
      try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET || 'your-super-secret-key-change-in-production');
        adminRole = decoded.role;
        adminId = decoded.id;
        
        if (adminId) {
          const adminObj = await Admin.findById(adminId);
          if (adminObj) adminEmail = adminObj.email;
        }
      } catch (err) {
        console.error('Invalid token during bulk delete');
      }
    }

    const result = await bulkDeleteProducts(productIds);

    if (!result.success) {
      return res.status(400).json(result);
    }

    // Log Activity for inventory_admin or superadmin
    if (adminRole && result.deletedCount > 0) {
      try {
        await ActivityLog.create({
          adminId,
          adminEmail: adminEmail || 'Unknown',
          role: adminRole,
          action: 'BULK_DELETE_PRODUCTS',
          details: `Bulk deleted ${result.deletedCount} products.`,
        });
      } catch (logErr) {
        console.error('Failed to log bulk product deletion activity:', logErr);
      }
    }

    return res.status(200).json({
      success: true,
      message: result.message,
      deletedCount: result.deletedCount
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error.message || 'Failed to bulk delete products'
    });
  }
});

module.exports = router;
