import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { Plus, Trash2, Edit2, Store, Upload } from 'lucide-react';
import { api, extractErrorMessage } from '../services/api';
import { useToast } from '../context/ToastContext';
import { Button } from '../components/ui/Button';
import { Input, Select, Textarea } from '../components/ui/FormFields';
import { Modal } from '../components/ui/Modal';
import { SafeImage } from '../components/ui/SafeImage';
import { EmptyState } from '../components/ui/Feedback';
import type { Category, MenuItem, Order, Restaurant } from '../types';

interface OwnerAnalytics {
  totalOrders: number;
  pendingOrders: number;
  completedOrders: number;
  totalRevenue: number;
  averageOrderValue: number;
  dailyRevenue: Array<{ date: string; revenue: number; orders: number }>;
  popularDishes: Array<{ name: string; count: number; revenue: number }>;
  statusDistribution: Array<{ status: string; count: number }>;
}

const NEXT_OWNER_STATUS: Record<string, { label: string; next: string } | undefined> = {
  Pending: { label: 'Accept Order', next: 'Confirmed' },
  Confirmed: { label: 'Start Preparing', next: 'Preparing' },
  Preparing: { label: 'Ready for Pickup', next: 'Ready for Pickup' },
  'Ready for Pickup': { label: 'Out for Delivery', next: 'Out for Delivery' },
  'Out for Delivery': { label: 'Mark Delivered', next: 'Delivered' },
};

