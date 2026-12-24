const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const Razorpay = require('razorpay');
const crypto = require('crypto');
const Store = require('../models/Store');
const PaymentGateway = require('../models/PaymentGateway');
const Notification = require('../models/Notification');
const Settings = require('../models/Settings');
const Product = require('../models/Product');
const StockMovement = require('../models/StockMovement');
const emailService = require('../services/email.service');

const normalizeStoreName = (value) => {
  const normalized = String(value || '').toLowerCase().trim();
  if (!normalized) return 'plantsingarden';
  if (
    normalized === 'plants in garden' ||
    normalized === 'plants-in-garden' ||
    normalized === 'plantingarden'
  ) {
    return 'plantsingarden';
  }
  return normalized.replace(/\s+/g, '');
};

const getStoreAliases = (value) => {
  const base = String(value || '').toLowerCase().trim();
  const compact = base.replace(/\s+/g, '');
  const aliases = new Set([base, compact, normalizeStoreName(base)]);

  if (
    aliases.has('plantsingarden') ||
    aliases.has('plants in garden') ||
    aliases.has('plants-in-garden') ||
    aliases.has('plantingarden')
  ) {
    aliases.add('plantsingarden');
    aliases.add('plants in garden');
    aliases.add('plants-in-garden');
    aliases.add('plantingarden');
  }

  return Array.from(aliases).filter(Boolean);
};

const requireCustomerOrAdminAuth = (req, res, next) => {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    return res.status(500).json({ success: false, error: 'Server authentication is not configured' });
  }
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
  if (!token) {
    return res.status(401).json({ success: false, error: 'Authentication required' });
  }
  try {
    const decoded = jwt.verify(token, secret, { algorithms: ['HS256'] });
    req.user = decoded;
    if (decoded.type === 'customer') {
      req.isAdminAuth = false;
      req.authCustomerId = String(decoded.id || decoded.customerId || '');
    } else if (decoded.role) {
      req.isAdminAuth = true;
    } else {
      return res.status(403).json({ success: false, error: 'Unauthorized token' });
    }
    return next();
  } catch {
    return res.status(401).json({ success: false, error: 'Invalid or expired token' });
  }
};

const findOrderByIdOrNumber = async (db, identifier) => {
  if (!identifier) return null;
  const raw = String(identifier).trim();
  if (!raw) return null;

  if (mongoose.Types.ObjectId.isValid(raw)) {
    const byId = await db.collection('orders').findOne({ _id: new mongoose.Types.ObjectId(raw) });
    if (byId) return byId;
  }

  return db.collection('orders').findOne({ orderNumber: raw });
};

const resolveStoreAndGateway = async (storeName) => {
  const storeAliases = getStoreAliases(storeName || 'plantsingarden');
  const store = await Store.findOne({ storeName: { $in: storeAliases } }).populate('paymentGateway');

  let gateway = store?.paymentGateway || null;
  if (!gateway) {
    gateway = await PaymentGateway.findOne({ isActive: true, provider: 'razorpay' });
  }

  return { store, gateway };
};

// Initialize Razorpay instance dynamically based on gateway
const getRazorpayInstance = (gateway) => {
  if (!gateway || gateway.provider !== 'razorpay' || !gateway.isActive) {
    throw new Error('Razorpay gateway is not configured or is inactive for this store');
  }
  return new Razorpay({
    key_id: gateway.keyId,
    key_secret: gateway.keySecret
  });
};

const verifyHmacSignature = (orderId, paymentId, providedSignature, secret) => {
  if (!orderId || !paymentId || !providedSignature || !secret) return false;
  const body = `${orderId}|${paymentId}`;
  const expectedSignature = crypto
    .createHmac('sha256', secret)
    .update(body)
    .digest('hex');

  const expectedBuf = Buffer.from(expectedSignature, 'utf8');
  const providedBuf = Buffer.from(String(providedSignature), 'utf8');
  if (expectedBuf.length !== providedBuf.length) return false;

  return crypto.timingSafeEqual(expectedBuf, providedBuf);
};

