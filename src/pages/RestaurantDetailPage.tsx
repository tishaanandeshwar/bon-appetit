import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Clock, MapPin, Phone, Plus, Minus, Star, ShoppingBag } from 'lucide-react';
import { api } from '../services/api';
import { useCart } from '../context/CartContext';
import { SafeImage } from '../components/ui/SafeImage';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/Feedback';
import type { MenuItem, Restaurant, Review } from '../types';

export function RestaurantDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { cart, addToCart, updateQuantity } = useCart();

  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dietFilter, setDietFilter] = useState<'all' | 'veg' | 'non-veg' | 'vegan'>('all');
  const [activeCategory, setActiveCategory] = useState<string>('All');
  const [dishSearch, setDishSearch] = useState('');

  useEffect(() => {
    let active = true;
    async function loadDetail() {
      if (!id) return;
      setLoading(true);
      setError(null);
      try {
        const resp = await api.get(`/restaurants/${id}`);
        if (!active) return;
        setRestaurant(resp.data.data.restaurant);
        setMenu(resp.data.data.menu || []);
        setReviews(resp.data.data.reviews || []);
      } catch {
        if (active) setError('Unable to load restaurant details.');
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadDetail();
    return () => {
      active = false;
    };
  }, [id]);

  const categories = useMemo(() => {
    const names = Array.from(new Set(menu.map((m) => m.categoryName || 'Signature Dishes')));
    return ['All', ...names];
  }, [menu]);

  const filteredMenu = useMemo(() => {
    return menu.filter((item) => {
      if (dietFilter !== 'all' && item.foodType !== dietFilter) return false;
      const catName = item.categoryName || 'Signature Dishes';
      if (activeCategory !== 'All' && catName !== activeCategory) return false;
      if (dishSearch.trim()) {
        const q = dishSearch.trim().toLowerCase();
        if (!item.name.toLowerCase().includes(q) && !item.description.toLowerCase().includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [menu, dietFilter, activeCategory, dishSearch]);

  const getCartItemForDish = (menuItemId: string) =>
    cart?.items.find((ci) => ci.menuItemId === menuItemId);

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-6">
        <div className="h-64 bg-[#F5F5F5] rounded-xl animate-pulse" />
        <div className="h-10 w-64 bg-[#F5F5F5] rounded animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="h-36 bg-[#F5F5F5] rounded-xl animate-pulse" />
          <div className="h-36 bg-[#F5F5F5] rounded-xl animate-pulse" />
        </div>
      </div>
    );
  }

  if (error || !restaurant) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-16">
        <EmptyState
          title="Restaurant unavailable"
          description={error || 'This kitchen could not be found.'}
          actionLabel="Browse Directory"
          onAction={() => window.history.back()}
        />
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      {/* Restaurant Overview Header */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 pb-10 border-b border-[#E5E5E5] items-stretch">
        <div className="lg:col-span-5">
          <div className="aspect-[4/3] lg:h-full rounded-xl overflow-hidden border border-[#E5E5E5] bg-[#F5F5F5]">
            <SafeImage
              src={restaurant.coverImage}
              alt={restaurant.name}
              className="w-full h-full object-cover"
              fallbackLabel={restaurant.name}
            />
          </div>
        </div>

        <div className="lg:col-span-7 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#777777]">
              <span>{restaurant.cuisines.join(' · ')}</span>
              <span aria-hidden="true">·</span>
              <span>{restaurant.isOpen ? 'Open for delivery' : 'Currently closed'}</span>
            </div>

            <h1 className="mt-2 font-display text-3xl sm:text-4xl font-bold text-[#252525]">
              {restaurant.name}
            </h1>

            <p className="mt-3 text-sm sm:text-base text-[#777777] leading-relaxed">
              {restaurant.description}
            </p>

            <div className="mt-5 space-y-2 text-sm text-[#777777]">
              <p className="inline-flex items-center gap-2 mr-6">
                <MapPin className="w-4 h-4 text-[#252525]" />
                {restaurant.address}, {restaurant.city}
              </p>
              <p className="inline-flex items-center gap-2">
                <Phone className="w-4 h-4 text-[#252525]" />
                {restaurant.contactNumber}
              </p>
              <p className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#252525]" />
                {restaurant.openingHours}
              </p>
            </div>
          </div>

          <div className="mt-6 pt-5 border-t border-[#E5E5E5] grid grid-cols-2 sm:grid-cols-4 gap-4 tabular-nums">
            <div>
              <span className="block text-xs text-[#777777]">Rating</span>
              <span className="mt-0.5 inline-flex items-center gap-1 text-base font-semibold text-[#252525]">
                <Star className="w-4 h-4 fill-[#252525] text-[#252525]" />
                {restaurant.ratingCount > 0 ? restaurant.ratingAvg.toFixed(1) : 'New'} ({restaurant.ratingCount})
              </span>
            </div>
            <div>
              <span className="block text-xs text-[#777777]">Delivery Time</span>
              <span className="mt-0.5 block text-base font-semibold text-[#252525]">
                {restaurant.deliveryTimeMinutes} mins
              </span>
            </div>
            <div>
              <span className="block text-xs text-[#777777]">Min. Order</span>
              <span className="mt-0.5 block text-base font-semibold text-[#252525]">
                ₹{restaurant.minOrderAmount}
              </span>
            </div>
            <div>
              <span className="block text-xs text-[#777777]">Delivery Fee</span>
              <span className="mt-0.5 block text-base font-semibold text-[#252525]">
                ₹{restaurant.deliveryFee}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Menu Controls */}
      <div className="py-6 border-b border-[#E5E5E5] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-[#F5F5F5] rounded-lg overflow-x-auto">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setActiveCategory(cat)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeCategory === cat
                  ? 'bg-white text-[#252525] shadow-sm'
                  : 'text-[#777777] hover:text-[#252525]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#F5F5F5] rounded-lg">
            {(['all', 'veg', 'non-veg', 'vegan'] as const).map((diet) => (
              <button
                key={diet}
                type="button"
                onClick={() => setDietFilter(diet)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors capitalize cursor-pointer ${
                  dietFilter === diet
                    ? 'bg-white text-[#252525] shadow-sm'
                    : 'text-[#777777] hover:text-[#252525]'
                }`}
              >
                {diet === 'all' ? 'All' : diet}
              </button>
            ))}
          </div>

          <input
            type="text"
            value={dishSearch}
            onChange={(e) => setDishSearch(e.target.value)}
            placeholder="Filter dishes..."
            className="px-3.5 py-1.5 text-sm border border-[#E5E5E5] rounded-lg bg-white text-[#252525] placeholder:text-[#777777] focus:outline-none focus:border-[#252525]"
          />
        </div>
      </div>

      {/* Main Content + Cart Summary Bar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 py-8">
        <div className="lg:col-span-8 space-y-4">
          <h2 className="font-display text-xl font-semibold text-[#252525]">Menu</h2>

          {filteredMenu.length === 0 ? (
            <EmptyState
              title="No dishes match this filter"
              description="Clear the category or dietary filter to view all dishes on the menu."
              actionLabel="Show Full Menu"
              onAction={() => {
                setDietFilter('all');
                setActiveCategory('All');
                setDishSearch('');
              }}
            />
          ) : (
            <div className="divide-y divide-[#E5E5E5] border border-[#E5E5E5] rounded-xl bg-white">
              {filteredMenu.map((item) => {
                const cartItem = getCartItemForDish(item.id);
                return (
                  <div
                    key={item.id}
                    className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-5"
                  >
                    <div className="flex items-start gap-4 flex-1">
                      <div className="w-24 h-24 rounded-lg overflow-hidden bg-[#F5F5F5] border border-[#E5E5E5] shrink-0">
                        <SafeImage
                          src={item.image}
                          alt={item.name}
                          className="w-full h-full object-cover"
                          fallbackLabel={item.name}
                        />
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 text-xs text-[#777777]">
                          <span className="uppercase tracking-wide font-medium text-[#252525]">
                            {item.foodType}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{item.preparationTime} min prep</span>
                          {item.isPopular && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#252525] font-medium">Popular</span>
                            </>
                          )}
                        </div>
                        <h3 className="mt-1 text-base font-semibold text-[#252525]">{item.name}</h3>
                        <p className="mt-1 text-sm text-[#777777] leading-relaxed">{item.description}</p>
                        <p className="mt-2 text-sm font-semibold text-[#252525] tabular-nums">
                          ₹{item.price.toFixed(0)}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0 flex items-center">
                      {!restaurant.isOpen || !item.isAvailable ? (
                        <span className="text-xs text-[#777777] px-3 py-2 bg-[#F5F5F5] rounded-lg">
                          Unavailable
                        </span>
                      ) : cartItem ? (
                        <div className="inline-flex items-center border border-[#252525] rounded-lg overflow-hidden">
                          <button
                            type="button"
                            onClick={() => updateQuantity(cartItem.id, cartItem.quantity - 1)}
                            className="p-2 text-[#252525] hover:bg-[#F5F5F5] transition-colors cursor-pointer"
                            aria-label={`Decrease quantity of ${item.name}`}
                          >
                            <Minus className="w-4 h-4" />
                          </button>
                          <span className="px-3 text-sm font-semibold text-[#252525] tabular-nums">
                            {cartItem.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateQuantity(cartItem.id, cartItem.quantity + 1)}
                            className="p-2 text-[#252525] hover:bg-[#F5F5F5] transition-colors cursor-pointer"
                            aria-label={`Increase quantity of ${item.name}`}
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        <Button
                          size="sm"
                          onClick={() => addToCart(item.id, 1)}
                        >
                          Add to Cart
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Sticky Cart Overview & Reviews Column */}
        <div className="lg:col-span-4 space-y-8">
          <div className="bg-[#F5F5F5] border border-[#E5E5E5] rounded-xl p-6 sticky top-24">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-[#252525]">Your Order</h3>
              <ShoppingBag className="w-4 h-4 text-[#777777]" />
            </div>

            {!cart || cart.items.length === 0 ? (
              <p className="mt-3 text-sm text-[#777777] leading-relaxed">
                Select dishes from the menu to start your order.
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                <p className="text-xs text-[#777777]">
                  Kitchen: <span className="font-medium text-[#252525]">{cart.restaurant?.name}</span>
                </p>
                <div className="divide-y divide-[#E5E5E5] max-h-56 overflow-y-auto">
                  {cart.items.map((ci) => (
                    <div key={ci.id} className="py-2 flex items-center justify-between gap-2 text-sm">
                      <span className="truncate text-[#252525]">
                        {ci.quantity} × {ci.name}
                      </span>
                      <span className="font-medium text-[#252525] tabular-nums shrink-0">
                        ₹{(ci.price * ci.quantity).toFixed(0)}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="pt-3 border-t border-[#E5E5E5] flex items-center justify-between text-sm font-semibold text-[#252525] tabular-nums">
                  <span>Subtotal</span>
                  <span>₹{cart.subtotal.toFixed(0)}</span>
                </div>
                <Link
                  to="/cart"
                  className="block w-full text-center px-4 py-2.5 text-sm font-medium text-white bg-[#333333] hover:bg-[#111111] rounded-lg transition-colors"
                >
                  Proceed to Checkout
                </Link>
              </div>
            )}
          </div>

          {/* Diner Reviews */}
          <div>
            <h3 className="font-display text-lg font-semibold text-[#252525] mb-4">
              Diner Reviews ({reviews.length})
            </h3>
            {reviews.length === 0 ? (
              <p className="text-sm text-[#777777]">No reviews submitted yet.</p>
            ) : (
              <div className="space-y-3">
                {reviews.map((rev) => (
                  <div key={rev.id} className="bg-white border border-[#E5E5E5] rounded-xl p-4">
                    <div className="flex items-center justify-between text-xs text-[#777777]">
                      <span className="font-medium text-[#252525]">{rev.customerName || 'Verified Diner'}</span>
                      <span className="inline-flex items-center gap-1 text-[#252525] tabular-nums">
                        <Star className="w-3 h-3 fill-[#252525] text-[#252525]" />
                        {rev.rating}/5
                      </span>
                    </div>
                    <p className="mt-2 text-sm text-[#777777] leading-relaxed">{rev.comment}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
