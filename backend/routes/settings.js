const express = require('express');
const router = express.Router();
const verifyAdminToken = require('../middleware/verifyAdminToken');
const PaymentGateway = require('../models/PaymentGateway');
const Settings = require('../models/Settings');
const Store = require('../models/Store');

// Middleware to check for superadmin
const requireSuperadmin = (req, res, next) => {
  if (req.user.role !== 'super_admin') {
    return res.status(403).json({ success: false, error: 'Forbidden. Superadmin access required.' });
  }
  next();
};

// ================= PUBLIC CHECKOUT PAYMENT METHODS =================

// Public read-only endpoint for storefront checkout (returns only non-sensitive enable/disable flags)
router.get('/payment-methods', async (req, res) => {
  try {
    let settings = await Settings.findOne({ type: 'global' }).lean();
    const codEnabled = settings?.paymentGateway?.codEnabled !== false;
    const allowOnlinePayments = settings?.paymentGateway?.allowOnlinePayments !== false;

    // Check if an active Razorpay gateway exists for this store (or globally as fallback)
    let gateway = null;
    if (req.storeName) {
      const base = String(req.storeName || '').toLowerCase().trim();
      const compact = base.replace(/\s+/g, '');
      const storeAliases = new Set([base, compact]);
      if (['plantsingarden', 'plants in garden', 'plants-in-garden', 'plantingarden'].includes(base)) {
        ['plantsingarden', 'plants in garden', 'plants-in-garden', 'plantingarden'].forEach((a) => storeAliases.add(a));
      }
      const store = await Store.findOne({ storeName: { $in: Array.from(storeAliases).filter(Boolean) } }).populate('paymentGateway');
      if (store?.paymentGateway && store.paymentGateway.isActive && store.paymentGateway.provider === 'razorpay') {
        gateway = store.paymentGateway;
      }
    }
    if (!gateway) {
      gateway = await PaymentGateway.findOne({ isActive: true, provider: 'razorpay' }).lean();
    }

    const hasActiveRazorpay = Boolean(gateway);
    const razorpayEnabled = allowOnlinePayments && hasActiveRazorpay;

    res.json({
      success: true,
      data: {
        codEnabled,
        allowOnlinePayments,
        hasActiveRazorpay,
        razorpayEnabled,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ================= GLOBAL SETTINGS =================

// Get global settings (accessible to any authenticated admin/accountant to check if emails are enabled, etc.)
router.get('/global', verifyAdminToken, async (req, res) => {
  try {
    let settings = await Settings.findOne({ type: 'global' });
    if (!settings) {
      settings = await Settings.create({ type: 'global' });
    }
    res.json({ success: true, data: settings });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Update global settings (superadmin only)
router.put('/global', verifyAdminToken, requireSuperadmin, async (req, res) => {
  try {
    let settings = await Settings.findOne({ type: 'global' });
    if (!settings) {
      settings = await Settings.create({ type: 'global' });
    }

    if (req.body.emails && typeof req.body.emails === 'object') {
      const currentEmails = settings.emails?.toObject ? settings.emails.toObject() : (settings.emails || {});
      settings.emails = { ...currentEmails, ...req.body.emails };
    }
    if (req.body.paymentGateway && typeof req.body.paymentGateway === 'object') {
      const currentPg = settings.paymentGateway?.toObject
        ? settings.paymentGateway.toObject()
        : (settings.paymentGateway || {});
      settings.paymentGateway = { ...currentPg, ...req.body.paymentGateway };
    }

    await settings.save();
    res.json({ success: true, data: settings });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ================= PAYMENT GATEWAYS =================

// Get all gateways (admin can read, superadmin can manage)
router.get('/gateways', verifyAdminToken, async (req, res) => {
  try {
    const gateways = await PaymentGateway.find().populate('assignedStores', 'name storeName domain');
    // If not superadmin, maybe omit keySecret for safety?
    if (req.user.role !== 'super_admin') {
      gateways.forEach(gw => gw.keySecret = '***');
    }
    res.json({ success: true, data: gateways });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Create a new gateway
router.post('/gateways', verifyAdminToken, requireSuperadmin, async (req, res) => {
  try {
    const { name, provider, keyId, keySecret, isActive, assignedStores } = req.body;
    const gateway = new PaymentGateway({ name, provider, keyId, keySecret, isActive, assignedStores });
    await gateway.save();
    res.status(201).json({ success: true, data: gateway });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Update an existing gateway
router.put('/gateways/:id', verifyAdminToken, requireSuperadmin, async (req, res) => {
  try {
    const gateway = await PaymentGateway.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!gateway) return res.status(404).json({ success: false, error: 'Gateway not found' });
    res.json({ success: true, data: gateway });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Delete a gateway
router.delete('/gateways/:id', verifyAdminToken, requireSuperadmin, async (req, res) => {
  try {
    const gateway = await PaymentGateway.findByIdAndDelete(req.params.id);
    if (!gateway) return res.status(404).json({ success: false, error: 'Gateway not found' });
    res.json({ success: true, message: 'Gateway deleted' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;
