import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Trash2, Plus, Star } from 'lucide-react';
import { api, extractErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/FormFields';
import { Modal } from '../components/ui/Modal';
import type { Address, NotificationItem, Order, Review } from '../types';

export function CustomerDashboardPage() {
  const { user, refreshUser } = useAuth();
  const { showToast } = useToast();

  const [tab, setTab] = useState<'profile' | 'addresses' | 'orders' | 'reviews' | 'notifications'>('profile');
  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [savingProfile, setSavingProfile] = useState(false);

  const [addresses, setAddresses] = useState<Address[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [addressModalOpen, setAddressModalOpen] = useState(false);

  const [addrLabel, setAddrLabel] = useState('Home');
  const [addrFull, setAddrFull] = useState('');
  const [addrCity, setAddrCity] = useState('');
  const [addrState, setAddrState] = useState('');
  const [addrPostal, setAddrPostal] = useState('');

  const loadProfileData = async () => {
    try {
      const [profResp, ordResp, notifResp] = await Promise.all([
        api.get('/users/profile'),
        api.get('/users/orders'),
        api.get('/users/notifications'),
      ]);
      setAddresses(profResp.data.data.addresses || []);
      setReviews(profResp.data.data.reviews || []);
      setOrders(ordResp.data.data.orders || []);
      setNotifications(notifResp.data.data.notifications || []);
    } catch {
      // handled silently
    }
  };

  useEffect(() => {
    void loadProfileData();
  }, []);

  const handleProfileSave = async (e: FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await api.put('/users/profile', { name, phone });
      await refreshUser();
      showToast('Profile updated', 'success');
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to update profile'), 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAddAddress = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/users/addresses', {
        addressLabel: addrLabel,
        fullAddress: addrFull,
        city: addrCity,
        state: addrState,
        postalCode: addrPostal,
        isDefault: addresses.length === 0,
      });
      setAddressModalOpen(false);
      setAddrFull('');
      setAddrCity('');
      setAddrState('');
      setAddrPostal('');
      showToast('Address saved', 'success');
      void loadProfileData();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to save address'), 'error');
    }
  };

  const handleDeleteAddress = async (id: string) => {
    try {
      await api.delete(`/users/addresses/${id}`);
      showToast('Address removed', 'info');
      void loadProfileData();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to remove address'), 'error');
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="pb-6 border-b border-[#E5E5E5] flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#252525]">
            {user?.name}
          </h1>
          <p className="mt-1 text-sm text-[#777777]">
            {user?.email} · {user?.role} account
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#F5F5F5] rounded-lg overflow-x-auto">
          {(['profile', 'addresses', 'orders', 'reviews', 'notifications'] as const).map((t) => {
            const unread = t === 'notifications' ? notifications.filter((n) => !n.isRead).length : 0;
            return (
              <button
                key={t}
                type="button"
                onClick={() => setTab(t)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md capitalize whitespace-nowrap cursor-pointer ${
                  tab === t ? 'bg-white text-[#252525] shadow-sm' : 'text-[#777777] hover:text-[#252525]'
                }`}
              >
                {t}
                {unread > 0 ? ` (${unread})` : ''}
              </button>
            );
          })}
        </div>
      </div>

      <div className="pt-8">
        {tab === 'profile' && (
          <form
            onSubmit={handleProfileSave}
            className="max-w-lg bg-white border border-[#E5E5E5] rounded-xl p-6 space-y-4"
          >
            <h2 className="font-display text-lg font-semibold text-[#252525]">Account Settings</h2>
            <Input label="Full Name" value={name} onChange={(e) => setName(e.target.value)} required />
            <Input label="Email Address" value={user?.email || ''} disabled className="bg-[#F5F5F5]" />
            <Input label="Phone Number" value={phone} onChange={(e) => setPhone(e.target.value)} />
            <Button type="submit" loading={savingProfile}>
              Save Changes
            </Button>
          </form>
        )}

        {tab === 'addresses' && (
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-[#252525]">Saved Addresses</h2>
              <Button size="sm" onClick={() => setAddressModalOpen(true)}>
                <Plus className="w-4 h-4" /> Add Address
              </Button>
            </div>
            {addresses.length === 0 ? (
              <p className="text-sm text-[#777777]">No saved delivery addresses yet.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {addresses.map((addr) => (
                  <div
                    key={addr.id}
                    className="bg-white border border-[#E5E5E5] rounded-xl p-5 flex items-start justify-between gap-4"
                  >
                    <div>
                      <p className="text-sm font-semibold text-[#252525]">
                        {addr.addressLabel} {addr.isDefault ? '· Default' : ''}
                      </p>
                      <p className="mt-1 text-sm text-[#777777]">
                        {addr.fullAddress}, {addr.city}, {addr.state} {addr.postalCode}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteAddress(addr.id)}
                      className="p-1.5 text-[#777777] hover:text-[#252525] cursor-pointer"
                      aria-label="Delete address"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'orders' && (
          <div className="bg-white border border-[#E5E5E5] rounded-xl overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5E5E5] bg-[#F5F5F5] text-xs font-medium text-[#777777]">
                  <th className="px-4 py-3">Order ID</th>
                  <th className="px-4 py-3">Restaurant</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Payment</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E5E5] text-sm">
                {orders.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-[#777777]">
                      No orders found.
                    </td>
                  </tr>
                ) : (
                  orders.map((ord) => (
                    <tr key={ord.id} className="hover:bg-[#F5F5F5]/60">
                      <td className="px-4 py-3 font-mono text-xs">
                        <Link to={`/orders/${ord.id}`} className="underline text-[#252525]">
                          {ord.orderNumber}
                        </Link>
                      </td>
                      <td className="px-4 py-3 font-medium text-[#252525]">{ord.restaurantName}</td>
                      <td className="px-4 py-3 text-[#777777] tabular-nums">
                        {new Date(ord.createdAt).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3 text-xs uppercase text-[#777777]">
                        {ord.paymentMethod} · {ord.paymentStatus}
                      </td>
                      <td className="px-4 py-3 text-xs font-medium text-[#252525]">{ord.orderStatus}</td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums">
                        ₹{ord.totalAmount.toFixed(2)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'reviews' && (
          <div className="space-y-3">
            {reviews.length === 0 ? (
              <p className="text-sm text-[#777777]">You have not submitted any reviews yet.</p>
            ) : (
              reviews.map((rev) => (
                <div key={rev.id} className="bg-white border border-[#E5E5E5] rounded-xl p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-[#252525]">{rev.restaurantName}</span>
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-[#252525] tabular-nums">
                      <Star className="w-3.5 h-3.5 fill-[#252525]" /> {rev.rating}/5
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-[#777777]">{rev.comment}</p>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'notifications' && (
          <div className="space-y-3">
            {notifications.length === 0 ? (
              <p className="text-sm text-[#777777]">No notifications yet.</p>
            ) : (
              notifications.map((ntf) => (
                <div
                  key={ntf.id}
                  className={`border border-[#E5E5E5] rounded-xl p-5 flex items-start justify-between gap-4 ${
                    ntf.isRead ? 'bg-white' : 'bg-[#F5F5F5]'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-[#252525]">{ntf.title}</span>
                      <span className="text-[11px] uppercase text-[#777777]">{ntf.type}</span>
                    </div>
                    <p className="mt-1 text-sm text-[#777777]">{ntf.message}</p>
                    <p className="mt-1.5 text-xs text-[#777777] tabular-nums">
                      {new Date(ntf.createdAt).toLocaleString()}
                    </p>
                  </div>
                  {!ntf.isRead && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={async () => {
                        try {
                          await api.patch(`/users/notifications/${ntf.id}/read`);
                          setNotifications((prev) =>
                            prev.map((item) => (item.id === ntf.id ? { ...item, isRead: 1 } : item))
                          );
                        } catch {
                          // silent
                        }
                      }}
                    >
                      Mark Read
                    </Button>
                  )}
                </div>
              ))
            )}
          </div>
        )}
      </div>

      <Modal open={addressModalOpen} onClose={() => setAddressModalOpen(false)} title="Add Delivery Address">
        <form onSubmit={handleAddAddress} className="space-y-4">
          <Input label="Label" value={addrLabel} onChange={(e) => setAddrLabel(e.target.value)} required />
          <Input
            label="Full Address"
            value={addrFull}
            onChange={(e) => setAddrFull(e.target.value)}
            required
          />
          <div className="grid grid-cols-2 gap-3">
            <Input label="City" value={addrCity} onChange={(e) => setAddrCity(e.target.value)} required />
            <Input label="State" value={addrState} onChange={(e) => setAddrState(e.target.value)} required />
          </div>
          <Input
            label="Postal Code"
            value={addrPostal}
            onChange={(e) => setAddrPostal(e.target.value)}
            required
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setAddressModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Save Address</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