// Create a Razorpay Order
router.post('/create-order', requireCustomerOrAdminAuth, async (req, res) => {
  try {
    const { amount, currency = 'INR', dbOrderId } = req.body || {};
    const storeName = req.storeName || 'plantsingarden';
    const db = mongoose.connection.db;

    let authoritativeAmount = Number(amount);
    let orderDoc = null;

    if (dbOrderId) {
      orderDoc = await findOrderByIdOrNumber(db, dbOrderId);
      if (!orderDoc) {
        return res.status(404).json({ success: false, error: 'Order not found' });
      }
      if (!req.isAdminAuth && String(orderDoc.customerId) !== req.authCustomerId) {
        return res.status(403).json({ success: false, error: 'Forbidden' });
      }
      authoritativeAmount = Number(orderDoc.total ?? orderDoc.totalAmount ?? 0);
    }

    const globalSettings = await Settings.findOne({ type: 'global' }).lean();
    if (globalSettings?.paymentGateway?.allowOnlinePayments === false) {
      return res.status(400).json({ success: false, error: 'Online payments are currently disabled' });
    }

    if (!Number.isFinite(authoritativeAmount) || authoritativeAmount <= 0) {
      return res.status(400).json({ success: false, error: 'A valid positive amount is required' });
    }

    const { gateway } = await resolveStoreAndGateway(storeName);
    if (!gateway) {
      return res.status(400).json({ success: false, error: 'No active payment gateway found for this store' });
    }

    const razorpay = getRazorpayInstance(gateway);

    const options = {
      amount: Math.round(authoritativeAmount * 100), // amount in paise
      currency,
      receipt: orderDoc?.orderNumber || `rcpt_${Date.now()}`
    };

    const rzpOrder = await razorpay.orders.create(options);

    if (orderDoc) {
      await db.collection('orders').updateOne(
        { _id: orderDoc._id },
        {
          $set: {
            razorpayOrderId: rzpOrder.id,
            paymentMethod: 'online',
            updatedAt: new Date(),
          },
        }
      );
    }

    return res.json({
      success: true,
      data: {
        id: rzpOrder.id,
        amount: rzpOrder.amount,
        currency: rzpOrder.currency,
        keyId: gateway.keyId
      }
    });
  } catch (error) {
    console.error('Create Razorpay Order Error:', error);
    return res.status(500).json({ success: false, error: 'Failed to create payment order' });
  }
});

// Verify Payment
router.post('/verify', requireCustomerOrAdminAuth, async (req, res) => {
  try {
    const {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      dbOrderId
    } = req.body || {};

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return res.status(400).json({ success: false, error: 'Missing Razorpay verification fields' });
    }

    const storeName = req.storeName || 'plantsingarden';
    const { store, gateway } = await resolveStoreAndGateway(storeName);

    if (!gateway) {
      return res.status(400).json({ success: false, error: 'Payment gateway not configured' });
    }

    const isAuthentic = verifyHmacSignature(
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      gateway.keySecret
    );

    if (!isAuthentic) {
      return res.status(400).json({ success: false, error: 'Invalid payment signature' });
    }

    const db = mongoose.connection.db;
    const orderDoc = dbOrderId
      ? await findOrderByIdOrNumber(db, dbOrderId)
      : await db.collection('orders').findOne({ razorpayOrderId: razorpay_order_id });

    if (!orderDoc) {
      return res.status(404).json({ success: false, error: 'Order not found for payment verification' });
    }

    if (!req.isAdminAuth && String(orderDoc.customerId) !== req.authCustomerId) {
      return res.status(403).json({ success: false, error: 'Forbidden' });
    }

    if (orderDoc.razorpayOrderId && orderDoc.razorpayOrderId !== razorpay_order_id) {
      return res.status(400).json({ success: false, error: 'Razorpay order ID mismatch' });
    }

    const now = new Date();
    const alreadyPaid = String(orderDoc.paymentStatus || '').toLowerCase() === 'paid';
    const nextOrderStatus =
      !orderDoc.orderStatus || orderDoc.orderStatus === 'pending'
        ? 'confirmed'
        : orderDoc.orderStatus;

    const setPayload = {
      paymentMethod: 'online',
      paymentStatus: 'paid',
      orderStatus: nextOrderStatus,
      razorpayOrderId: razorpay_order_id,
      razorpayPaymentId: razorpay_payment_id,
      razorpaySignature: razorpay_signature,
      paymentDate: orderDoc.paymentDate || now,
      updatedAt: now,
    };

    const updateOps = { $set: setPayload };

    if (!alreadyPaid) {
      updateOps.$push = {
        paymentHistory: {
          _id: new mongoose.Types.ObjectId(),
          status: 'paid',
          note: `Online payment verified via Razorpay (${razorpay_payment_id})`,
          createdAt: now,
        },
      };

      if (nextOrderStatus !== orderDoc.orderStatus) {
        updateOps.$push.statusHistory = {
          _id: new mongoose.Types.ObjectId(),
          status: nextOrderStatus,
          note: 'Online payment verified — order confirmed',
          createdAt: now,
          visibility: 'customer',
          actor: 'payment_gateway',
        };
      }
    }

    await db.collection('orders').updateOne({ _id: orderDoc._id }, updateOps);

    // Atomically deduct stock once for verified online orders
    const stockClaim = await db.collection('orders').updateOne(
      { _id: orderDoc._id, stockDeducted: { $ne: true } },
      { $set: { stockDeducted: true, updatedAt: now } }
    );

    if (stockClaim.modifiedCount === 1 && Array.isArray(orderDoc.items)) {
      for (const item of orderDoc.items) {
        if (item.productId) {
          try {
            const product = await Product.findById(item.productId);
            if (product) {
              product.stock = Math.max(0, product.stock - Number(item.quantity || 1));
              await product.save();
            }
            await StockMovement.create({
              productId: item.productId,
              delta: -Number(item.quantity || 1),
              reason: 'Order',
              referenceId: orderDoc.orderNumber,
              notes: `Online order paid (${razorpay_payment_id})`,
            });
          } catch (err) {
            console.error(`Failed to deduct stock for product ${item.productId}:`, err);
          }
        }
      }
    }

    // Send order confirmation email once payment is verified
    const emailClaim = await db.collection('orders').updateOne(
      { _id: orderDoc._id, confirmationEmailSent: { $ne: true } },
      { $set: { confirmationEmailSent: true, updatedAt: now } }
    );

    const updatedOrder = await db.collection('orders').findOne({ _id: orderDoc._id });

    if (emailClaim.modifiedCount === 1 && updatedOrder) {
      emailService
        .sendOrderConfirmation(updatedOrder)
        .catch((err) => console.error('Order confirmation email failed:', err));
    }

    // Trigger Notification on first verification
    if (!alreadyPaid) {
      try {
        await Notification.create({
          title: 'New Online Payment',
          message: `Online payment verified for Order ${orderDoc.orderNumber || orderDoc._id}`,
          type: 'payment_success',
          targetRoles: ['superadmin', 'accountant'],
          targetStore: store?._id,
          metadata: {
            dbOrderId: String(orderDoc._id),
            orderNumber: orderDoc.orderNumber,
            razorpayPaymentId: razorpay_payment_id,
          },
        });
      } catch (notifErr) {
        console.error('Failed to create payment notification:', notifErr);
      }
    }

    return res.json({
      success: true,
      message: 'Payment verified successfully',
      data: {
        _id: orderDoc._id,
        orderNumber: orderDoc.orderNumber,
        paymentStatus: 'paid',
        paymentMethod: 'online',
        orderStatus: nextOrderStatus,
      },
    });
  } catch (error) {
    console.error('Verify Payment Error:', error);
    return res.status(500).json({ success: false, error: 'Payment verification failed' });
  }
});

