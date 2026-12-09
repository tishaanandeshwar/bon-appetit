import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ShieldCheck, CreditCard, Smartphone, Building2, AlertCircle } from 'lucide-react';
import { api, extractErrorMessage } from '../services/api';
import { Modal } from './ui/Modal';
import { Button } from './ui/Button';
import { Input, Select } from './ui/FormFields';

interface PaymentOrderTarget {
  id: string;
  orderNumber: string;
  totalAmount: number;
}

interface OnlinePaymentModalProps {
  open: boolean;
  order: PaymentOrderTarget | null;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  onClose: () => void;
  onSuccess: (transactionId: string) => void;
}

interface PaymentSession {
  mode: 'razorpay_live' | 'test_gateway';
  razorpayOrderId: string;
  amount: number;
  currency: string;
  keyId: string | null;
  orderNumber: string;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
    };
  }
}

function loadRazorpayCheckoutScript(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);

  return new Promise((resolve) => {
    const existing = document.querySelector('script[src="https://checkout.razorpay.com/v1/checkout.js"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean(window.Razorpay)), { once: true });
      existing.addEventListener('error', () => resolve(false), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export function OnlinePaymentModal({
  open,
  order,
  customerName,
  customerEmail,
  customerPhone,
  onClose,
  onSuccess,
}: OnlinePaymentModalProps) {
  const [initializing, setInitializing] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [session, setSession] = useState<PaymentSession | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [channel, setChannel] = useState<'upi' | 'card' | 'netbanking'>('upi');
  const [upiId, setUpiId] = useState('diner@upi');
  const [cardNumber, setCardNumber] = useState('4242 4242 4242 4242');
  const [cardExpiry, setCardExpiry] = useState('12/28');
  const [cardCvv, setCardCvv] = useState('424');
  const [bankName, setBankName] = useState('HDFC Bank');

  const verifyPayment = useCallback(
    async (payload: {
      orderId: string;
      razorpayOrderId: string;
      razorpayPaymentId: string;
      razorpaySignature: string;
    }) => {
      const verifyResp = await api.post('/payments/verify', payload);
      const txId = String(verifyResp.data.data?.transactionId || payload.razorpayPaymentId);
      onSuccess(txId);
    },
    [onSuccess]
  );

  const launchLiveRazorpay = useCallback(
    async (sess: PaymentSession, orderId: string) => {
      const loaded = await loadRazorpayCheckoutScript();
      if (!loaded || !window.Razorpay || !sess.keyId) {
        setErrorMsg('Unable to load Razorpay Checkout script. Please try again.');
        return;
      }

      const rzp = new window.Razorpay({
        key: sess.keyId,
        amount: sess.amount,
        currency: sess.currency,
        name: 'Bon Appétit',
        description: `Payment for ${sess.orderNumber}`,
        order_id: sess.razorpayOrderId,
        prefill: {
          name: customerName || '',
          email: customerEmail || '',
          contact: customerPhone || '',
        },
        theme: { color: '#333333' },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          setProcessing(true);
          setErrorMsg(null);
          try {
            await verifyPayment({
              orderId,
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature,
            });
          } catch (err) {
            setErrorMsg(extractErrorMessage(err, 'Payment signature verification failed'));
          } finally {
            setProcessing(false);
          }
        },
        modal: {
          ondismiss: () => {
            setErrorMsg('Payment window closed before completion. You can retry below.');
          },
        },
      });
      rzp.open();
    },
    [customerEmail, customerName, customerPhone, verifyPayment]
  );

  const initializeSession = useCallback(async () => {
    if (!order) return;
    setInitializing(true);
    setErrorMsg(null);
    setSession(null);
    try {
      const resp = await api.post('/payments/create-order', { orderId: order.id });
      const sess: PaymentSession = resp.data.data;
      setSession(sess);
      if (sess.mode === 'razorpay_live') {
        await launchLiveRazorpay(sess, order.id);
      }
    } catch (err) {
      setErrorMsg(extractErrorMessage(err, 'Unable to initialize payment gateway'));
    } finally {
      setInitializing(false);
    }
  }, [order, launchLiveRazorpay]);

  useEffect(() => {
    if (open && order) {
      void initializeSession();
    } else {
      setSession(null);
      setErrorMsg(null);
      setProcessing(false);
    }
  }, [open, order, initializeSession]);

  const handleTestAuthorize = async (e: FormEvent) => {
    e.preventDefault();
    if (!order || !session) return;
    setProcessing(true);
    setErrorMsg(null);
    try {
      const authResp = await api.post('/payments/test-authorize', {
        orderId: order.id,
        razorpayOrderId: session.razorpayOrderId,
        channel,
        details: {
          upiId: upiId.trim(),
          cardNumber: cardNumber.trim(),
          cardExpiry: cardExpiry.trim(),
          cardCvv: cardCvv.trim(),
          bankName,
        },
        outcome: 'success',
      });

      const { razorpayOrderId, razorpayPaymentId, razorpaySignature } = authResp.data.data;
      await verifyPayment({
        orderId: order.id,
        razorpayOrderId,
        razorpayPaymentId,
        razorpaySignature,
      });
    } catch (err) {
      setErrorMsg(extractErrorMessage(err, 'Unable to authorize payment'));
    } finally {
      setProcessing(false);
    }
  };

  const handleSimulateDecline = async () => {
    if (!order || !session) return;
    setProcessing(true);
    setErrorMsg(null);
    try {
      await api.post('/payments/test-authorize', {
        orderId: order.id,
        razorpayOrderId: session.razorpayOrderId,
        channel,
        outcome: 'fail',
      });
    } catch (err) {
      setErrorMsg(extractErrorMessage(err, 'Payment declined by bank simulation'));
    } finally {
      setProcessing(false);
    }
  };

  if (!order) return null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Bon Appétit Checkout · ${order.orderNumber}`}
      maxWidthClass="max-w-md"
    >
      <div className="space-y-5">
        {/* Amount Header */}
        <div className="bg-[#F5F5F5] border border-[#E5E5E5] rounded-lg p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-[#777777]">Payable Amount</p>
            <p className="text-xl font-bold text-[#252525] font-mono tabular-nums">
              ₹{order.totalAmount.toFixed(2)}
            </p>
          </div>
          <div className="inline-flex items-center gap-1.5 text-xs text-[#777777]">
            <ShieldCheck className="w-4 h-4 text-[#252525]" />
            <span>HMAC Verified</span>
          </div>
        </div>

        {errorMsg && (
          <div className="bg-[#F5F5F5] border border-[#252525] rounded-lg p-3.5 flex items-start gap-2.5 text-xs text-[#252525]">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <div className="space-y-1.5">
              <p className="font-medium leading-relaxed">{errorMsg}</p>
              <button
                type="button"
                onClick={() => void initializeSession()}
                className="underline font-semibold cursor-pointer"
              >
                Re-initialize payment session
              </button>
            </div>
          </div>
        )}

        {initializing ? (
          <div className="py-10 text-center space-y-2">
            <div className="w-8 h-8 border-2 border-[#252525] border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-xs text-[#777777]">Connecting to secure payment gateway...</p>
          </div>
        ) : session?.mode === 'razorpay_live' ? (
          <div className="space-y-4">
            <p className="text-sm text-[#777777]">
              Razorpay Checkout is ready for order <span className="font-mono text-[#252525]">{session.orderNumber}</span>.
            </p>
            <div className="flex items-center justify-end gap-2">
              <Button type="button" variant="secondary" onClick={onClose}>
                Pay Later
              </Button>
              <Button
                type="button"
                loading={processing}
                onClick={() => void launchLiveRazorpay(session, order.id)}
              >
                Open Razorpay Checkout
              </Button>
            </div>
          </div>
        ) : session?.mode === 'test_gateway' ? (
          <form onSubmit={handleTestAuthorize} className="space-y-4">
            <p className="text-xs text-[#777777]">
              Test Gateway Mode — authorizes via server HMAC-SHA256 verification.
            </p>

            {/* Channel Tabs */}
            <div className="grid grid-cols-3 gap-1 p-1 bg-[#F5F5F5] rounded-lg">
              {(
                [
                  ['upi', 'UPI', Smartphone],
                  ['card', 'Card', CreditCard],
                  ['netbanking', 'Netbanking', Building2],
                ] as const
              ).map(([key, label, Icon]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setChannel(key)}
                  className={`py-2 px-2 text-xs font-medium rounded-md inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                    channel === key ? 'bg-white text-[#252525] shadow-sm' : 'text-[#777777] hover:text-[#252525]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            {channel === 'upi' && (
              <Input
                label="UPI ID"
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                placeholder="name@upi"
                required
              />
            )}

            {channel === 'card' && (
              <div className="space-y-3">
                <Input
                  label="Card Number"
                  value={cardNumber}
                  onChange={(e) => setCardNumber(e.target.value)}
                  placeholder="4242 4242 4242 4242"
                  required
                />
                <div className="grid grid-cols-2 gap-3">
                  <Input
                    label="Expiry (MM/YY)"
                    value={cardExpiry}
                    onChange={(e) => setCardExpiry(e.target.value)}
                    placeholder="12/28"
                    required
                  />
                  <Input
                    label="CVV"
                    type="password"
                    value={cardCvv}
                    onChange={(e) => setCardCvv(e.target.value)}
                    placeholder="424"
                    required
                  />
                </div>
              </div>
            )}

            {channel === 'netbanking' && (
              <Select
                label="Select Bank"
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
              >
                <option value="HDFC Bank">HDFC Bank</option>
                <option value="ICICI Bank">ICICI Bank</option>
                <option value="State Bank of India">State Bank of India</option>
                <option value="Axis Bank">Axis Bank</option>
                <option value="Kotak Mahindra Bank">Kotak Mahindra Bank</option>
              </Select>
            )}

            <div className="space-y-2 pt-2">
              <Button type="submit" loading={processing} className="w-full">
                Authorize &amp; Pay ₹{order.totalAmount.toFixed(2)}
              </Button>
              <div className="flex items-center justify-between gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={processing}
                  onClick={handleSimulateDecline}
                  className="flex-1"
                >
                  Simulate Decline
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={processing}
                  onClick={onClose}
                  className="flex-1"
                >
                  Pay Later
                </Button>
              </div>
            </div>
          </form>
        ) : (
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={onClose}>
              Close
            </Button>
            <Button type="button" onClick={() => void initializeSession()}>
              Retry Gateway
            </Button>
          </div>
        )}
      </div>
    </Modal>
  );
}
