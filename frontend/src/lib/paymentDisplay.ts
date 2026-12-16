export interface PaymentLikeOrder {
  paymentMethod?: string | null;
  paymentMethodDetail?: string | null;
  paymentStatus?: string | null;
  razorpayOrderId?: string | null;
  razorpayPaymentId?: string | null;
}

const ONLINE_METHOD_PREFIXES = ['upi', 'card', 'bank', 'netbanking', 'wallet'];
const ONLINE_METHOD_EXACT = new Set([
  'online',
  'razorpay',
  'prepaid',
  'pre-paid',
  'upi',
  'card',
  'credit card',
  'debit card',
  'netbanking',
  'bank_transfer',
  'bank transfer',
]);

/**
 * Returns true if an order was paid or initiated via an online payment method,
 * handling both normalized ('online') and legacy ('Razorpay', 'UPI: ...') records.
 */
export function isOnlinePayment(order?: PaymentLikeOrder | null): boolean {
  if (!order) return false;
  if (order.razorpayOrderId || order.razorpayPaymentId) return true;

  const method = String(order.paymentMethod || '').toLowerCase().trim();
  if (!method) return false;
  if (method === 'cod' || method === 'cash on delivery' || method === 'cash') {
    return false;
  }
  if (ONLINE_METHOD_EXACT.has(method)) return true;

  return ONLINE_METHOD_PREFIXES.some((prefix) => method.startsWith(prefix));
}

export function isPaidStatus(status?: string | null): boolean {
  const normalized = String(status || '').toLowerCase().trim();
  return normalized === 'paid' || normalized === 'completed';
}

export function isRefundedStatus(status?: string | null): boolean {
  return String(status || '').toLowerCase().trim() === 'refunded';
}

export function formatPaymentMethodLabel(order?: PaymentLikeOrder | null): string {
  if (!order) return 'Cash on Delivery';
  if (isOnlinePayment(order)) {
    if (order.razorpayPaymentId || String(order.paymentMethod || '').toLowerCase() === 'razorpay') {
      return 'Online (Razorpay)';
    }
    return 'Online (Pre-Paid)';
  }
  const method = String(order.paymentMethod || '').toLowerCase().trim();
  if (!method || method === 'cod' || method === 'cash on delivery') {
    return 'Cash on Delivery';
  }
  return String(order.paymentMethod);
}