// Cancel unpaid online order if customer dismisses payment popup
router.post('/cancel', requireCustomerOrAdminAuth, async (req, res) => {
  try {
    const { dbOrderId, reason = 'Payment cancelled by customer' } = req.body || {};
    if (!dbOrderId) {
      return res.status(400).json({ success: false, error: 'dbOrderId is required' });
    }

    const db = mongoose.connection.db;
    const orderDoc = await findOrderByIdOrNumber(db, dbOrderId);
    if (!orderDoc) {
      return res.status(404).json({ success: false, error: 'Order not found' });
    }

    if (!req.isAdminAuth && String(orderDoc.customerId) !== req.authCustomerId) {
      return res.status(403).json({ success: false, error: 'Forbidden' });
    }

    // Never cancel an order that is already paid
    if (String(orderDoc.paymentStatus || '').toLowerCase() === 'paid') {
      return res.status(400).json({ success: false, error: 'Cannot cancel a paid order' });
    }

    const now = new Date();
    await db.collection('orders').updateOne(
      { _id: orderDoc._id, paymentStatus: { $ne: 'paid' } },
      {
        $set: {
          paymentStatus: 'failed',
          orderStatus: 'cancelled',
          updatedAt: now,
        },
        $push: {
          paymentHistory: {
            _id: new mongoose.Types.ObjectId(),
            status: 'failed',
            note: reason,
            createdAt: now,
          },
          statusHistory: {
            _id: new mongoose.Types.ObjectId(),
            status: 'cancelled',
            note: reason,
            createdAt: now,
            visibility: 'customer',
            actor: 'customer',
          },
        },
      }
    );

    return res.json({ success: true, message: 'Unpaid order cancelled' });
  } catch (error) {
    console.error('Cancel Payment Error:', error);
    return res.status(500).json({ success: false, error: 'Failed to cancel unpaid order' });
  }
});

module.exports = router;
