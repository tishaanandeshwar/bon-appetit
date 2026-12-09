import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { Download, Edit2, Plus, Trash2 } from 'lucide-react';
import { api, extractErrorMessage } from '../services/api';
import { useToast } from '../context/ToastContext';
import { Button } from '../components/ui/Button';
import { Input, Select } from '../components/ui/FormFields';
import { Modal } from '../components/ui/Modal';
import type { Category, Coupon, Order, Restaurant, Review, User } from '../types';

interface AdminDashboardData {
  stats: {
    totalCustomers: number;
    totalOwners: number;
    totalRestaurants: number;
    pendingApprovals: number;
    totalOrders: number;
    completedOrders: number;
    cancelledOrders: number;
    totalRevenue: number;
  };
  charts: {
    dailySeries: Array<{ date: string; revenue: number; orders: number }>;
    restaurantPerformance: Array<{ name: string; revenue: number; orders: number }>;
    paymentBreakdown: Array<{ method: string; count: number; amount: number }>;
  };
}

interface PaymentRecord {
  id: string;
  orderNumber: string;
  orderStatus: string;
  customerName: string;
  restaurantName: string;
  provider: string;
  transactionId: string | null;
  amount: number;
  paymentMethod: string;
  paymentStatus: string;
  createdAt: string;
}

