import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Minus, Plus, Trash2, ShoppingBag, MapPin, Tag } from 'lucide-react';
import { api, extractErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { Button } from '../components/ui/Button';
import { Input, Textarea } from '../components/ui/FormFields';
import { SafeImage } from '../components/ui/SafeImage';
import { EmptyState } from '../components/ui/Feedback';
import { OnlinePaymentModal } from '../components/OnlinePaymentModal';
import type { Address, Order } from '../types';

export function CartCheckoutPage() {
  const { user } = useAuth();
  const { cart, loading, updateQuantity, removeItem, refreshCart } = useCart();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [addresses, setAddresses] = useState<Address[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string>('new');
  const [addressLabel, setAddressLabel] = useState('Home');
  const [fullAddress, setFullAddress] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [contactPhone, setContactPhone] = useState(user?.phone || '');
  const [specialInstructions, setSpecialInstructions] = useState('');

  const [couponCode, setCouponCode] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discount: number } | null>(null);
  const [couponLoading, setCouponLoading] = useState(false);

  const [paymentMethod, setPaymentMethod] = useState<'cod' | 'razorpay'>('cod');
  const [razorpayConfigured, setRazorpayConfigured] = useState(false);
  const [pendingPaymentOrder, setPendingPaymentOrder] = useState<Order | null>(null);
  const [placingOrder, setPlacingOrder] = useState(false);

  useEffect(() => {
    if (user?.phone && !contactPhone) {
      setContactPhone(user.phone);
    }
  }, [user, contactPhone]);

  useEffect(() => {
    async function loadCheckoutData() {
      if (!user) return;
      try {
        const [addrResp, payResp] = await Promise.all([
          api.get('/users/addresses'),
          api.get('/payments/config'),
        ]);
        const list: Address[] = addrResp.data.data.addresses || [];
        setAddresses(list);
        if (list.length > 0) {
          setSelectedAddressId(list[0].id);
        }
        setRazorpayConfigured(Boolean(payResp.data.data.razorpayConfigured));
      } catch {
        // silent fallback
      }
    }
    void loadCheckoutData();
  }, [user]);

  if (!user) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16">
        <EmptyState
          icon={<ShoppingBag className="w-5 h-5" />}
          title="Sign in to view your cart"
          description="Your shopping cart is saved securely to your account so you can continue across devices."
          actionLabel="Sign in"
          onAction={() => navigate('/login')}
        />
      </div>
    );
  }

  if (loading && !cart) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-12">
        <div className="h-64 bg-[#F5F5F5] rounded-xl animate-pulse" />
      </div>
    );
  }

  if (pendingPaymentOrder) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-[#252525]">Complete Online Payment</h1>
        <p className="text-sm text-[#777777]">
          Order <span className="font-mono text-[#252525]">{pendingPaymentOrder.orderNumber}</span> has been created.
          Authorize your payment in the secure modal to confirm immediately.
        </p>
        <OnlinePaymentModal
          open={true}
          order={pendingPaymentOrder}
          customerName={user.name}
          customerEmail={user.email}
          customerPhone={contactPhone}
          onClose={() => {
            const targetId = pendingPaymentOrder.id;
            setPendingPaymentOrder(null);
            showToast(`Order ${pendingPaymentOrder.orderNumber} saved — you can pay from the order page.`, 'info');
            navigate(`/orders/${targetId}`);
          }}
          onSuccess={(txId) => {
            const targetId = pendingPaymentOrder.id;
            const orderNum = pendingPaymentOrder.orderNumber;
            setPendingPaymentOrder(null);
            showToast(`Payment verified (${txId}) for ${orderNum}`, 'success');
            navigate(`/orders/${targetId}`);
          }}
        />
      </div>
    );
  }

  if (!cart || cart.items.length === 0) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16">
        <EmptyState
          icon={<ShoppingBag className="w-5 h-5" />}
          title="Your cart is empty"
          description="Browse curated kitchens and add dishes to begin your order."
          actionLabel="Explore Restaurants"
          onAction={() => navigate('/restaurants')}
        />
      </div>
    );
  }

  const handleApplyCoupon = async () => {
    if (!couponCode.trim()) return;
    setCouponLoading(true);
    try {
      const resp = await api.post('/coupons/validate', {
        code: couponCode.trim(),
        subtotal: cart.subtotal,
      });
      setAppliedCoupon({
        code: couponCode.trim().toUpperCase(),
        discount: resp.data.data.discount,
      });
      showToast(resp.data.data.message, 'success');
    } catch (err) {
      setAppliedCoupon(null);
      showToast(extractErrorMessage(err, 'Invalid coupon code'), 'error');
    } finally {
      setCouponLoading(false);
    }
  };

  const discountAmount = appliedCoupon ? appliedCoupon.discount : 0;
  const finalTotal = Math.max(0, Math.round((cart.subtotal + cart.tax + cart.deliveryFee - discountAmount) * 100) / 100);
  const meetsMinOrder = !cart.restaurant || cart.subtotal >= cart.restaurant.minOrderAmount;

  const handlePlaceOrder = async (e: FormEvent) => {
    e.preventDefault();
    if (!meetsMinOrder) {
      showToast(`Minimum order for ${cart.restaurant?.name} is ₹${cart.restaurant?.minOrderAmount}`, 'error');
      return;
    }

    let deliveryAddressPayload;
    if (selectedAddressId !== 'new') {
      const found = addresses.find((a) => a.id === selectedAddressId);
      if (!found) {
        showToast('Please select a delivery address', 'error');
        return;
      }
      deliveryAddressPayload = {
        addressLabel: found.addressLabel,
        fullAddress: found.fullAddress,
        city: found.city,
        state: found.state,
        postalCode: found.postalCode,
      };
    } else {
      if (!fullAddress.trim() || !city.trim()) {
        showToast('Please enter your delivery street address and city', 'error');
        return;
      }
      deliveryAddressPayload = {
        addressLabel: addressLabel.trim() || 'Delivery',
        fullAddress: fullAddress.trim(),
        city: city.trim(),
        state: stateName.trim(),
        postalCode: postalCode.trim(),
      };
    }

    if (contactPhone.trim().length < 7) {
      showToast('Please enter a valid contact phone number', 'error');
      return;
    }

    setPlacingOrder(true);
    try {
      // Save new address if requested for convenience
      if (selectedAddressId === 'new' && stateName.trim() && postalCode.trim()) {
        await api
          .post('/users/addresses', {
            ...deliveryAddressPayload,
            isDefault: addresses.length === 0,
          })
          .catch(() => null);
      }

      const resp = await api.post('/orders', {
        deliveryAddress: deliveryAddressPayload,
        contactPhone: contactPhone.trim(),
        couponCode: appliedCoupon?.code || null,
        paymentMethod,
        specialInstructions: specialInstructions.trim(),
      });

      const createdOrder: Order = resp.data.data.order;
      await refreshCart();
      if (paymentMethod === 'razorpay') {
        setPendingPaymentOrder(createdOrder);
      } else {
        showToast(`Order ${createdOrder.orderNumber} placed successfully`, 'success');
        navigate(`/orders/${createdOrder.id}`);
      }
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to place order'), 'error');
    } finally {
      setPlacingOrder(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="pb-6 border-b border-[#E5E5E5] flex items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#252525]">Cart &amp; Checkout</h1>
          {cart.restaurant && (
            <p className="mt-1 text-sm text-[#777777]">
              Ordering from{' '}
              <Link to={`/restaurants/${cart.restaurant.id}`} className="font-medium text-[#252525] underline">
                {cart.restaurant.name}
              </Link>
              {' · '}
              {cart.restaurant.deliveryTimeMinutes} mins estimated delivery
            </p>
          )}
        </div>
      </div>

      <form onSubmit={handlePlaceOrder} className="grid grid-cols-1 lg:grid-cols-12 gap-10 pt-8">
        {/* Left: Items & Delivery Details */}
        <div className="lg:col-span-7 space-y-8">
          {/* Cart Items */}
          <section className="bg-white border border-[#E5E5E5] rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E5E5E5] flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-[#252525]">Selected Dishes</h2>
              <span className="text-xs text-[#777777] tabular-nums">{cart.items.length} items</span>
            </div>
            <div className="divide-y divide-[#E5E5E5]">
              {cart.items.map((item) => (
                <div key={item.id} className="p-5 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-4 min-w-0">
                    <div className="w-16 h-16 rounded-lg overflow-hidden bg-[#F5F5F5] border border-[#E5E5E5] shrink-0">
                      <SafeImage src={item.image} alt={item.name} className="w-full h-full object-cover" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#252525] truncate">{item.name}</p>
                      <p className="text-xs text-[#777777] uppercase mt-0.5">{item.foodType}</p>
                      <p className="text-sm font-medium text-[#252525] tabular-nums mt-1">
                        ₹{item.price.toFixed(0)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <div className="inline-flex items-center border border-[#E5E5E5] rounded-lg overflow-hidden">
                      <button
                        type="button"
                        onClick={() => updateQuantity(item.id, item.quantity - 1)}
                        className="p-2 text-[#252525] hover:bg-[#F5F5F5] cursor-pointer"
                        aria-label={`Decrease quantity for ${item.name}`}
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="px-3 text-xs font-semibold tabular-nums text-[#252525]">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateQuantity(item.id, item.quantity + 1)}
                        className="p-2 text-[#252525] hover:bg-[#F5F5F5] cursor-pointer"
                        aria-label={`Increase quantity for ${item.name}`}
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeItem(item.id)}
                      className="p-2 text-[#777777] hover:text-[#252525] transition-colors cursor-pointer"
                      aria-label={`Remove ${item.name}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Delivery Address */}
          <section className="bg-white border border-[#E5E5E5] rounded-xl p-6 space-y-5">
            <div className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-[#252525]" />
              <h2 className="font-display text-base font-semibold text-[#252525]">Delivery Details</h2>
            </div>

            {addresses.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {addresses.map((addr) => (
                  <label
                    key={addr.id}
                    className={`block p-3.5 border rounded-lg cursor-pointer transition-colors ${
                      selectedAddressId === addr.id
                        ? 'border-[#252525] bg-[#F5F5F5]'
                        : 'border-[#E5E5E5] bg-white hover:border-[#777777]'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="savedAddress"
                        checked={selectedAddressId === addr.id}
                        onChange={() => setSelectedAddressId(addr.id)}
                        className="accent-[#252525]"
                      />
                      <span className="text-sm font-semibold text-[#252525]">{addr.addressLabel}</span>
                    </div>
                    <p className="mt-1.5 text-xs text-[#777777] leading-relaxed">
                      {addr.fullAddress}, {addr.city} {addr.postalCode}
                    </p>
                  </label>
                ))}
                <label
                  className={`block p-3.5 border rounded-lg cursor-pointer transition-colors ${
                    selectedAddressId === 'new'
                      ? 'border-[#252525] bg-[#F5F5F5]'
                      : 'border-[#E5E5E5] bg-white hover:border-[#777777]'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="savedAddress"
                      checked={selectedAddressId === 'new'}
                      onChange={() => setSelectedAddressId('new')}
                      className="accent-[#252525]"
                    />
                    <span className="text-sm font-semibold text-[#252525]">Use a new address</span>
                  </div>
                  <p className="mt-1.5 text-xs text-[#777777]">Enter street, city, and postal code below.</p>
                </label>
              </div>
            )}

            {selectedAddressId === 'new' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="Address Label"
                  value={addressLabel}
                  onChange={(e) => setAddressLabel(e.target.value)}
                  placeholder="Home / Office"
                />
                <Input
                  label="City"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Bengaluru"
                  required
                />
                <div className="sm:col-span-2">
                  <Input
                    label="Full Street Address"
                    value={fullAddress}
                    onChange={(e) => setFullAddress(e.target.value)}
                    placeholder="Apartment, Street, Landmark"
                    required
                  />
                </div>
                <Input
                  label="State"
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                  placeholder="Karnataka"
                />
                <Input
                  label="Postal Code"
                  value={postalCode}
                  onChange={(e) => setPostalCode(e.target.value)}
                  placeholder="560038"
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Contact Phone"
                type="tel"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="+91 98765 43210"
                required
              />
              <Textarea
                label="Delivery Instructions (Optional)"
                rows={1}
                value={specialInstructions}
                onChange={(e) => setSpecialInstructions(e.target.value)}
                placeholder="Leave at reception, no cutlery"
              />
            </div>
          </section>
        </div>

        {/* Right: Coupon, Payment Method, Summary */}
        <div className="lg:col-span-5">
          <div className="bg-[#F5F5F5] border border-[#E5E5E5] rounded-xl p-6 space-y-6 sticky top-24">
            <h2 className="font-display text-lg font-semibold text-[#252525]">Order Summary</h2>

            {/* Coupon Box */}
            <div>
              <label htmlFor="coupon-input" className="block text-xs font-medium text-[#252525] mb-1.5">
                Promo Coupon
              </label>
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Tag className="w-3.5 h-3.5 text-[#777777] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="coupon-input"
                    type="text"
                    value={couponCode}
                    onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                    placeholder="WELCOME20 or FLAT100"
                    className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#E5E5E5] rounded-lg focus:outline-none focus:border-[#252525] font-mono"
                  />
                </div>
                <Button type="button" variant="outline" loading={couponLoading} onClick={handleApplyCoupon}>
                  Apply
                </Button>
              </div>
              {appliedCoupon && (
                <div className="mt-2 flex items-center justify-between text-xs text-[#252525]">
                  <span>
                    Applied <span className="font-mono font-semibold">{appliedCoupon.code}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setAppliedCoupon(null);
                      setCouponCode('');
                    }}
                    className="underline text-[#777777] hover:text-[#252525] cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              )}
            </div>

            {/* Payment Method */}
            <div className="space-y-2.5">
              <p className="text-xs font-medium text-[#252525]">Payment Method</p>
              <label className="flex items-start gap-3 p-3.5 bg-white border border-[#E5E5E5] rounded-lg cursor-pointer">
                <input
                  type="radio"
                  name="paymentMethod"
                  checked={paymentMethod === 'cod'}
                  onChange={() => setPaymentMethod('cod')}
                  className="mt-0.5 accent-[#252525]"
                />
                <div>
                  <span className="block text-sm font-medium text-[#252525]">Cash on Delivery</span>
                  <span className="block text-xs text-[#777777]">
                    Pay in cash or UPI directly upon doorstep arrival.
                  </span>
                </div>
              </label>

              <label className="flex items-start gap-3 p-3.5 bg-white border border-[#E5E5E5] rounded-lg cursor-pointer">
                <input
                  type="radio"
                  name="paymentMethod"
                  checked={paymentMethod === 'razorpay'}
                  onChange={() => setPaymentMethod('razorpay')}
                  className="mt-0.5 accent-[#252525]"
                />
                <div>
                  <span className="block text-sm font-medium text-[#252525]">
                    Online Payment (UPI / Card / Netbanking)
                  </span>
                  <span className="block text-xs text-[#777777]">
                    {razorpayConfigured
                      ? 'Pay securely via Razorpay Checkout (Card, Netbanking, or UPI).'
                      : 'Instant checkout via UPI, Card, or Netbanking with HMAC-SHA256 verification.'}
                  </span>
                </div>
              </label>
            </div>

            {/* Totals Breakdown */}
            <div className="pt-4 border-t border-[#E5E5E5] space-y-2.5 text-sm tabular-nums">
              <div className="flex justify-between text-[#777777]">
                <span>Item Subtotal</span>
                <span className="text-[#252525]">₹{cart.subtotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-[#777777]">
                <span>GST (5%)</span>
                <span className="text-[#252525]">₹{cart.tax.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-[#777777]">
                <span>Delivery Fee</span>
                <span className="text-[#252525]">₹{cart.deliveryFee.toFixed(2)}</span>
              </div>
              {discountAmount > 0 && (
                <div className="flex justify-between text-[#252525]">
                  <span>Coupon Discount</span>
                  <span>-₹{discountAmount.toFixed(2)}</span>
                </div>
              )}
              <div className="pt-3 border-t border-[#E5E5E5] flex justify-between text-base font-bold text-[#252525]">
                <span>Total Payable</span>
                <span>₹{finalTotal.toFixed(2)}</span>
              </div>
            </div>

            {!meetsMinOrder && cart.restaurant && (
              <p className="text-xs text-[#252525] bg-white border border-[#E5E5E5] rounded-lg p-3">
                Add ₹{(cart.restaurant.minOrderAmount - cart.subtotal).toFixed(0)} more to meet the minimum order
                of ₹{cart.restaurant.minOrderAmount}.
              </p>
            )}

            <Button
              type="submit"
              size="lg"
              loading={placingOrder}
              disabled={!meetsMinOrder}
              className="w-full"
            >
              Place Order · ₹{finalTotal.toFixed(2)}
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
}
