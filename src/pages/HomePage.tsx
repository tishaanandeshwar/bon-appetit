import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search, MapPin, ArrowRight, Plus } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { RestaurantCard } from '../components/RestaurantCard';
import { PromotionalBanners } from '../components/PromotionalBanners';
import { SafeImage } from '../components/ui/SafeImage';
import { Button } from '../components/ui/Button';
import { SkeletonCard } from '../components/ui/Feedback';
import type { Category, MenuItem, Restaurant } from '../types';

export function HomePage() {
  const { selectedCity, setSelectedCity } = useAuth();
  const { addToCart } = useCart();
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState('');
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [popularDishes, setPopularDishes] = useState<MenuItem[]>([]);
  const [cities, setCities] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    let active = true;
    async function loadHome() {
      setLoading(true);
      setLoadError(null);
      try {
        const [restResp, catResp, popResp] = await Promise.all([
          api.get('/restaurants', {
            params: {
              city: selectedCity !== 'All' ? selectedCity : undefined,
              limit: 9,
            },
          }),
          api.get('/categories'),
          api.get('/menu/popular', {
            params: {
              city: selectedCity !== 'All' ? selectedCity : undefined,
              limit: 6,
            },
          }),
        ]);
        if (!active) return;
        setRestaurants(restResp.data.data.restaurants || []);
        setCities(restResp.data.data.cities || []);
        setCategories(catResp.data.data.categories || []);
        setPopularDishes(popResp.data.data.items || []);
      } catch {
        if (active) {
          setLoadError('Could not load partner kitchens right now. Please try again.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadHome();
    return () => {
      active = false;
    };
  }, [selectedCity, reloadNonce]);

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (searchQuery.trim()) params.set('search', searchQuery.trim());
    if (selectedCity !== 'All') params.set('city', selectedCity);
    navigate(`/restaurants?${params.toString()}`);
  };

  return (
    <div>
      {/* Section 1: Storefront Split Hero */}
      <section className="border-b border-[#E5E5E5] bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-xs font-medium text-[#777777] tracking-wide mb-3">
                Curated kitchens · Live order tracking
              </p>
              <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold text-[#252525] tracking-tight leading-[1.12] [text-wrap:balance]">
                Thoughtful food from local kitchens, delivered simply.
              </h1>
              <p className="mt-4 text-base text-[#777777] leading-relaxed max-w-xl">
                Browse Indian classics and global menus across Nagpur, Bengaluru, Mumbai, New Delhi, and Hyderabad.
                Compare kitchens by prep time, verified diner ratings, and transparent pricing.
              </p>

              {/* Integrated Location + Search Bar */}
              <form
                onSubmit={handleSearch}
                className="mt-8 flex flex-col sm:flex-row items-stretch gap-2 p-2 bg-[#F5F5F5] border border-[#E5E5E5] rounded-xl"
              >
                <div className="flex items-center gap-2 px-3 py-2 bg-white border border-[#E5E5E5] rounded-lg sm:w-44 shrink-0">
                  <MapPin className="w-4 h-4 text-[#777777] shrink-0" />
                  <select
                    aria-label="Select city"
                    value={selectedCity}
                    onChange={(e) => setSelectedCity(e.target.value)}
                    className="w-full bg-transparent text-sm text-[#252525] focus:outline-none cursor-pointer"
                  >
                    <option value="All">All Cities</option>
                    {cities.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex-1 flex items-center gap-2 px-3 py-2 bg-white border border-[#E5E5E5] rounded-lg">
                  <Search className="w-4 h-4 text-[#777777] shrink-0" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search Indian thali, biryani, Saoji, ramen, or pizza"
                    className="w-full bg-transparent text-sm text-[#252525] placeholder:text-[#777777] focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  className="px-5 py-2.5 text-sm font-medium text-white bg-[#333333] hover:bg-[#111111] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Explore Menu
                </button>
              </form>

              <div className="mt-6 flex flex-wrap items-center gap-6 text-xs text-[#777777] tabular-nums">
                <span>9 curated partner kitchens</span>
                <span aria-hidden="true">·</span>
                <span>35+ fresh dishes</span>
                <span aria-hidden="true">·</span>
                <span>Nagpur &amp; metro delivery</span>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="h-full min-h-[280px] sm:min-h-[360px] rounded-xl overflow-hidden border border-[#E5E5E5] bg-[#F5F5F5]">
                <SafeImage
                  src="/src/assets/images/hero_foodiehub_dining_1796727904953.jpg"
                  alt="Plated gourmet dishes on light stone surface"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Promotional Banners */}
      <PromotionalBanners />

      {/* Section 3: Food Categories Strip */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 border-b border-[#E5E5E5]">
        <div className="flex items-end justify-between gap-4 mb-6">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#252525]">
              Browse by Category
            </h2>
            <p className="mt-1 text-sm text-[#777777]">Select a culinary style to filter local restaurants.</p>
          </div>
          <Link
            to="/restaurants"
            className="text-sm font-medium text-[#252525] hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            All restaurants <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {categories.map((cat) => {
            const targetUrl =
              cat.name === 'Modern Indian'
                ? '/restaurants?cuisine=Indian'
                : cat.name === 'South Indian'
                  ? '/restaurants?cuisine=South%20Indian'
                  : cat.name === 'Biryani & Thalis'
                    ? '/restaurants?cuisine=Biryani'
                    : `/restaurants?search=${encodeURIComponent(cat.name.split(' ')[0])}`;
            return (
              <Link
                key={cat.id}
                to={targetUrl}
                className="group bg-white border border-[#E5E5E5] rounded-xl overflow-hidden hover:border-[#252525] transition-colors"
              >
                <div className="aspect-[4/3] bg-[#F5F5F5] overflow-hidden">
                  <SafeImage
                    src={cat.image}
                    alt={cat.name}
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                    fallbackLabel={cat.name}
                  />
                </div>
                <div className="p-3">
                  <p className="text-sm font-medium text-[#252525] truncate">{cat.name}</p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Section 3: Top-Rated & Popular Restaurants Grid */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="flex items-end justify-between gap-4 mb-6">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#252525]">
              Top-Rated Kitchens
            </h2>
            <p className="mt-1 text-sm text-[#777777]">
              {selectedCity === 'All'
                ? 'Highest rated restaurants across all cities.'
                : `Featured kitchens delivering across ${selectedCity}.`}
            </p>
          </div>
          <Link
            to="/restaurants"
            className="text-sm font-medium text-[#252525] hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            View directory <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 6 }).map((_, idx) => (
              <SkeletonCard key={idx} />
            ))}
          </div>
        ) : loadError ? (
          <div className="bg-[#F5F5F5] border border-[#E5E5E5] rounded-xl p-8 text-center space-y-3">
            <p className="text-sm text-[#252525]">{loadError}</p>
            <Button variant="outline" size="sm" onClick={() => setReloadNonce((n) => n + 1)}>
              Retry
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {restaurants.map((restaurant) => (
              <RestaurantCard key={restaurant.id} restaurant={restaurant} />
            ))}
          </div>
        )}
      </section>

      {/* Popular Dishes Section */}
      {popularDishes.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 border-t border-[#E5E5E5]">
          <div className="flex items-end justify-between gap-4 mb-6">
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#252525]">
                Popular Dishes
              </h2>
              <p className="mt-1 text-sm text-[#777777]">
                {selectedCity === 'All'
                  ? 'Most ordered dishes ready for quick checkout.'
                  : `Signature dishes available across ${selectedCity}.`}
              </p>
            </div>
            <Link
              to="/restaurants"
              className="text-sm font-medium text-[#252525] hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              Browse all menus <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {popularDishes.map((dish) => (
              <div
                key={dish.id}
                className="bg-white border border-[#E5E5E5] rounded-xl p-4 flex items-center justify-between gap-4 hover:border-[#252525] transition-colors"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <Link
                    to={`/restaurants/${dish.restaurantId}`}
                    className="w-18 h-18 rounded-lg overflow-hidden bg-[#F5F5F5] border border-[#E5E5E5] shrink-0"
                  >
                    <SafeImage
                      src={dish.image}
                      alt={dish.name}
                      className="w-full h-full object-cover"
                      fallbackLabel={dish.name}
                    />
                  </Link>
                  <div className="min-w-0">
                    <p className="text-[11px] uppercase tracking-wide text-[#777777]">
                      {dish.foodType}
                      {dish.restaurantCity ? ` · ${dish.restaurantCity}` : ''}
                    </p>
                    <Link
                      to={`/restaurants/${dish.restaurantId}`}
                      className="block text-sm font-semibold text-[#252525] hover:underline truncate"
                    >
                      {dish.name}
                    </Link>
                    <p className="text-xs text-[#777777] truncate">{dish.restaurantName}</p>
                    <p className="mt-1 text-sm font-bold text-[#252525] tabular-nums">
                      ₹{dish.price.toFixed(0)}
                    </p>
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void addToCart(dish.id, 1)}
                  className="shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" /> Add
                </Button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Section 4: Kitchen Partner CTA */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="bg-[#F5F5F5] border border-[#E5E5E5] rounded-xl p-8 sm:p-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="max-w-xl">
            <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#252525]">
              Run a restaurant on Bon Appétit
            </h2>
            <p className="mt-2 text-sm text-[#777777] leading-relaxed">
              Manage live menus, update dish availability in seconds, process incoming orders, and monitor daily
              revenue from a dedicated kitchen workspace.
            </p>
          </div>
          <Link
            to="/register?role=owner"
            className="px-5 py-2.5 text-sm font-medium text-white bg-[#333333] hover:bg-[#111111] rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            Register Kitchen
          </Link>
        </div>
      </section>
    </div>
  );
}
