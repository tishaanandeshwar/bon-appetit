import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Check, ClipboardList, Star, RefreshCw } from 'lucide-react';
import { api, extractErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Button } from '../components/ui/Button';
import { Textarea } from '../components/ui/FormFields';
import { EmptyState } from '../components/ui/Feedback';
import { OnlinePaymentModal } from '../components/OnlinePaymentModal';
import type { Order } from '../types';

const TIMELINE_STEPS = [
  'Pending',
  'Confirmed',
  'Preparing',
  'Ready for Pickup',
  'Out for Delivery',
  'Delivered',
] as const;

export function OrderTrackingPage() {
  const { id } = useParams<{ id?: string }>();
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [orders, setOrders] = useState<Order[]>([]);
  const [activeOrder, setActiveOrder] = useState<Order | null>(null);
  const [hasReviewed, setHasReviewed] = useState(false);
  const [loading, setLoading] = useState(true);

  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);

  const fetchOrders = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    try {
      if (id) {
        const resp = await api.get(`/orders/${id}`);
        setActiveOrder(resp.data.data.order);
        setHasReviewed(Boolean(resp.data.data.hasReviewed));
      } else {
        const resp = await api.get('/orders');
        setOrders(resp.data.data.orders || []);
      }
    } catch {
      if (id) setActiveOrder(null);
      else setOrders([]);
    } finally {
      setLoading(false);
    }
  }, [user, id]);

  useEffect(() => {
    setLoading(true);
    void fetchOrders();
    const timer = setInterval(() => {
      void fetchOrders();
    }, 8000);
    return () => clearInterval(timer);
  }, [fetchOrders]);

  const handleCancelOrder = async (orderId: string) => {
    try {
      await api.post(`/orders/${orderId}/cancel`);
      showToast('Order cancelled', 'info');
      void fetchOrders();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to cancel order'), 'error');
    }
  };

  const handleReviewSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeOrder) return;
    setSubmittingReview(true);
    try {
      await api.post('/reviews', {
        orderId: activeOrder.id,
        rating,
        comment,
      });
      setHasReviewed(true);
      showToast('Thank you for reviewing your order', 'success');
    } catch (err) {
      showToast(extractErrorMessage(err, 'Could not submit review'), 'error');
    } finally {
      setSubmittingReview(false);
    }
  };

  if (!user) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16">
        <EmptyState
          icon={<ClipboardList className="w-5 h-5" />}
          title="Sign in to track your orders"
          description="View live kitchen status updates, delivery progress, and order receipts."
          actionLabel="Sign in"
          onAction={() => navigate('/login')}
        />
      </div>
    );
  }

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-12 space-y-4">
        <div className="h-10 w-64 bg-[#F5F5F5] rounded animate-pulse" />
        <div className="h-64 bg-[#F5F5F5] rounded-xl animate-pulse" />
      </div>
    );
  }

  // Single Order Tracking View
  if (id) {
    if (!activeOrder) {
      return (
        <div className="max-w-3xl mx-auto px-4 py-16">
          <EmptyState
            title="Order not found"
            description="We could not locate that order under your account."
            actionLabel="All Orders"
            onAction={() => navigate('/orders')}
          />
        </div>
      );
    }

    const isTerminalBad = activeOrder.orderStatus === 'Cancelled' || activeOrder.orderStatus === 'Rejected';
    const currentStepIdx = TIMELINE_STEPS.indexOf(
      activeOrder.orderStatus as (typeof TIMELINE_STEPS)[number]
    );

    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#E5E5E5]">
          <div>
            <Link to="/orders" className="text-xs text-[#777777] hover:text-[#252525]">
              &larr; Back to all orders
            </Link>
            <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#252525] font-mono">
              {activeOrder.orderNumber}
            </h1>
            <p className="mt-1 text-sm text-[#777777]">
              {activeOrder.restaurantName} · Placed {new Date(activeOrder.createdAt).toLocaleString()}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button variant="outline" size="sm" onClick={() => void fetchOrders()}>
              <RefreshCw className="w-3.5 h-3.5" /> Refresh
            </Button>
            {activeOrder.paymentMethod === 'razorpay' &&
              activeOrder.paymentStatus !== 'paid' &&
              !isTerminalBad && (
                <Button size="sm" onClick={() => setPaymentModalOpen(true)}>
                  {activeOrder.paymentStatus === 'failed'
                    ? 'Retry Online Payment'
                    : 'Complete Online Payment'}
                </Button>
              )}
            {['Pending', 'Confirmed'].includes(activeOrder.orderStatus) && (
              <Button variant="secondary" size="sm" onClick={() => handleCancelOrder(activeOrder.id)}>
                Cancel Order
              </Button>
            )}
          </div>
        </div>

        {/* Status Timeline */}
        <section className="bg-white border border-[#E5E5E5] rounded-xl p-6">
          <div className="flex items-center justify-between mb-6">
            <h2 className="font-display text-base font-semibold text-[#252525]">Order Progress</h2>
            <span className="text-sm font-semibold text-[#252525]">{activeOrder.orderStatus}</span>
          </div>

          {isTerminalBad ? (
            <div className="bg-[#F5F5F5] border border-[#E5E5E5] rounded-lg p-5">
              <p className="text-sm font-semibold text-[#252525]">Order {activeOrder.orderStatus}</p>
              {activeOrder.rejectionReason && (
                <p className="mt-1 text-sm text-[#777777]">Reason: {activeOrder.rejectionReason}</p>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-4">
              {TIMELINE_STEPS.map((step, index) => {
                const completed = index <= currentStepIdx;
                return (
                  <div key={step} className="flex flex-col items-start">
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold border ${
                        completed
                          ? 'bg-[#252525] text-white border-[#252525]'
                          : 'bg-[#F5F5F5] text-[#777777] border-[#E5E5E5]'
                      }`}
                    >
                      {completed ? <Check className="w-4 h-4" /> : index + 1}
                    </div>
                    <span
                      className={`mt-2 text-xs font-medium leading-snug ${
                        completed ? 'text-[#252525]' : 'text-[#777777]'
                      }`}
                    >
                      {step}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Order Receipt & Delivery Info */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
          <section className="md:col-span-7 bg-white border border-[#E5E5E5] rounded-xl p-6">
            <h3 className="font-display text-base font-semibold text-[#252525] mb-4">Items Ordered</h3>
            <div className="divide-y divide-[#E5E5E5]">
              {activeOrder.items.map((item, idx) => (
                <div key={idx} className="py-3 flex items-center justify-between text-sm tabular-nums">
                  <span className="text-[#252525]">
                    {item.quantity} × {item.name}
                  </span>
                  <span className="font-medium text-[#252525]">
                    ₹{(item.price * item.quantity).toFixed(2)}
                  </span>
                </div>
              ))}
            </div>
            <div className="mt-4 pt-4 border-t border-[#E5E5E5] space-y-2 text-sm tabular-nums">
              <div className="flex justify-between text-[#777777]">
                <span>Subtotal</span>
                <span>₹{activeOrder.subtotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-[#777777]">
                <span>GST (5%)</span>
                <span>₹{activeOrder.tax.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-[#777777]">
                <span>Delivery Fee</span>
                <span>₹{activeOrder.deliveryFee.toFixed(2)}</span>
              </div>
              {activeOrder.discount > 0 && (
                <div className="flex justify-between text-[#252525]">
                  <span>Discount ({activeOrder.couponCode})</span>
                  <span>-₹{activeOrder.discount.toFixed(2)}</span>
                </div>
              )}
              <div className="pt-2 border-t border-[#E5E5E5] flex justify-between font-bold text-[#252525]">
                <span>Total</span>
                <span>₹{activeOrder.totalAmount.toFixed(2)}</span>
              </div>
            </div>
          </section>

          <section className="md:col-span-5 space-y-6">
            <div className="bg-[#F5F5F5] border border-[#E5E5E5] rounded-xl p-6 space-y-3 text-sm">
              <h3 className="font-display text-base font-semibold text-[#252525]">Delivery &amp; Payment</h3>
              <div>
                <span className="block text-xs text-[#777777]">Deliver To</span>
                <p className="text-[#252525] font-medium">{activeOrder.deliveryAddress.addressLabel}</p>
                <p className="text-[#777777]">
                  {activeOrder.deliveryAddress.fullAddress}, {activeOrder.deliveryAddress.city}{' '}
                  {activeOrder.deliveryAddress.postalCode}
                </p>
              </div>
              <div>
                <span className="block text-xs text-[#777777]">Contact Phone</span>
                <p className="text-[#252525] tabular-nums">{activeOrder.contactPhone}</p>
              </div>
              <div>
                <span className="block text-xs text-[#777777]">Payment</span>
                <p className="text-[#252525] uppercase">
                  {activeOrder.paymentMethod} · {activeOrder.paymentStatus}
                </p>
                {activeOrder.transactionId && (
                  <p className="text-xs font-mono text-[#777777] mt-1">
                    Ref: {activeOrder.transactionId}
                  </p>
                )}
              </div>
              {activeOrder.paymentMethod === 'razorpay' &&
                activeOrder.paymentStatus !== 'paid' &&
                !isTerminalBad && (
                  <div className="pt-2">
                    <Button size="sm" className="w-full" onClick={() => setPaymentModalOpen(true)}>
                      {activeOrder.paymentStatus === 'failed'
                        ? 'Retry Online Payment'
                        : 'Pay Online Now'}
                    </Button>
                  </div>
                )}
            </div>

            {activeOrder.orderStatus === 'Delivered' && !hasReviewed && (
              <form
                onSubmit={handleReviewSubmit}
                className="bg-white border border-[#E5E5E5] rounded-xl p-6 space-y-4"
              >
                <h3 className="font-display text-base font-semibold text-[#252525]">Rate Your Meal</h3>
                <div className="flex items-center gap-2">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setRating(star)}
                      className="p-1 cursor-pointer"
                      aria-label={`Rate ${star} stars`}
                    >
                      <Star
                        className={`w-5 h-5 ${
                          star <= rating ? 'fill-[#252525] text-[#252525]' : 'text-[#D9D9D9]'
                        }`}
                      />
                    </button>
                  ))}
                </div>
                <Textarea
                  label="Review Comment"
                  rows={3}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Share how the food tasted and arrived..."
                  required
                />
                <Button type="submit" loading={submittingReview} className="w-full">
                  Submit Review
                </Button>
              </form>
            )}
          </section>
        </div>

        <OnlinePaymentModal
          open={paymentModalOpen}
          order={activeOrder}
          customerName={user.name}
          customerEmail={user.email}
          customerPhone={activeOrder.contactPhone}
          onClose={() => setPaymentModalOpen(false)}
          onSuccess={(txId) => {
            setPaymentModalOpen(false);
            showToast(`Payment verified (${txId})`, 'success');
            void fetchOrders();
          }}
        />
      </div>
    );
  }

  // Orders Directory View
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="pb-6 border-b border-[#E5E5E5] flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#252525]">Orders</h1>
          <p className="mt-1 text-sm text-[#777777]">Track active deliveries and view past receipts.</p>
        </div>
      </div>

      <div className="mt-8 space-y-4">
        {orders.length === 0 ? (
          <EmptyState
            icon={<ClipboardList className="w-5 h-5" />}
            title="No orders placed yet"
            description="Once you place an order, live status updates will appear here."
            actionLabel="Browse Kitchens"
            onAction={() => navigate('/restaurants')}
          />
        ) : (
          orders.map((order) => (
            <Link
              key={order.id}
              to={`/orders/${order.id}`}
              className="block bg-white border border-[#E5E5E5] rounded-xl p-5 hover:border-[#252525] transition-colors"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <span className="font-mono text-xs text-[#777777]">{order.orderNumber}</span>
                  <h3 className="text-base font-semibold text-[#252525]">{order.restaurantName}</h3>
                </div>
                <div className="text-left sm:text-right tabular-nums">
                  <span className="text-sm font-semibold text-[#252525]">₹{order.totalAmount.toFixed(2)}</span>
                  <p className="text-xs text-[#777777]">
                    {order.orderStatus} · {order.paymentMethod.toUpperCase()} ({order.paymentStatus})
                  </p>
                </div>
              </div>
              <p className="mt-2 text-xs text-[#777777]">
                {order.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}
              </p>
            </Link>
          ))
        )}
      </div>
    </div>
  );
}
