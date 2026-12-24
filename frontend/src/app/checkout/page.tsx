'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { useCart, getCartItemId } from '@/contexts/CartContext';
import { useAuth } from '@/contexts/AuthContext';
import PublicNavbar from '@/components/PublicNavbar';
import PublicFooter from '@/components/PublicFooter';
import AuthModal from '@/components/AuthModal';
import Link from 'next/link';
import { Loader2, MapPin, CreditCard, Smartphone, Briefcase, ShieldCheck, Minus, Plus, Trash2 } from 'lucide-react';
import { buildApiUrl, getApiHeaders } from '@/lib/storeConfig';

// Extend window for Razorpay
declare global {
  interface Window {
    Razorpay: any;
  }
}

const loadScript = (src: string) => {
  return new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = src;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
};

interface OrderData {
  customerId: string;
  items: any[];
  address: {
    firstName: string;
    lastName: string;
    street: string;
    city: string;
    state: string;
    pincode: string;
    phone: string;
  };
  paymentMethod: string;
  preferredCourierId?: string;
}

interface TaxSettings {
  enabled: boolean;
  rate: number;
}

export default function CheckoutPage() {
  const router = useRouter();
  const { cartItems, getSubtotal, clearCart, updateQuantity, removeFromCart, shippingConfig } = useCart();
  const { customer, customerToken, customerAuthenticated, refreshCustomer } = useAuth();
  const [loading, setLoading] = useState(false);
  const [taxSettings, setTaxSettings] = useState<TaxSettings>({ enabled: false, rate: 18 });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [placedOrderId, setPlacedOrderId] = useState('');
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [saveAsDefaultAddress, setSaveAsDefaultAddress] = useState(false);
  
  // Shipping Partners
  const [shippingPartners, setShippingPartners] = useState<any[]>([]);
  const [courierPreference, setCourierPreference] = useState<'default' | 'custom'>('default');
  const [selectedCourierId, setSelectedCourierId] = useState('');

  // Storefront Payment Methods Config (managed from Superadmin Payment Settings)
  const [paymentMethodsConfig, setPaymentMethodsConfig] = useState({
    codEnabled: true,
    razorpayEnabled: true,
    loaded: false,
  });

  const redirectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isSubmitting = useRef(false);

  const [formData, setFormData] = useState({
    email: '',
    firstName: '',
    lastName: '',
    street: '',
    city: '',
    state: '',
    pincode: '',
    phone: '',
    paymentMethod: 'COD',
  });

  // Refresh customer data on mount to ensure we have latest addresses
  useEffect(() => {
    if (customerAuthenticated) {
      refreshCustomer();
    }
  }, [customerAuthenticated, refreshCustomer]);

  // Fetch shipping partners
  useEffect(() => {
    const fetchPartners = async () => {
      try {
        const response = await fetch(buildApiUrl('/api/shipping/partners'), {
          headers: getApiHeaders()
        });
        const json = await response.json();
        if (json.success && json.data) {
          const activePartners = json.data.filter((p: any) => p.isActive);
          setShippingPartners(activePartners);
          if (activePartners.length > 0) {
            setSelectedCourierId(activePartners[0]._id);
          }
        }
      } catch (err) {
        console.error('Failed to fetch shipping partners', err);
      }
    };
    fetchPartners();
  }, []);

  // Fetch enabled payment methods (Razorpay & COD)
  useEffect(() => {
    const fetchPaymentMethods = async () => {
      try {
        const response = await fetch(buildApiUrl('/api/settings/payment-methods'), {
          headers: getApiHeaders(),
        });
        const json = await response.json();
        if (response.ok && json.success && json.data) {
          const codEnabled = json.data.codEnabled !== false;
          const razorpayEnabled = Boolean(json.data.razorpayEnabled);
          setPaymentMethodsConfig({ codEnabled, razorpayEnabled, loaded: true });
          setFormData((prev) => {
            if (prev.paymentMethod === 'COD' && !codEnabled) {
              return { ...prev, paymentMethod: razorpayEnabled ? 'Razorpay' : '' };
            }
            if (prev.paymentMethod === 'Razorpay' && !razorpayEnabled) {
              return { ...prev, paymentMethod: codEnabled ? 'COD' : '' };
            }
            if (!prev.paymentMethod) {
              return { ...prev, paymentMethod: razorpayEnabled ? 'Razorpay' : codEnabled ? 'COD' : '' };
            }
            return prev;
          });
        } else {
          setPaymentMethodsConfig((prev) => ({ ...prev, loaded: true }));
        }
      } catch (err) {
        console.error('Failed to fetch payment method settings', err);
        setPaymentMethodsConfig((prev) => ({ ...prev, loaded: true }));
      }
    };
    fetchPaymentMethods();
  }, []);

  // Initialize form with customer data if logged in
  useEffect(() => {
    if (customerAuthenticated && customer) {
      let defaultAddress = customer.addresses?.find((a: any) => a.isDefault);
      if (!defaultAddress && customer.addresses && customer.addresses.length > 0) {
        defaultAddress = customer.addresses[0];
      }

      setFormData(prev => ({
        ...prev,
        email: customer.email || '',
        firstName: defaultAddress?.firstName || customer.firstName || '',
        lastName: defaultAddress?.lastName || customer.lastName || '',
        phone: defaultAddress?.phone || customer.phone || '',
        street: defaultAddress?.street || '',
        city: defaultAddress?.city || '',
        state: defaultAddress?.state || '',
        pincode: defaultAddress?.zipCode || '',
      }));
    }
  }, [customerAuthenticated, customer]);

  useEffect(() => {
    const fetchTaxSettings = async () => {
      try {
        const res = await fetch(buildApiUrl('/api/admin/tax-settings'), {
          headers: getApiHeaders(),
        });

        if (!res.ok) return;
        const payload = await res.json();
        const data = payload?.data || {};

        setTaxSettings({
          enabled: Boolean(data.enabled),
          rate: Number.isFinite(Number(data.rate)) ? Number(data.rate) : 18,
        });
      } catch (fetchError) {
        console.error('Failed to fetch tax settings:', fetchError);
      }
    };

    fetchTaxSettings();
  }, []);

  // Redirect if cart is empty (only when an order hasn't just been placed)
  useEffect(() => {
    if (!success && cartItems.length === 0) {
      redirectTimerRef.current = setTimeout(() => router.push('/products'), 2000);
    }

    return () => {
      if (redirectTimerRef.current) {
        clearTimeout(redirectTimerRef.current);
        redirectTimerRef.current = null;
      }
    };
  }, [cartItems.length, success, router]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value,
    }));
  };

  const validateForm = () => {
    if (!formData.email) return 'Email is required';
    if (!formData.firstName) return 'First name is required';
    if (!formData.lastName) return 'Last name is required';
    if (!formData.street) return 'Street address is required';
    if (!formData.city) return 'City is required';
    if (!formData.state) return 'State is required';
    if (!/^\d{6}$/.test(formData.pincode)) return 'Pincode must be 6 digits';
    if (!/^\d{10}$/.test(formData.phone)) return 'Phone number must be 10 digits';
    if (!formData.paymentMethod) return 'No payment method selected or available';
    if (formData.paymentMethod === 'COD' && !paymentMethodsConfig.codEnabled) {
      return 'Cash on Delivery (COD) is currently disabled';
    }
    if (formData.paymentMethod === 'Razorpay' && !paymentMethodsConfig.razorpayEnabled) {
      return 'Razorpay online payment is currently unavailable';
    }
    return null;
  };

  const handlePlaceOrder = async () => {
    if (isSubmitting.current) return;
    const validationError = validateForm();
    if (validationError) {
      setError(validationError);
      return;
    }

    isSubmitting.current = true;
    setLoading(true);
    setError('');

    try {
      // If not authenticated, require login
      if (!customerAuthenticated) {
        setError('Please login or signup to place an order');
        setLoading(false);
        isSubmitting.current = false;
        return;
      }

      const placeActualOrder = async (isOnlinePayment = false) => {
        // Save address if requested
        if (customerAuthenticated && customer && saveAsDefaultAddress) {
          try {
            await fetch(buildApiUrl(`/api/customers/${customer._id}/addresses`), {
              method: 'POST',
              headers: getApiHeaders(customerToken || ''),
              body: JSON.stringify({
                firstName: formData.firstName,
                lastName: formData.lastName,
                street: formData.street,
                city: formData.city,
                state: formData.state,
                zipCode: formData.pincode,
                phone: formData.phone,
                country: 'India',
                isDefault: true
              })
            });
          } catch (err) {
            console.error('Failed to save default address', err);
          }
        }

        const orderPayload: OrderData = {
          customerId: customer?._id || '',
          items: cartItems.map(item => ({
            productId: item.productId,
            name: item.name,
            quantity: item.quantity,
            price: item.totalPrice / item.quantity,
            sizeVariant: item.sizeVariant,
            potVariant: item.potVariant,
            image: item.image,
          })),
          address: {
            firstName: formData.firstName,
            lastName: formData.lastName,
            street: formData.street,
            city: formData.city,
            state: formData.state,
            pincode: formData.pincode,
            phone: formData.phone,
          },
          paymentMethod: isOnlinePayment ? 'online' : 'cod',
          preferredCourierId: courierPreference === 'custom' ? selectedCourierId : undefined,
        };

        const headers = getApiHeaders(customerToken || '');
        const response = await fetch(buildApiUrl('/api/orders'), {
          method: 'POST',
          headers,
          body: JSON.stringify(orderPayload),
        });

        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.message || 'Failed to place order');
        }

        const mongoOrderId = result.data?._id || '';
        const displayOrderNumber = result.data?.orderNumber || result.data?.orderId || mongoOrderId;

        // Only complete & redirect immediately for COD. Online orders complete after Razorpay verify.
        if (!isOnlinePayment) {
          setPlacedOrderId(displayOrderNumber);
          setSuccess(true);
          clearCart();

          redirectTimerRef.current = setTimeout(() => {
            router.push('/customer?tab=orders');
          }, 2000);
        }

        return { mongoOrderId, displayOrderNumber };
      };

      const isOnlineSelected = String(formData.paymentMethod || '').toLowerCase().trim() !== 'cod';

      if (isOnlineSelected) {
        const res = await loadScript('https://checkout.razorpay.com/v1/checkout.js');
        if (!res) {
          setError('Razorpay SDK failed to load. Are you online?');
          setLoading(false);
          isSubmitting.current = false;
          return;
        }

        // 1. Create pending online order in DB (stock & email deferred until verified)
        const { mongoOrderId, displayOrderNumber } = await placeActualOrder(true);
        if (!mongoOrderId) {
          setError('Failed to create order. Please try again.');
          setLoading(false);
          isSubmitting.current = false;
          return;
        }

        // 2. Create Razorpay Order on backend using authoritative DB order total
        const createOrderRes = await fetch(buildApiUrl('/api/payments/create-order'), {
          method: 'POST',
          headers: getApiHeaders(customerToken || ''),
          body: JSON.stringify({ dbOrderId: mongoOrderId, currency: 'INR' })
        });

        const createOrderData = await createOrderRes.json();

        if (!createOrderRes.ok || !createOrderData.success) {
          await fetch(buildApiUrl('/api/payments/cancel'), {
            method: 'POST',
            headers: getApiHeaders(customerToken || ''),
            body: JSON.stringify({
              dbOrderId: mongoOrderId,
              reason: 'Payment gateway initialization failed',
            }),
          }).catch(() => {});

          setError(createOrderData.error || 'Failed to initialize payment gateway');
          setLoading(false);
          isSubmitting.current = false;
          return;
        }

        const { id: razorpayOrderId, amount: razorpayAmount, keyId } = createOrderData.data;

        const options = {
          key: keyId,
          amount: razorpayAmount,
          currency: 'INR',
          name: 'Plant In Garden',
          description: `Order ${displayOrderNumber}`,
          order_id: razorpayOrderId,
          handler: async function (response: any) {
            // 3. Verify Payment Signature using real MongoDB _id
            try {
              const verifyRes = await fetch(buildApiUrl('/api/payments/verify'), {
                method: 'POST',
                headers: getApiHeaders(customerToken || ''),
                body: JSON.stringify({
                  razorpay_order_id: response.razorpay_order_id,
                  razorpay_payment_id: response.razorpay_payment_id,
                  razorpay_signature: response.razorpay_signature,
                  dbOrderId: mongoOrderId
                })
              });

              const verifyData = await verifyRes.json();
              if (verifyRes.ok && verifyData.success) {
                setPlacedOrderId(displayOrderNumber);
                setSuccess(true);
                clearCart();

                redirectTimerRef.current = setTimeout(() => {
                  router.push('/customer?tab=orders');
                }, 2000);
              } else {
                setError(verifyData.error || 'Payment verification failed. Please contact support with your payment ID.');
              }
            } catch (err) {
              setError(err instanceof Error ? err.message : 'Error verifying payment');
            } finally {
              setLoading(false);
              isSubmitting.current = false;
            }
          },
          prefill: {
            name: `${formData.firstName} ${formData.lastName}`,
            email: formData.email,
            contact: formData.phone,
          },
          theme: {
            color: '#000000',
          },
          modal: {
            ondismiss: async function () {
              await fetch(buildApiUrl('/api/payments/cancel'), {
                method: 'POST',
                headers: getApiHeaders(customerToken || ''),
                body: JSON.stringify({
                  dbOrderId: mongoOrderId,
                  reason: 'Payment cancelled by customer',
                }),
              }).catch(() => {});

              setLoading(false);
              isSubmitting.current = false;
              setError('Payment was cancelled. You can retry payment or switch to Cash on Delivery.');
            }
          }
        };

        const paymentObject = new window.Razorpay(options);
        paymentObject.open();
      } else {
        await placeActualOrder(false);
        setLoading(false);
        isSubmitting.current = false;
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error placing order');
      setLoading(false);
      isSubmitting.current = false;
    }
  };

  const pricing = useMemo(() => {
    const subtotal = getSubtotal();
    const shipping = subtotal >= shippingConfig.freeShippingThreshold ? 0 : shippingConfig.shippingCost;
    const appliedRate = taxSettings.enabled ? taxSettings.rate : 0;
    const tax = Math.round(subtotal * (appliedRate / 100) * 100) / 100;
    const total = subtotal + shipping + tax;
    return { subtotal, shipping, tax, total, appliedRate };
  }, [getSubtotal, cartItems, taxSettings, shippingConfig]);

  if (!success && cartItems.length === 0) {
    return (
      <>
        <PublicNavbar />
        <div className="min-h-screen bg-stone-50 py-12 flex items-center justify-center">
          <div className="text-center">
            <p className="font-montserrat text-gray-600 mb-4">Your cart is empty</p>
            <Link href="/products" className="inline-block bg-black text-white px-6 py-3 rounded-lg font-montserrat font-bold text-sm hover:bg-gray-900">
              Continue Shopping
            </Link>
          </div>
        </div>
        <PublicFooter />
      </>
    );
  }

  return (
    <>
      <PublicNavbar />
      <div className="min-h-screen bg-stone-50 py-6 sm:py-12">
        <div className="max-w-6xl mx-auto px-4">
          <h1 className="font-playfair text-2xl sm:text-3xl text-black mb-5 sm:mb-8">Checkout</h1>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:gap-8">
            {/* Main Form - 2 Columns */}
            <div className="lg:col-span-2 space-y-6">
              {success ? (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="bg-green-50 border border-green-200 rounded-lg p-8 text-center"
                >
                  <p className="font-montserrat text-green-700 text-lg">✓ Order placed successfully!</p>
                  {placedOrderId && (
                    <p className="font-montserrat text-black text-sm mt-2">Order ID: {placedOrderId}</p>
                  )}
                  <p className="font-montserrat text-gray-600 text-sm mt-2">Redirecting to My Orders...</p>
                </motion.div>
              ) : (
                <>
                  {/* Contact Section */}
                  <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="bg-white rounded-lg p-6"
                  >
                    <div className="flex justify-between items-center mb-4">
                      <h2 className="font-montserrat font-bold text-lg text-black">Contact</h2>
                      {!customerAuthenticated && (
                        <button type="button" onClick={() => setIsAuthModalOpen(true)} className="text-blue-600 font-montserrat text-sm hover:underline focus:outline-none">
                          Sign in
                        </button>
                      )}
                    </div>
                    <input
                      type="email"
                      name="email"
                      placeholder="Email"
                      value={formData.email}
                      onChange={handleInputChange}
                      className="w-full px-4 py-3 border border-gray-300 rounded-lg font-montserrat text-sm focus:outline-none focus:border-black"
                    />
                    {customerAuthenticated && (
                      <p className="font-montserrat text-xs text-gray-600 mt-2">
                        ✓ Logged in as {customer?.firstName}
                      </p>
                    )}
                  </motion.div>

                  {/* Delivery Section */}
                  <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.1 }}
                    className="bg-white rounded-lg p-6"
                  >
                    <h2 className="font-montserrat font-bold text-lg mb-4 text-black">Delivery Address</h2>
                    
                    {/* Saved Addresses */}
                    {customer?.addresses && customer.addresses.length > 0 ? (
                      <div className="mb-6 space-y-3">
                        <label className="block text-sm font-medium text-gray-700 mb-2">Select a Saved Address</label>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {customer.addresses.map((addr: any) => {
                            const isSelected = formData.street === addr.street && formData.pincode === addr.zipCode;
                            return (
                              <div 
                                key={addr._id}
                                onClick={() => {
                                  setFormData(prev => ({
                                    ...prev,
                                    firstName: addr.firstName || prev.firstName,
                                    lastName: addr.lastName || prev.lastName,
                                    phone: addr.phone || prev.phone,
                                    street: addr.street || '',
                                    city: addr.city || '',
                                    state: addr.state || '',
                                    pincode: addr.zipCode || '',
                                  }));
                                }}
                                className={`p-4 border rounded-xl cursor-pointer transition-all ${isSelected ? 'border-black bg-gray-50 ring-1 ring-black' : 'border-gray-200 hover:border-gray-300'}`}
                              >
                                <div className="flex items-center justify-between mb-2">
                                  <div className="flex items-center gap-2">
                                    <span className="font-montserrat font-bold text-sm text-black">{addr.firstName} {addr.lastName}</span>
                                    <span className="bg-gray-100 text-gray-700 text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider">
                                      {addr.category === 'Home' ? '🏠 ' : addr.category === 'Office' ? '🏢 ' : '📍 '}{addr.category || 'HOME'}
                                    </span>
                                  </div>
                                  {addr.isDefault && <span className="text-[10px] bg-green-100 text-green-700 font-bold px-2 py-0.5 rounded-full uppercase tracking-wider">Default</span>}
                                </div>
                                <p className="font-montserrat text-xs text-gray-600 line-clamp-1">{addr.street}</p>
                                <p className="font-montserrat text-xs text-gray-600">{addr.city}, {addr.state} {addr.zipCode}</p>
                                <p className="font-montserrat text-xs text-gray-500 mt-1">{addr.phone}</p>
                              </div>
                            );
                          })}
                        </div>
                        <div className="relative py-4">
                          <div className="absolute inset-0 flex items-center">
                            <div className="w-full border-t border-gray-200"></div>
                          </div>
                          <div className="relative flex justify-center">
                            <span className="bg-white px-2 text-xs text-gray-500 font-montserrat">Or enter manually</span>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="mb-6 p-4 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-3">
                        <MapPin className="text-amber-500 shrink-0 mt-0.5" size={20} />
                        <div>
                          <p className="text-sm font-semibold text-amber-800">No default address saved</p>
                          <p className="text-sm text-amber-700 mt-1">Please create a default address in your account, or enter one manually below.</p>
                          <Link href="/customer?tab=addresses" className="inline-block mt-2 text-sm font-medium text-black underline">
                            Go to My Addresses
                          </Link>
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-4 mb-4">
                      <input
                        type="text"
                        name="firstName"
                        placeholder="First Name"
                        value={formData.firstName}
                        onChange={handleInputChange}
                        className="px-4 py-3 border border-gray-300 rounded-lg font-montserrat text-sm focus:outline-none focus:border-black"
                      />
                      <input
                        type="text"
                        name="lastName"
                        placeholder="Last Name"
                        value={formData.lastName}
                        onChange={handleInputChange}
                        className="px-4 py-3 border border-gray-300 rounded-lg font-montserrat text-sm focus:outline-none focus:border-black"
                      />
                    </div>
                    <input
                      type="text"
                      name="street"
                      placeholder="Street Address"
                      value={formData.street}
                      onChange={handleInputChange}
                      className="w-full px-4 py-3 border border-gray-300 rounded-lg font-montserrat text-sm focus:outline-none focus:border-black mb-4"
                    />
                    <div className="grid grid-cols-2 gap-4 mb-4">
                      <input
                        type="text"
                        name="city"
                        placeholder="City"
                        value={formData.city}
                        onChange={handleInputChange}
                        className="px-4 py-3 border border-gray-300 rounded-lg font-montserrat text-sm focus:outline-none focus:border-black"
                      />
                      <select
                        name="state"
                        value={formData.state}
                        onChange={handleInputChange}
                        className="px-4 py-3 border border-gray-300 rounded-lg font-montserrat text-sm focus:outline-none focus:border-black"
                      >
                        <option value="">Select State</option>
                        <option value="Maharashtra">Maharashtra</option>
                        <option value="Delhi">Delhi</option>
                        <option value="Karnataka">Karnataka</option>
                        <option value="Tamil Nadu">Tamil Nadu</option>
                        <option value="Uttar Pradesh">Uttar Pradesh</option>
                        <option value="Telangana">Telangana</option>
                        <option value="Gujarat">Gujarat</option>
                        <option value="West Bengal">West Bengal</option>
                        <option value="Rajasthan">Rajasthan</option>
                        <option value="Punjab">Punjab</option>
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <input
                        type="text"
                        name="pincode"
                        placeholder="PIN code"
                        value={formData.pincode}
                        onChange={handleInputChange}
                        className="px-4 py-3 border border-gray-300 rounded-lg font-montserrat text-sm focus:outline-none focus:border-black"
                      />
                      <input
                        type="text"
                        name="phone"
                        placeholder="Phone"
                        value={formData.phone}
                        onChange={handleInputChange}
                        className="px-4 py-3 border border-gray-300 rounded-lg font-montserrat text-sm focus:outline-none focus:border-black"
                      />
                    </div>
                    {customerAuthenticated && (
                      <div className="mt-4 flex items-center gap-2">
                        <input
                          type="checkbox"
                          id="saveAsDefault"
                          checked={saveAsDefaultAddress}
                          onChange={(e) => setSaveAsDefaultAddress(e.target.checked)}
                          className="w-4 h-4 text-black focus:ring-black border-gray-300 rounded cursor-pointer"
                        />
                        <label htmlFor="saveAsDefault" className="font-montserrat text-sm text-gray-700 cursor-pointer">
                          Save as my default address for future orders
                        </label>
                      </div>
                    )}
                  </motion.div>

                  {/* Courier Section */}
                  <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.15 }}
                    className="bg-white rounded-lg p-6 mb-6"
                  >
                    <h2 className="font-montserrat font-bold text-lg mb-4 text-black">Shipping Courier</h2>
                    <div className="space-y-3">
                      <label className={`flex items-center p-4 border rounded-lg cursor-pointer transition-colors ${courierPreference === 'default' ? 'border-black bg-gray-50' : 'border-gray-200 hover:border-gray-300'}`}>
                        <input
                          type="radio"
                          name="courierPreference"
                          value="default"
                          checked={courierPreference === 'default'}
                          onChange={() => setCourierPreference('default')}
                          className="w-4 h-4 text-black focus:ring-black"
                        />
                        <span className="ml-3 font-montserrat text-sm text-black">Use Default Courier</span>
                      </label>

                      <label className={`flex flex-col p-4 border rounded-lg cursor-pointer transition-colors ${courierPreference === 'custom' ? 'border-black bg-gray-50' : 'border-gray-200 hover:border-gray-300'}`}>
                        <div className="flex items-center">
                          <input
                            type="radio"
                            name="courierPreference"
                            value="custom"
                            checked={courierPreference === 'custom'}
                            onChange={() => setCourierPreference('custom')}
                            className="w-4 h-4 text-black focus:ring-black"
                          />
                          <span className="ml-3 font-montserrat text-sm text-black">Choose your own preference</span>
                        </div>
                        
                        {courierPreference === 'custom' && (
                          <div className="mt-4 ml-7">
                            {shippingPartners.length > 0 ? (
                              <select
                                value={selectedCourierId}
                                onChange={(e) => setSelectedCourierId(e.target.value)}
                                className="w-full px-4 py-2 border border-gray-300 rounded-lg font-montserrat text-sm focus:outline-none focus:border-black"
                              >
                                {shippingPartners.map((partner) => (
                                  <option key={partner._id} value={partner._id}>
                                    {partner.name}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <p className="text-sm text-red-500 font-montserrat">
                                Add Courier Partner
                              </p>
                            )}
                          </div>
                        )}
                      </label>
                    </div>
                  </motion.div>

                  {/* Payment Section */}
                  <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.2 }}
                    className="bg-white rounded-lg p-6"
                  >
                    <h2 className="font-montserrat font-bold text-lg mb-4 text-black">Payment</h2>
                    
                    <div className="space-y-3">
                      {/* Saved Payment Methods */}
                      {customer?.paymentMethods && customer.paymentMethods.length > 0 && (
                        <>
                          {customer.paymentMethods.map((pm: any) => {
                            const paymentValue = `${pm.type.toUpperCase()}: ${pm.details}`;
                            
                            let icon = <CreditCard size={18} />;
                            if (pm.type === 'upi') icon = <Smartphone size={18} />;
                            if (pm.type === 'bank') icon = <Briefcase size={18} />;

                            return (
                              <label key={pm._id} className={`flex items-center p-4 border rounded-lg cursor-pointer transition-colors ${formData.paymentMethod === paymentValue ? 'border-black bg-gray-50' : 'border-gray-200 hover:border-gray-300'}`}>
                                <input
                                  type="radio"
                                  name="paymentMethod"
                                  value={paymentValue}
                                  checked={formData.paymentMethod === paymentValue}
                                  onChange={handleInputChange}
                                  className="w-4 h-4 text-black focus:ring-black"
                                />
                                <div className="ml-4 flex items-center gap-3">
                                  <div className="text-gray-500">{icon}</div>
                                  <div>
                                    <p className="font-montserrat text-sm text-black font-bold">
                                      {pm.type === 'upi' ? 'UPI' : pm.type === 'card' ? 'Saved Card' : 'Bank Account'}
                                    </p>
                                    <p className="font-montserrat text-xs text-gray-500 mt-0.5">{pm.details}</p>
                                  </div>
                                </div>
                                {pm.isDefault && (
                                  <span className="ml-auto bg-green-100 text-green-700 text-xs px-2 py-0.5 rounded-full font-semibold">Default</span>
                                )}
                              </label>
                            );
                          })}
                        </>
                      )}

                      {paymentMethodsConfig.razorpayEnabled && (
                        <label className={`flex items-center p-4 border rounded-lg cursor-pointer transition-colors ${formData.paymentMethod === 'Razorpay' ? 'border-black bg-gray-50' : 'border-gray-200 hover:border-gray-300'}`}>
                          <input
                            type="radio"
                            name="paymentMethod"
                            value="Razorpay"
                            checked={formData.paymentMethod === 'Razorpay'}
                            onChange={handleInputChange}
                            className="w-4 h-4 text-black focus:ring-black"
                          />
                          <div className="ml-4 flex items-center gap-3">
                            <div className="text-gray-500"><ShieldCheck size={18} /></div>
                            <div>
                              <span className="font-montserrat text-sm text-black font-bold block">
                                Pay via Razorpay
                              </span>
                              <span className="font-montserrat text-xs text-gray-500 mt-0.5 block">
                                Credit/Debit Cards, UPI, NetBanking, Wallets
                              </span>
                            </div>
                          </div>
                        </label>
                      )}

                      {paymentMethodsConfig.codEnabled && (
                        <label className={`flex items-center p-4 border rounded-lg cursor-pointer transition-colors ${formData.paymentMethod === 'COD' ? 'border-black bg-gray-50' : 'border-gray-200 hover:border-gray-300'}`}>
                          <input
                            type="radio"
                            name="paymentMethod"
                            value="COD"
                            checked={formData.paymentMethod === 'COD'}
                            onChange={handleInputChange}
                            className="w-4 h-4 text-black focus:ring-black"
                          />
                          <div className="ml-4 flex items-center gap-3">
                            <span className="font-montserrat text-sm text-black font-bold block">
                              Cash on Delivery (COD)
                            </span>
                          </div>
                        </label>
                      )}

                      {paymentMethodsConfig.loaded && !paymentMethodsConfig.codEnabled && !paymentMethodsConfig.razorpayEnabled && (
                        <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg text-sm font-montserrat text-amber-800">
                          No payment methods are currently enabled for checkout. Please contact store support.
                        </div>
                      )}
                    </div>
                  </motion.div>

                  {/* Error Message */}
                  {error && (
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="bg-red-50 border border-red-200 rounded-lg p-4"
                    >
                      <p className="font-montserrat text-sm text-red-700">{error}</p>
                    </motion.div>
                  )}

                  {/* Place Order Button */}
                  <button
                    onClick={handlePlaceOrder}
                    disabled={loading || (paymentMethodsConfig.loaded && !paymentMethodsConfig.codEnabled && !paymentMethodsConfig.razorpayEnabled)}
                    className="w-full bg-black text-white py-4 rounded-lg font-montserrat font-bold text-sm hover:bg-gray-900 transition disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    {loading ? (
                      <>
                        <Loader2 size={18} className="animate-spin" />
                        Placing Order...
                      </>
                    ) : (
                      'Place Order'
                    )}
                  </button>

                  <div className="pt-6 mt-6 border-t border-gray-200">
                    <div className="flex flex-col items-center justify-center space-y-4">
                      <div className="flex items-center gap-2 text-green-700 bg-green-50 px-4 py-2 rounded-full">
                        <ShieldCheck size={20} />
                        <span className="font-montserrat text-sm font-semibold">100% Secure & Encrypted Payments</span>
                      </div>
                      <div className="flex gap-4 items-center flex-wrap justify-center text-gray-500">
                        <img src="https://upload.wikimedia.org/wikipedia/commons/8/89/Razorpay_logo.svg" alt="Razorpay" className="h-5 object-contain" />
                        <img src="https://upload.wikimedia.org/wikipedia/commons/5/5e/Visa_Inc._logo.svg" alt="Visa" className="h-4 object-contain" />
                        <img src="https://upload.wikimedia.org/wikipedia/commons/2/2a/Mastercard-logo.svg" alt="Mastercard" className="h-6 object-contain" />
                        <img src="https://upload.wikimedia.org/wikipedia/commons/e/e1/UPI-Logo-vector.svg" alt="UPI" className="h-5 object-contain" />
                        <img src="https://upload.wikimedia.org/wikipedia/commons/c/cb/Rupay-Logo.png" alt="RuPay" className="h-5 object-contain" />
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Order Summary - Sidebar (Shown first on mobile before delivery/payment forms) */}
            <div className={`lg:col-span-1 ${!success ? 'order-first lg:order-last' : ''}`}>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="bg-white rounded-lg p-6 sticky top-24 space-y-4"
              >
                <h2 className="font-montserrat font-bold text-lg text-black mb-4">Order Summary</h2>

                {/* Items */}
                <div className="border-b border-gray-200 pb-4 space-y-3">
                  {cartItems.map((item, idx) => {
                    const cartItemId = getCartItemId(item);
                    return (
                      <div key={`${cartItemId}-${idx}`} className="flex items-start gap-3 text-sm">
                        <img
                          src={item.image || '/placeholder.png'}
                          alt={item.name}
                          className="w-12 h-12 rounded-md object-cover border border-gray-200 shrink-0"
                          loading="lazy"
                          decoding="async"
                          onError={(e) => {
                            e.currentTarget.src = 'https://via.placeholder.com/80?text=Plant';
                          }}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex justify-between gap-2 font-montserrat text-gray-600">
                            <span className="font-semibold text-gray-800 truncate">{item.name}</span>
                            <span className="shrink-0 font-medium text-gray-900">
                              ₹{item.totalPrice.toLocaleString('en-IN')}
                            </span>
                          </div>
                          <div className="text-xs text-gray-500 mt-1 space-y-0.5">
                            <p>Size: {item.sizeVariant.name} {item.sizeVariant.price > 0 && `(₹${item.sizeVariant.price})`}</p>
                            <p>Pot: {item.potVariant.name} {item.potVariant.price > 0 && `(₹${item.potVariant.price})`}</p>
                            {item.giftWrap?.isGift && <p className="text-green-600 font-medium">Gift Wrap: Added (+₹{item.giftWrap.price})</p>}
                          </div>

                          {/* Quantity Controls & Delete Button */}
                          <div className="flex items-center justify-between gap-2 mt-2">
                            <div className="inline-flex items-center border border-gray-200 rounded-md bg-gray-50">
                              <button
                                type="button"
                                disabled={loading}
                                onClick={() => updateQuantity(cartItemId, item.quantity - 1)}
                                aria-label={`Decrease quantity of ${item.name}`}
                                className="p-1.5 text-gray-600 hover:text-black hover:bg-gray-100 rounded-l-md transition disabled:opacity-40"
                              >
                                <Minus size={13} />
                              </button>
                              <span className="px-2.5 text-xs font-montserrat font-semibold text-gray-900 select-none">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                disabled={loading}
                                onClick={() => updateQuantity(cartItemId, item.quantity + 1)}
                                aria-label={`Increase quantity of ${item.name}`}
                                className="p-1.5 text-gray-600 hover:text-black hover:bg-gray-100 rounded-r-md transition disabled:opacity-40"
                              >
                                <Plus size={13} />
                              </button>
                            </div>

                            <button
                              type="button"
                              disabled={loading}
                              onClick={() => removeFromCart(cartItemId)}
                              aria-label={`Remove ${item.name} from order`}
                              title="Remove item"
                              className="inline-flex items-center gap-1 text-xs font-montserrat text-red-600 hover:text-red-700 hover:bg-red-50 px-2 py-1 rounded-md transition disabled:opacity-40"
                            >
                              <Trash2 size={13} />
                              <span>Remove</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Pricing */}
                <div className="space-y-2 text-sm border-b border-gray-200 pb-4">
                  <div className="flex justify-between font-montserrat text-gray-600">
                    <span>Subtotal</span>
                    <span>₹{pricing.subtotal.toLocaleString('en-IN')}</span>
                  </div>
                  {pricing.appliedRate > 0 && (
                    <div className="flex justify-between font-montserrat text-gray-600">
                      <span>Tax ({pricing.appliedRate}%)</span>
                      <span>₹{pricing.tax.toLocaleString('en-IN')}</span>
                    </div>
                  )}
                  <div className="flex justify-between font-montserrat text-gray-600">
                    <span>Shipping</span>
                    <span className={pricing.shipping === 0 ? 'text-green-600 font-bold' : ''}>
                      {pricing.shipping === 0 ? 'FREE' : `₹${pricing.shipping}`}
                    </span>
                  </div>
                </div>

                {/* Total */}
                <div className="flex justify-between font-montserrat font-bold text-lg text-black">
                  <span>Total</span>
                  <span>₹{pricing.total.toLocaleString('en-IN')}</span>
                </div>
              </motion.div>
            </div>
          </div>
        </div>
      </div>
      <PublicFooter />
      
      <AuthModal 
        isOpen={isAuthModalOpen} 
        onClose={() => setIsAuthModalOpen(false)} 
        redirectPath="" 
      />
    </>
  );
}