export function OwnerDashboardPage() {
  const { showToast } = useToast();

  const [tab, setTab] = useState<'overview' | 'orders' | 'menu' | 'restaurants'>('overview');
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [selectedRestaurantId, setSelectedRestaurantId] = useState<string>('');
  const [analytics, setAnalytics] = useState<OwnerAnalytics | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);

  // Restaurant Modal
  const [restModalOpen, setRestModalOpen] = useState(false);
  const [editingRest, setEditingRest] = useState<Restaurant | null>(null);
  const [restForm, setRestForm] = useState({
    name: '',
    description: '',
    address: '',
    city: '',
    contactNumber: '',
    cuisines: '',
    openingHours: '10:00 AM - 11:00 PM',
    deliveryFee: '30',
    deliveryTimeMinutes: '30',
    minOrderAmount: '149',
    priceForTwo: '600',
    coverImage: '/src/assets/images/restaurant_nordic_kitchen_1796727906547.jpg',
  });

  // Dish Modal
  const [dishModalOpen, setDishModalOpen] = useState(false);
  const [editingDish, setEditingDish] = useState<MenuItem | null>(null);
  const [dishForm, setDishForm] = useState({
    name: '',
    description: '',
    categoryId: '',
    price: '',
    foodType: 'veg',
    preparationTime: '20',
    isPopular: false,
    image: '/src/assets/images/hero_foodiehub_dining_1796727904953.jpg',
  });

  // Reject Modal
  const [rejectOrder, setRejectOrder] = useState<Order | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  // Order Details Modal
  const [detailOrder, setDetailOrder] = useState<Order | null>(null);

  // Category Modal
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');

  const loadOwnerWorkspace = useCallback(async () => {
    try {
      const [myResp, ordResp, catResp] = await Promise.all([
        api.get('/restaurants/owner/my'),
        api.get('/orders'),
        api.get('/categories'),
      ]);
      const owned: Restaurant[] = myResp.data.data.restaurants || [];
      setRestaurants(owned);
      setAnalytics(myResp.data.data.analytics || null);
      setOrders(ordResp.data.data.orders || []);
      setCategories(catResp.data.data.categories || []);

      if (owned.length > 0 && !selectedRestaurantId) {
        setSelectedRestaurantId(owned[0].id);
      }
    } catch {
      // handled silently
    } finally {
      setLoading(false);
    }
  }, [selectedRestaurantId]);

  useEffect(() => {
    void loadOwnerWorkspace();
  }, [loadOwnerWorkspace]);

  useEffect(() => {
    async function loadMenu() {
      if (!selectedRestaurantId) {
        setMenuItems([]);
        return;
      }
      try {
        const resp = await api.get(`/menu/${selectedRestaurantId}`);
        setMenuItems(resp.data.data.items || []);
      } catch {
        setMenuItems([]);
      }
    }
    void loadMenu();
  }, [selectedRestaurantId]);

  const handleImageUpload = async (
    e: ChangeEvent<HTMLInputElement>,
    onSuccess: (url: string) => void
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      showToast('Image must be smaller than 2 MB', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const resp = await api.post('/uploads', { dataUrl: reader.result });
        onSuccess(resp.data.data.url);
        showToast('Image uploaded', 'success');
      } catch (err) {
        showToast(extractErrorMessage(err, 'Image upload failed'), 'error');
      }
    };
    reader.readAsDataURL(file);
  };

  const openCreateRestaurant = () => {
    setEditingRest(null);
    setRestForm({
      name: '',
      description: '',
      address: '',
      city: '',
      contactNumber: '',
      cuisines: 'Modern Indian, Bistro',
      openingHours: '10:00 AM - 11:00 PM',
      deliveryFee: '30',
      deliveryTimeMinutes: '30',
      minOrderAmount: '149',
      priceForTwo: '600',
      coverImage: '/src/assets/images/restaurant_nordic_kitchen_1796727906547.jpg',
    });
    setRestModalOpen(true);
  };

  const openEditRestaurant = (r: Restaurant) => {
    setEditingRest(r);
    setRestForm({
      name: r.name,
      description: r.description,
      address: r.address,
      city: r.city,
      contactNumber: r.contactNumber,
      cuisines: r.cuisines.join(', '),
      openingHours: r.openingHours,
      deliveryFee: String(r.deliveryFee),
      deliveryTimeMinutes: String(r.deliveryTimeMinutes),
      minOrderAmount: String(r.minOrderAmount),
      priceForTwo: String(r.priceForTwo),
      coverImage: r.coverImage,
    });
    setRestModalOpen(true);
  };

  const handleSaveRestaurant = async (e: FormEvent) => {
    e.preventDefault();
    try {
      if (editingRest) {
        await api.put(`/restaurants/${editingRest.id}`, restForm);
        showToast('Restaurant updated', 'success');
      } else {
        const resp = await api.post('/restaurants', restForm);
        setSelectedRestaurantId(resp.data.data.restaurant.id);
        showToast('Restaurant submitted for admin approval', 'success');
      }
      setRestModalOpen(false);
      void loadOwnerWorkspace();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to save restaurant'), 'error');
    }
  };

  const handleToggleRestaurantOpen = async (r: Restaurant) => {
    try {
      await api.put(`/restaurants/${r.id}`, { isOpen: !r.isOpen });
      showToast(`${r.name} marked ${!r.isOpen ? 'Open' : 'Closed'}`, 'info');
      void loadOwnerWorkspace();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to update status'), 'error');
    }
  };

  const openCreateDish = () => {
    setEditingDish(null);
    setDishForm({
      name: '',
      description: '',
      categoryId: categories[0]?.id || '',
      price: '',
      foodType: 'veg',
      preparationTime: '20',
      isPopular: false,
      image: '/src/assets/images/hero_foodiehub_dining_1796727904953.jpg',
    });
    setDishModalOpen(true);
  };

  const openEditDish = (dish: MenuItem) => {
    setEditingDish(dish);
    setDishForm({
      name: dish.name,
      description: dish.description,
      categoryId: dish.categoryId || '',
      price: String(dish.price),
      foodType: dish.foodType,
      preparationTime: String(dish.preparationTime),
      isPopular: dish.isPopular,
      image: dish.image,
    });
    setDishModalOpen(true);
  };

  const handleSaveDish = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedRestaurantId) return;
    try {
      if (editingDish) {
        await api.put(`/menu/${editingDish.id}`, { ...dishForm });
        showToast('Dish updated', 'success');
      } else {
        await api.post('/menu', { ...dishForm, restaurantId: selectedRestaurantId });
        showToast('Dish added to menu', 'success');
      }
      setDishModalOpen(false);
      const resp = await api.get(`/menu/${selectedRestaurantId}`);
      setMenuItems(resp.data.data.items || []);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to save dish'), 'error');
    }
  };

  const handleToggleDishAvailability = async (dish: MenuItem) => {
    try {
      await api.put(`/menu/${dish.id}`, { isAvailable: !dish.isAvailable });
      setMenuItems((prev) =>
        prev.map((m) => (m.id === dish.id ? { ...m, isAvailable: !dish.isAvailable } : m))
      );
      showToast(`${dish.name} marked ${!dish.isAvailable ? 'available' : 'unavailable'}`, 'info');
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to update availability'), 'error');
    }
  };

  const handleDeleteDish = async (dishId: string) => {
    try {
      await api.delete(`/menu/${dishId}`);
      setMenuItems((prev) => prev.filter((m) => m.id !== dishId));
      showToast('Dish removed', 'info');
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to delete dish'), 'error');
    }
  };

  const handleAdvanceOrder = async (orderId: string, nextStatus: string) => {
    try {
      await api.patch(`/orders/${orderId}/status`, { orderStatus: nextStatus });
      showToast(`Order moved to ${nextStatus}`, 'success');
      void loadOwnerWorkspace();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to update order'), 'error');
    }
  };

  const handleRejectSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!rejectOrder) return;
    try {
      await api.patch(`/orders/${rejectOrder.id}/status`, {
        orderStatus: 'Rejected',
        rejectionReason: rejectReason,
      });
      setRejectOrder(null);
      setRejectReason('');
      showToast('Order rejected', 'info');
      void loadOwnerWorkspace();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to reject order'), 'error');
    }
  };

  const handleCreateCategory = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const resp = await api.post('/categories', { name: newCatName, description: newCatDesc });
      const created: Category = resp.data.data.category;
      setCategories((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)));
      setCatModalOpen(false);
      setNewCatName('');
      setNewCatDesc('');
      showToast(`Category "${created.name}" created`, 'success');
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to create category'), 'error');
    }
  };

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-12">
        <div className="h-64 bg-[#F5F5F5] rounded-xl animate-pulse" />
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="pb-6 border-b border-[#E5E5E5] flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#252525]">
            Kitchen Partner Dashboard
          </h1>
          <p className="mt-1 text-sm text-[#777777]">
            Manage your restaurant profile, menu availability, incoming orders, and sales analytics.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#F5F5F5] rounded-lg overflow-x-auto">
            {(
              [
                ['overview', 'Overview'],
                ['orders', 'Orders'],
                ['menu', 'Menu'],
                ['restaurants', 'Restaurants'],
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

          <Button size="sm" onClick={openCreateRestaurant}>
            <Plus className="w-4 h-4" /> Add Restaurant
          </Button>
        </div>
      </div>

      {restaurants.length === 0 ? (
        <EmptyState
          icon={<Store className="w-5 h-5" />}
          title="Register your first restaurant"
          description="Submit your kitchen details so you can build your menu and accept customer orders once approved."
          actionLabel="Create Restaurant"
          onAction={openCreateRestaurant}
        />
      ) : (
        <>
          {tab === 'overview' && analytics && (
            <div className="space-y-8">
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 tabular-nums">
                {[
                  ['Total Orders', String(analytics.totalOrders)],
                  ['Active Queue', String(analytics.pendingOrders)],
                  ['Completed', String(analytics.completedOrders)],
                  ['Total Revenue', `₹${analytics.totalRevenue.toFixed(0)}`],
                  ['Avg. Order Value', `₹${analytics.averageOrderValue.toFixed(0)}`],
                ].map(([label, value]) => (
                  <div key={label} className="bg-white border border-[#E5E5E5] rounded-xl p-5">
                    <span className="block text-xs text-[#777777]">{label}</span>
                    <span className="mt-1.5 block text-2xl font-bold text-[#252525] font-mono">
                      {value}
                    </span>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                <div className="lg:col-span-7 bg-white border border-[#E5E5E5] rounded-xl p-6">
                  <h2 className="font-display text-base font-semibold text-[#252525] mb-4">
                    Daily Revenue (INR)
                  </h2>
                  {analytics.dailyRevenue.length === 0 ? (
                    <p className="text-sm text-[#777777] py-12 text-center">
                      Revenue data will appear once orders are received.
                    </p>
                  ) : (
                    <div className="h-64 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={analytics.dailyRevenue}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#E5E5E5" />
                          <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#777777' }} />
                          <YAxis tick={{ fontSize: 11, fill: '#777777' }} />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: '#FFFFFF',
                              borderColor: '#E5E5E5',
                              fontSize: '12px',
                            }}
                          />
                          <Bar dataKey="revenue" fill="#333333" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>

                <div className="lg:col-span-5 bg-white border border-[#E5E5E5] rounded-xl p-6">
                  <h2 className="font-display text-base font-semibold text-[#252525] mb-4">
                    Most Popular Dishes
                  </h2>
                  {analytics.popularDishes.length === 0 ? (
                    <p className="text-sm text-[#777777] py-12 text-center">No dish sales recorded yet.</p>
                  ) : (
                    <div className="divide-y divide-[#E5E5E5]">
                      {analytics.popularDishes.map((d) => (
                        <div key={d.name} className="py-3 flex items-center justify-between text-sm tabular-nums">
                          <span className="font-medium text-[#252525] truncate pr-4">{d.name}</span>
                          <span className="text-[#777777] shrink-0">
                            {d.count} sold · ₹{d.revenue.toFixed(0)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'orders' && (
            <div className="bg-white border border-[#E5E5E5] rounded-xl overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E5E5E5] bg-[#F5F5F5] text-xs font-medium text-[#777777]">
                    <th className="px-4 py-3">Order</th>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3">Items</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Total</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E5E5] text-sm">
                  {orders.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-[#777777]">
                        No incoming orders yet.
                      </td>
                    </tr>
                  ) : (
                    orders.map((ord) => {
                      const nextStep = NEXT_OWNER_STATUS[ord.orderStatus];
                      return (
                        <tr key={ord.id} className="hover:bg-[#F5F5F5]/50">
                          <td className="px-4 py-3">
                            <span className="font-mono text-xs font-semibold text-[#252525]">
                              {ord.orderNumber}
                            </span>
                            <p className="text-xs text-[#777777]">{ord.restaurantName}</p>
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-medium text-[#252525]">{ord.customerName}</p>
                            <p className="text-xs text-[#777777]">{ord.contactPhone}</p>
                          </td>
                          <td className="px-4 py-3 text-xs text-[#777777] max-w-xs">
                            {ord.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}
                          </td>
                          <td className="px-4 py-3 text-xs font-semibold text-[#252525]">
                            {ord.orderStatus}
                          </td>
                          <td className="px-4 py-3 text-right font-semibold tabular-nums">
                            ₹{ord.totalAmount.toFixed(2)}
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setDetailOrder(ord)}
                            >
                              Details
                            </Button>
                            {nextStep && (
                              <Button
                                size="sm"
                                onClick={() => handleAdvanceOrder(ord.id, nextStep.next)}
                              >
                                {nextStep.label}
                              </Button>
                            )}
                            {['Pending', 'Confirmed'].includes(ord.orderStatus) && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setRejectOrder(ord)}
                              >
                                Reject
                              </Button>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'menu' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="w-full sm:w-72">
                  <Select
                    label="Select Restaurant"
                    value={selectedRestaurantId}
                    onChange={(e) => setSelectedRestaurantId(e.target.value)}
                  >
                    {restaurants.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} ({r.approvalStatus})
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="flex items-center gap-2">
                  <Button variant="outline" onClick={() => setCatModalOpen(true)}>
                    <Plus className="w-4 h-4" /> New Category
                  </Button>
                  <Button onClick={openCreateDish}>
                    <Plus className="w-4 h-4" /> Add Dish
                  </Button>
                </div>
              </div>

              {menuItems.length === 0 ? (
                <EmptyState
                  title="No menu items yet"
                  description="Add your first dish with price, preparation time, and category."
                  actionLabel="Add Dish"
                  onAction={openCreateDish}
                />
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {menuItems.map((item) => (
                    <div
                      key={item.id}
                      className="bg-white border border-[#E5E5E5] rounded-xl p-4 flex items-start justify-between gap-4"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="w-16 h-16 rounded-lg overflow-hidden bg-[#F5F5F5] border border-[#E5E5E5] shrink-0">
                          <SafeImage src={item.image} alt={item.name} className="w-full h-full object-cover" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs text-[#777777] uppercase">
                            {item.foodType} · {item.categoryName || 'General'}
                          </p>
                          <h3 className="text-sm font-semibold text-[#252525] truncate">{item.name}</h3>
                          <p className="text-sm font-bold text-[#252525] tabular-nums mt-1">
                            ₹{item.price.toFixed(0)}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-col items-end gap-2 shrink-0">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditDish(item)}
                            className="p-1.5 text-[#777777] hover:text-[#252525] cursor-pointer"
                            aria-label={`Edit ${item.name}`}
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteDish(item.id)}
                            className="p-1.5 text-[#777777] hover:text-[#252525] cursor-pointer"
                            aria-label={`Delete ${item.name}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleToggleDishAvailability(item)}
                          className="text-xs px-2.5 py-1 rounded border border-[#E5E5E5] bg-[#F5F5F5] hover:bg-[#E5E5E5] text-[#252525] cursor-pointer"
                        >
                          {item.isAvailable ? 'In Stock' : 'Unavailable'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'restaurants' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {restaurants.map((r) => (
                <div key={r.id} className="bg-white border border-[#E5E5E5] rounded-xl p-6 space-y-4">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-xs text-[#777777] uppercase">
                        Approval: <span className="font-semibold text-[#252525]">{r.approvalStatus}</span> ·{' '}
                        {r.isOpen ? 'Open' : 'Closed'}
                      </p>
                      <h3 className="mt-1 font-display text-lg font-semibold text-[#252525]">{r.name}</h3>
                      <p className="text-xs text-[#777777]">
                        {r.address}, {r.city}
                      </p>
                    </div>
                    <Button size="sm" variant="outline" onClick={() => openEditRestaurant(r)}>
                      Edit
                    </Button>
                  </div>
                  <p className="text-sm text-[#777777]">{r.description}</p>
                  <div className="pt-3 border-t border-[#E5E5E5] flex items-center justify-between text-xs text-[#777777] tabular-nums">
                    <span>{r.openingHours}</span>
                    <button
                      type="button"
                      onClick={() => handleToggleRestaurantOpen(r)}
                      className="px-3 py-1.5 rounded-lg border border-[#E5E5E5] bg-[#F5F5F5] text-[#252525] font-medium hover:bg-[#E5E5E5] cursor-pointer"
                    >
                      {r.isOpen ? 'Close Kitchen' : 'Open Kitchen'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* Restaurant Add/Edit Modal */}
      <Modal
        open={restModalOpen}
        onClose={() => setRestModalOpen(false)}
        title={editingRest ? 'Edit Restaurant' : 'Register New Restaurant'}
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSaveRestaurant} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Restaurant Name"
              value={restForm.name}
              onChange={(e) => setRestForm({ ...restForm, name: e.target.value })}
              required
            />
            <Input
              label="Contact Number"
              value={restForm.contactNumber}
              onChange={(e) => setRestForm({ ...restForm, contactNumber: e.target.value })}
              required
            />
          </div>
          <Textarea
            label="Description"
            rows={2}
            value={restForm.description}
            onChange={(e) => setRestForm({ ...restForm, description: e.target.value })}
            required
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Street Address"
              value={restForm.address}
              onChange={(e) => setRestForm({ ...restForm, address: e.target.value })}
              required
            />
            <Input
              label="City"
              value={restForm.city}
              onChange={(e) => setRestForm({ ...restForm, city: e.target.value })}
              required
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Cuisines (comma-separated)"
              value={restForm.cuisines}
              onChange={(e) => setRestForm({ ...restForm, cuisines: e.target.value })}
            />
            <Input
              label="Opening Hours"
              value={restForm.openingHours}
              onChange={(e) => setRestForm({ ...restForm, openingHours: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Input
              label="Delivery Fee (₹)"
              type="number"
              value={restForm.deliveryFee}
              onChange={(e) => setRestForm({ ...restForm, deliveryFee: e.target.value })}
            />
            <Input
              label="Prep/ETA (mins)"
              type="number"
              value={restForm.deliveryTimeMinutes}
              onChange={(e) => setRestForm({ ...restForm, deliveryTimeMinutes: e.target.value })}
            />
            <Input
              label="Min Order (₹)"
              type="number"
              value={restForm.minOrderAmount}
              onChange={(e) => setRestForm({ ...restForm, minOrderAmount: e.target.value })}
            />
            <Input
              label="Price for Two (₹)"
              type="number"
              value={restForm.priceForTwo}
              onChange={(e) => setRestForm({ ...restForm, priceForTwo: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#252525] mb-1.5">Cover Image</label>
            <div className="flex items-center gap-3">
              <label className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium border border-[#E5E5E5] rounded-lg bg-[#F5F5F5] hover:bg-[#E5E5E5] cursor-pointer">
                <Upload className="w-3.5 h-3.5" /> Upload Cover Photo
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) =>
                    void handleImageUpload(e, (url) => setRestForm({ ...restForm, coverImage: url }))
                  }
                />
              </label>
              <span className="text-xs text-[#777777] truncate">{restForm.coverImage}</span>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setRestModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">{editingRest ? 'Save Changes' : 'Submit Restaurant'}</Button>
          </div>
        </form>
      </Modal>

      {/* Dish Add/Edit Modal */}
      <Modal
        open={dishModalOpen}
        onClose={() => setDishModalOpen(false)}
        title={editingDish ? 'Edit Dish' : 'Add Dish'}
      >
        <form onSubmit={handleSaveDish} className="space-y-4">
          <Input
            label="Dish Name"
            value={dishForm.name}
            onChange={(e) => setDishForm({ ...dishForm, name: e.target.value })}
            required
          />
          <Textarea
            label="Description"
            rows={2}
            value={dishForm.description}
            onChange={(e) => setDishForm({ ...dishForm, description: e.target.value })}
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Price (₹)"
              type="number"
              value={dishForm.price}
              onChange={(e) => setDishForm({ ...dishForm, price: e.target.value })}
              required
            />
            <Input
              label="Prep Time (mins)"
              type="number"
              value={dishForm.preparationTime}
              onChange={(e) => setDishForm({ ...dishForm, preparationTime: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Category"
              value={dishForm.categoryId}
              onChange={(e) => setDishForm({ ...dishForm, categoryId: e.target.value })}
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
            <Select
              label="Dietary Type"
              value={dishForm.foodType}
              onChange={(e) => setDishForm({ ...dishForm, foodType: e.target.value })}
            >
              <option value="veg">Veg</option>
              <option value="non-veg">Non-Veg</option>
              <option value="vegan">Vegan</option>
            </Select>
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-[#252525] cursor-pointer">
            <input
              type="checkbox"
              checked={dishForm.isPopular}
              onChange={(e) => setDishForm({ ...dishForm, isPopular: e.target.checked })}
              className="accent-[#252525]"
            />
            Feature as Popular Dish
          </label>
          <div>
            <label className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium border border-[#E5E5E5] rounded-lg bg-[#F5F5F5] hover:bg-[#E5E5E5] cursor-pointer">
              <Upload className="w-3.5 h-3.5" /> Upload Dish Photo
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) =>
                  void handleImageUpload(e, (url) => setDishForm({ ...dishForm, image: url }))
                }
              />
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setDishModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">{editingDish ? 'Save Dish' : 'Add to Menu'}</Button>
          </div>
        </form>
      </Modal>

      {/* Reject Order Modal */}
      <Modal
        open={Boolean(rejectOrder)}
        onClose={() => setRejectOrder(null)}
        title={`Reject Order ${rejectOrder?.orderNumber || ''}`}
      >
        <form onSubmit={handleRejectSubmit} className="space-y-4">
          <Textarea
            label="Reason for rejection"
            rows={3}
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="e.g. Ingredient sold out for the evening"
            required
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setRejectOrder(null)}>
              Cancel
            </Button>
            <Button type="submit">Confirm Rejection</Button>
          </div>
        </form>
      </Modal>

      {/* New Category Modal */}
      <Modal
        open={catModalOpen}
        onClose={() => setCatModalOpen(false)}
        title="Add Food Category"
      >
        <form onSubmit={handleCreateCategory} className="space-y-4">
          <Input
            label="Category Name"
            value={newCatName}
            onChange={(e) => setNewCatName(e.target.value)}
            placeholder="e.g. Tandoor & Kebabs"
            required
          />
          <Input
            label="Description (Optional)"
            value={newCatDesc}
            onChange={(e) => setNewCatDesc(e.target.value)}
            placeholder="Short menu category summary"
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setCatModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Create Category</Button>
          </div>
        </form>
      </Modal>

      {/* Order Details Modal */}
      <Modal
        open={Boolean(detailOrder)}
        onClose={() => setDetailOrder(null)}
        title={`Order ${detailOrder?.orderNumber || ''}`}
      >
        {detailOrder && (
          <div className="space-y-4 text-sm">
            <div className="bg-[#F5F5F5] border border-[#E5E5E5] rounded-lg p-4 space-y-1.5">
              <p className="font-semibold text-[#252525]">{detailOrder.customerName}</p>
              <p className="text-xs text-[#777777]">{detailOrder.contactPhone}</p>
              <p className="text-xs text-[#777777]">
                {detailOrder.deliveryAddress.addressLabel}: {detailOrder.deliveryAddress.fullAddress},{' '}
                {detailOrder.deliveryAddress.city} {detailOrder.deliveryAddress.postalCode}
              </p>
              {detailOrder.specialInstructions && (
                <p className="text-xs text-[#252525] pt-1">
                  Note: {detailOrder.specialInstructions}
                </p>
              )}
            </div>

            <div className="divide-y divide-[#E5E5E5]">
              {detailOrder.items.map((item, idx) => (
                <div key={idx} className="py-2 flex justify-between tabular-nums">
                  <span>
                    {item.quantity} × {item.name}
                  </span>
                  <span className="font-medium">₹{(item.price * item.quantity).toFixed(2)}</span>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-[#E5E5E5] space-y-1 text-xs tabular-nums">
              <div className="flex justify-between text-[#777777]">
                <span>Payment</span>
                <span className="uppercase text-[#252525]">
                  {detailOrder.paymentMethod} · {detailOrder.paymentStatus}
                </span>
              </div>
              <div className="flex justify-between font-bold text-sm text-[#252525] pt-1">
                <span>Total</span>
                <span>₹{detailOrder.totalAmount.toFixed(2)}</span>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