export function AdminDashboardPage() {
  const { showToast } = useToast();

  const [tab, setTab] = useState<
    'overview' | 'restaurants' | 'users' | 'orders' | 'payments' | 'categories' | 'coupons' | 'reviews'
  >('overview');

  const [dashboard, setDashboard] = useState<AdminDashboardData | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState('all');

  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [restStatusFilter, setRestStatusFilter] = useState('all');

  const [orders, setOrders] = useState<Order[]>([]);
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState('all');

  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);

  // Category modal
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');

  // Order detail modal
  const [detailOrder, setDetailOrder] = useState<Order | null>(null);

  // Coupon modal
  const [couponModalOpen, setCouponModalOpen] = useState(false);
  const [couponForm, setCouponForm] = useState({
    code: '',
    discountType: 'percent',
    discountValue: '15',
    minimumOrderAmount: '300',
    maximumDiscount: '150',
    usageLimit: '100',
  });

  const loadAll = useCallback(async () => {
    try {
      const [dashResp, userResp, restResp, ordResp, payResp, catResp, coupResp, revResp] =
        await Promise.all([
          api.get('/admin/dashboard'),
          api.get('/admin/users', { params: { search: userSearch || undefined, role: userRoleFilter } }),
          api.get('/admin/restaurants', { params: { status: restStatusFilter } }),
          api.get('/admin/orders', { params: { search: orderSearch || undefined, status: orderStatusFilter } }),
          api.get('/admin/payments'),
          api.get('/categories'),
          api.get('/coupons', { params: { includeInactive: '1' } }),
          api.get('/admin/reviews'),
        ]);
      setDashboard(dashResp.data.data);
      setUsers(userResp.data.data.users || []);
      setRestaurants(restResp.data.data.restaurants || []);
      setOrders(ordResp.data.data.orders || []);
      setPayments(payResp.data.data.payments || []);
      setCategories(catResp.data.data.categories || []);
      setCoupons(coupResp.data.data.coupons || []);
      setReviews(revResp.data.data.reviews || []);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to load admin metrics'), 'error');
    }
  }, [userSearch, userRoleFilter, restStatusFilter, orderSearch, orderStatusFilter, showToast]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleToggleUser = async (u: User) => {
    try {
      await api.patch(`/admin/users/${u.id}/status`, { isActive: !u.isActive });
      showToast(`${u.name} ${!u.isActive ? 'activated' : 'deactivated'}`, 'info');
      void loadAll();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to update user'), 'error');
    }
  };

  const handleRestaurantApproval = async (
    id: string,
    approvalStatus: 'approved' | 'rejected' | 'suspended'
  ) => {
    try {
      await api.patch(`/admin/restaurants/${id}/approval`, { approvalStatus });
      showToast(`Restaurant marked ${approvalStatus}`, 'success');
      void loadAll();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to update restaurant approval'), 'error');
    }
  };

  const openCreateCategory = () => {
    setEditingCategory(null);
    setCatName('');
    setCatDesc('');
    setCatModalOpen(true);
  };

  const openEditCategory = (cat: Category) => {
    setEditingCategory(cat);
    setCatName(cat.name);
    setCatDesc(cat.description);
    setCatModalOpen(true);
  };

  const handleSaveCategory = async (e: FormEvent) => {
    e.preventDefault();
    try {
      if (editingCategory) {
        await api.put(`/categories/${editingCategory.id}`, { name: catName, description: catDesc });
        showToast('Category updated', 'success');
      } else {
        await api.post('/categories', { name: catName, description: catDesc });
        showToast('Category created', 'success');
      }
      setCatModalOpen(false);
      setEditingCategory(null);
      setCatName('');
      setCatDesc('');
      void loadAll();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to save category'), 'error');
    }
  };

  const handleDeleteCategory = async (id: string) => {
    try {
      await api.delete(`/categories/${id}`);
      showToast('Category deleted', 'info');
      void loadAll();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to delete category'), 'error');
    }
  };

  const handleCreateCoupon = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/coupons', couponForm);
      setCouponModalOpen(false);
      setCouponForm({
        code: '',
        discountType: 'percent',
        discountValue: '15',
        minimumOrderAmount: '300',
        maximumDiscount: '150',
        usageLimit: '100',
      });
      showToast('Coupon created', 'success');
      void loadAll();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to create coupon'), 'error');
    }
  };

  const handleToggleCoupon = async (c: Coupon) => {
    try {
      await api.patch(`/coupons/${c.id}`, { isActive: !c.isActive });
      showToast(`Coupon ${c.code} ${!c.isActive ? 'activated' : 'paused'}`, 'info');
      void loadAll();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to update coupon'), 'error');
    }
  };

  const handleDeleteCoupon = async (id: string) => {
    try {
      await api.delete(`/coupons/${id}`);
      showToast('Coupon removed', 'info');
      void loadAll();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to delete coupon'), 'error');
    }
  };

  const handleModerateReview = async (rev: Review) => {
    try {
      await api.patch(`/admin/reviews/${rev.id}`, {
        isHidden: !rev.isHidden,
        complaintNote: !rev.isHidden ? 'Hidden by administrator moderation' : null,
      });
      showToast(`Review ${!rev.isHidden ? 'hidden' : 'restored'}`, 'info');
      void loadAll();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to moderate review'), 'error');
    }
  };

  const handleExportCsv = async () => {
    try {
      const resp = await api.get('/admin/reports', {
        params: { format: 'csv' },
        responseType: 'blob',
      });
      const blob = new Blob([resp.data], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'bon-appetit-orders-report.csv';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      showToast('CSV report exported', 'success');
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to export report'), 'error');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="pb-6 border-b border-[#E5E5E5] flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#252525]">
            Platform Administration
          </h1>
          <p className="mt-1 text-sm text-[#777777]">
            System-wide operations, restaurant approvals, user governance, and revenue analytics.
          </p>
        </div>

        <Button variant="outline" size="sm" onClick={handleExportCsv}>
          <Download className="w-4 h-4" /> Export CSV Report
        </Button>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-1 p-1 bg-[#F5F5F5] rounded-lg overflow-x-auto">
        {(
          [
            ['overview', 'Analytics'],
            ['restaurants', 'Restaurants'],
            ['users', 'Users'],
            ['orders', 'Orders'],
            ['payments', 'Payments'],
            ['categories', 'Categories'],
            ['coupons', 'Coupons'],
            ['reviews', 'Reviews'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
              tab === key ? 'bg-white text-[#252525] shadow-sm' : 'text-[#777777] hover:text-[#252525]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'overview' && dashboard && (
        <div className="space-y-8">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 tabular-nums">
            {[
              ['Customers', String(dashboard.stats.totalCustomers)],
              ['Kitchen Owners', String(dashboard.stats.totalOwners)],
              ['Total Restaurants', String(dashboard.stats.totalRestaurants)],
              ['Pending Approvals', String(dashboard.stats.pendingApprovals)],
              ['Total Orders', String(dashboard.stats.totalOrders)],
              ['Completed Orders', String(dashboard.stats.completedOrders)],
              ['Cancelled / Rejected', String(dashboard.stats.cancelledOrders)],
              ['Platform Revenue', `₹${dashboard.stats.totalRevenue.toFixed(0)}`],
            ].map(([label, val]) => (
              <div key={label} className="bg-white border border-[#E5E5E5] rounded-xl p-5">
                <span className="block text-xs text-[#777777]">{label}</span>
                <span className="mt-1.5 block text-2xl font-bold text-[#252525] font-mono">{val}</span>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-6 bg-white border border-[#E5E5E5] rounded-xl p-6">
              <h2 className="font-display text-base font-semibold text-[#252525] mb-4">
                Daily Revenue Trend
              </h2>
              {dashboard.charts.dailySeries.length === 0 ? (
                <p className="text-sm text-[#777777] py-12 text-center">No order revenue recorded yet.</p>
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={dashboard.charts.dailySeries}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E5E5" />
                      <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#777777' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#777777' }} />
                      <Tooltip />
                      <Area
                        type="monotone"
                        dataKey="revenue"
                        stroke="#252525"
                        fill="#D9D9D9"
                        strokeWidth={2}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="lg:col-span-6 bg-white border border-[#E5E5E5] rounded-xl p-6">
              <h2 className="font-display text-base font-semibold text-[#252525] mb-4">
                Restaurant Revenue Performance
              </h2>
              {dashboard.charts.restaurantPerformance.length === 0 ? (
                <p className="text-sm text-[#777777] py-12 text-center">No restaurant order sales yet.</p>
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={dashboard.charts.restaurantPerformance}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E5E5" />
                      <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#777777' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#777777' }} />
                      <Tooltip />
                      <Bar dataKey="revenue" fill="#333333" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'restaurants' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-[#252525]">Restaurant Governance</h2>
            <div className="w-48">
              <Select
                value={restStatusFilter}
                onChange={(e) => setRestStatusFilter(e.target.value)}
              >
                <option value="all">All Statuses</option>
                <option value="pending">Pending Approval</option>
                <option value="approved">Approved</option>
                <option value="suspended">Suspended</option>
                <option value="rejected">Rejected</option>
              </Select>
            </div>
          </div>

          <div className="bg-white border border-[#E5E5E5] rounded-xl overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5E5E5] bg-[#F5F5F5] text-xs font-medium text-[#777777]">
                  <th className="px-4 py-3">Restaurant</th>
                  <th className="px-4 py-3">Owner</th>
                  <th className="px-4 py-3">City</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E5E5] text-sm">
                {restaurants.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3 font-medium text-[#252525]">{r.name}</td>
                    <td className="px-4 py-3 text-xs text-[#777777]">
                      {r.ownerName} ({r.ownerEmail})
                    </td>
                    <td className="px-4 py-3 text-[#777777]">{r.city}</td>
                    <td className="px-4 py-3 text-xs font-semibold uppercase text-[#252525]">
                      {r.approvalStatus}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                      {r.approvalStatus !== 'approved' && (
                        <Button size="sm" onClick={() => handleRestaurantApproval(r.id, 'approved')}>
                          Approve
                        </Button>
                      )}
                      {r.approvalStatus === 'pending' && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleRestaurantApproval(r.id, 'rejected')}
                        >
                          Reject
                        </Button>
                      )}
                      {r.approvalStatus === 'approved' && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => handleRestaurantApproval(r.id, 'suspended')}
                        >
                          Suspend
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'users' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3 justify-between">
            <Input
              placeholder="Search user name or email..."
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              className="sm:w-72"
            />
            <div className="w-44">
              <Select value={userRoleFilter} onChange={(e) => setUserRoleFilter(e.target.value)}>
                <option value="all">All Roles</option>
                <option value="customer">Customer</option>
                <option value="owner">Restaurant Owner</option>
                <option value="admin">Administrator</option>
              </Select>
            </div>
          </div>

          <div className="bg-white border border-[#E5E5E5] rounded-xl overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5E5E5] bg-[#F5F5F5] text-xs font-medium text-[#777777]">
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Account</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E5E5] text-sm">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="px-4 py-3 font-medium text-[#252525]">{u.name}</td>
                    <td className="px-4 py-3 text-[#777777]">{u.email}</td>
                    <td className="px-4 py-3 text-xs uppercase font-medium text-[#252525]">{u.role}</td>
                    <td className="px-4 py-3 text-xs text-[#777777]">
                      {u.isActive ? 'Active' : 'Deactivated'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {u.role !== 'admin' && (
                        <Button size="sm" variant="outline" onClick={() => handleToggleUser(u)}>
                          {u.isActive ? 'Deactivate' : 'Activate'}
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'orders' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3 justify-between">
            <Input
              placeholder="Search order number, customer, restaurant..."
              value={orderSearch}
              onChange={(e) => setOrderSearch(e.target.value)}
              className="sm:w-80"
            />
            <div className="w-52">
              <Select value={orderStatusFilter} onChange={(e) => setOrderStatusFilter(e.target.value)}>
                <option value="all">All Statuses</option>
                <option value="Pending">Pending</option>
                <option value="Confirmed">Confirmed</option>
                <option value="Preparing">Preparing</option>
                <option value="Out for Delivery">Out for Delivery</option>
                <option value="Delivered">Delivered</option>
                <option value="Cancelled">Cancelled</option>
                <option value="Rejected">Rejected</option>
              </Select>
            </div>
          </div>

          <div className="bg-white border border-[#E5E5E5] rounded-xl overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5E5E5] bg-[#F5F5F5] text-xs font-medium text-[#777777]">
                  <th className="px-4 py-3">Order ID</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Restaurant</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Payment</th>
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
                  orders.map((o) => (
                    <tr
                      key={o.id}
                      onClick={() => setDetailOrder(o)}
                      className="hover:bg-[#F5F5F5]/60 cursor-pointer"
                    >
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-[#252525] underline">
                        {o.orderNumber}
                      </td>
                      <td className="px-4 py-3 text-[#252525]">{o.customerName}</td>
                      <td className="px-4 py-3 text-[#777777]">{o.restaurantName}</td>
                      <td className="px-4 py-3 text-xs font-medium text-[#252525]">{o.orderStatus}</td>
                      <td className="px-4 py-3 text-xs uppercase text-[#777777]">
                        {o.paymentMethod} · {o.paymentStatus}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums">
                        ₹{o.totalAmount.toFixed(2)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'payments' && (
        <div className="bg-white border border-[#E5E5E5] rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E5E5E5] bg-[#F5F5F5] text-xs font-medium text-[#777777]">
                <th className="px-4 py-3">Order ID</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Provider</th>
                <th className="px-4 py-3">Transaction Ref</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E5E5] text-sm">
              {payments.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-[#777777]">
                    No payment transactions recorded yet.
                  </td>
                </tr>
              ) : (
                payments.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3 font-mono text-xs">{p.orderNumber}</td>
                    <td className="px-4 py-3">{p.customerName}</td>
                    <td className="px-4 py-3 uppercase text-xs">{p.provider}</td>
                    <td className="px-4 py-3 font-mono text-xs text-[#777777]">
                      {p.transactionId || 'Pending'}
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold uppercase">{p.paymentStatus}</td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums">
                      ₹{p.amount.toFixed(2)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'categories' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <h2 className="font-display text-lg font-semibold text-[#252525]">Food Categories</h2>
            <Button size="sm" onClick={openCreateCategory}>
              <Plus className="w-4 h-4" /> Add Category
            </Button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {categories.map((cat) => (
              <div
                key={cat.id}
                className="bg-white border border-[#E5E5E5] rounded-xl p-5 flex items-start justify-between gap-4"
              >
                <div>
                  <h3 className="text-sm font-semibold text-[#252525]">{cat.name}</h3>
                  <p className="mt-1 text-xs text-[#777777]">{cat.description}</p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEditCategory(cat)}
                    className="p-1.5 text-[#777777] hover:text-[#252525] cursor-pointer"
                    aria-label={`Edit ${cat.name}`}
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteCategory(cat.id)}
                    className="p-1.5 text-[#777777] hover:text-[#252525] cursor-pointer"
                    aria-label={`Delete ${cat.name}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'coupons' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <h2 className="font-display text-lg font-semibold text-[#252525]">Promo Coupons</h2>
            <Button size="sm" onClick={() => setCouponModalOpen(true)}>
              <Plus className="w-4 h-4" /> Create Coupon
            </Button>
          </div>

          <div className="bg-white border border-[#E5E5E5] rounded-xl overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5E5E5] bg-[#F5F5F5] text-xs font-medium text-[#777777]">
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Discount</th>
                  <th className="px-4 py-3">Min Order</th>
                  <th className="px-4 py-3">Usage</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E5E5] text-sm tabular-nums">
                {coupons.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-3 font-mono font-semibold text-[#252525]">{c.code}</td>
                    <td className="px-4 py-3">
                      {c.discountType === 'percent' ? `${c.discountValue}%` : `₹${c.discountValue}`}
                    </td>
                    <td className="px-4 py-3">₹{c.minimumOrderAmount}</td>
                    <td className="px-4 py-3 text-xs text-[#777777]">
                      {c.usedCount} / {c.usageLimit}
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-[#252525]">
                      {c.isActive ? 'Active' : 'Paused'}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                      <Button size="sm" variant="outline" onClick={() => handleToggleCoupon(c)}>
                        {c.isActive ? 'Pause' : 'Activate'}
                      </Button>
                      <button
                        type="button"
                        onClick={() => handleDeleteCoupon(c.id)}
                        className="p-1.5 text-[#777777] hover:text-[#252525] cursor-pointer align-middle"
                        aria-label={`Delete coupon ${c.code}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'reviews' && (
        <div className="space-y-3">
          {reviews.map((rv) => (
            <div
              key={rv.id}
              className="bg-white border border-[#E5E5E5] rounded-xl p-5 flex items-start justify-between gap-4"
            >
              <div>
                <p className="text-xs text-[#777777]">
                  <span className="font-semibold text-[#252525]">{rv.customerName}</span> on{' '}
                  <span className="font-semibold text-[#252525]">{rv.restaurantName}</span> · {rv.rating}/5
                  {rv.isHidden ? ' · Hidden' : ''}
                </p>
                <p className="mt-1.5 text-sm text-[#252525]">{rv.comment}</p>
              </div>
              <Button size="sm" variant="outline" onClick={() => handleModerateReview(rv)}>
                {rv.isHidden ? 'Restore' : 'Hide'}
              </Button>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={catModalOpen}
        onClose={() => setCatModalOpen(false)}
        title={editingCategory ? 'Edit Category' : 'Create Category'}
      >
        <form onSubmit={handleSaveCategory} className="space-y-4">
          <Input label="Category Name" value={catName} onChange={(e) => setCatName(e.target.value)} required />
          <Input
            label="Description"
            value={catDesc}
            onChange={(e) => setCatDesc(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setCatModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">{editingCategory ? 'Save Changes' : 'Create'}</Button>
          </div>
        </form>
      </Modal>

      <Modal open={couponModalOpen} onClose={() => setCouponModalOpen(false)} title="Create Promo Coupon">
        <form onSubmit={handleCreateCoupon} className="space-y-4">
          <Input
            label="Coupon Code"
            value={couponForm.code}
            onChange={(e) => setCouponForm({ ...couponForm, code: e.target.value.toUpperCase() })}
            placeholder="SAVE25"
            required
          />
          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Discount Type"
              value={couponForm.discountType}
              onChange={(e) => setCouponForm({ ...couponForm, discountType: e.target.value })}
            >
              <option value="percent">Percentage (%)</option>
              <option value="flat">Flat Amount (₹)</option>
            </Select>
            <Input
              label="Discount Value"
              type="number"
              value={couponForm.discountValue}
              onChange={(e) => setCouponForm({ ...couponForm, discountValue: e.target.value })}
              required
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Input
              label="Min Order (₹)"
              type="number"
              value={couponForm.minimumOrderAmount}
              onChange={(e) => setCouponForm({ ...couponForm, minimumOrderAmount: e.target.value })}
            />
            <Input
              label="Max Discount (₹)"
              type="number"
              value={couponForm.maximumDiscount}
              onChange={(e) => setCouponForm({ ...couponForm, maximumDiscount: e.target.value })}
            />
            <Input
              label="Usage Limit"
              type="number"
              value={couponForm.usageLimit}
              onChange={(e) => setCouponForm({ ...couponForm, usageLimit: e.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setCouponModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Create Coupon</Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(detailOrder)}
        onClose={() => setDetailOrder(null)}
        title={`Order Audit · ${detailOrder?.orderNumber || ''}`}
      >
        {detailOrder && (
          <div className="space-y-4 text-sm">
            <div className="bg-[#F5F5F5] border border-[#E5E5E5] rounded-lg p-4 space-y-1">
              <p className="font-semibold text-[#252525]">
                {detailOrder.customerName} · {detailOrder.restaurantName}
              </p>
              <p className="text-xs text-[#777777]">{detailOrder.contactPhone}</p>
              <p className="text-xs text-[#777777]">
                {detailOrder.deliveryAddress.fullAddress}, {detailOrder.deliveryAddress.city}{' '}
                {detailOrder.deliveryAddress.postalCode}
              </p>
              <p className="text-xs font-medium text-[#252525] pt-1">
                Status: {detailOrder.orderStatus} · Payment: {detailOrder.paymentMethod.toUpperCase()} (
                {detailOrder.paymentStatus})
              </p>
            </div>
            <div className="divide-y divide-[#E5E5E5]">
              {detailOrder.items.map((item, idx) => (
                <div key={idx} className="py-2 flex justify-between tabular-nums">
                  <span>
                    {item.quantity} × {item.name}
                  </span>
                  <span>₹{(item.price * item.quantity).toFixed(2)}</span>
                </div>
              ))}
            </div>
            <div className="pt-2 border-t border-[#E5E5E5] flex justify-between font-bold tabular-nums">
              <span>Total Payable</span>
              <span>₹{detailOrder.totalAmount.toFixed(2)}</span>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
