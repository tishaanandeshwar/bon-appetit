import { useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, SlidersHorizontal, Store } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { RestaurantCard } from '../components/RestaurantCard';
import { EmptyState, Pagination, SkeletonCard } from '../components/ui/Feedback';
import { Button } from '../components/ui/Button';
import type { Restaurant } from '../types';

const CUISINE_FILTERS = [
  'All',
  'Indian',
  'North Indian',
  'South Indian',
  'Maharashtrian',
  'Biryani',
  'Japanese',
  'Italian',
  'Desserts',
];

export function RestaurantsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { selectedCity, setSelectedCity } = useAuth();

  const [searchInput, setSearchInput] = useState(searchParams.get('search') || '');
  const [activeCuisine, setActiveCuisine] = useState(searchParams.get('cuisine') || 'All');
  const [minRating, setMinRating] = useState(searchParams.get('minRating') || '');
  const [maxPrice, setMaxPrice] = useState(searchParams.get('maxPrice') || '');
  const [sortBy, setSortBy] = useState(searchParams.get('sort') || 'rating');
  const [page, setPage] = useState(Number(searchParams.get('page') || 1));

  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [cities, setCities] = useState<string[]>([]);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const cityFromUrl = searchParams.get('city');
    if (cityFromUrl) {
      setSelectedCity(cityFromUrl);
    }
    const cuisineFromUrl = searchParams.get('cuisine');
    setActiveCuisine(cuisineFromUrl || 'All');
    const searchFromUrl = searchParams.get('search');
    if (searchFromUrl !== null) {
      setSearchInput(searchFromUrl);
    }
  }, [searchParams, setSelectedCity]);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const resp = await api.get('/restaurants', {
          params: {
            search: searchParams.get('search') || undefined,
            city: selectedCity !== 'All' ? selectedCity : undefined,
            cuisine: activeCuisine !== 'All' ? activeCuisine : undefined,
            minRating: minRating || undefined,
            maxPrice: maxPrice || undefined,
            sort: sortBy,
            page,
            limit: 9,
          },
        });
        if (!active) return;
        setRestaurants(resp.data.data.restaurants || []);
        setCities(resp.data.data.cities || []);
        setTotalPages(resp.data.data.pagination?.totalPages || 1);
        setTotalCount(resp.data.data.pagination?.total || 0);
      } catch {
        if (active) setRestaurants([]);
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [searchParams, selectedCity, activeCuisine, minRating, maxPrice, sortBy, page]);

  const applySearch = (e: FormEvent) => {
    e.preventDefault();
    const next = new URLSearchParams(searchParams);
    if (searchInput.trim()) next.set('search', searchInput.trim());
    else next.delete('search');
    setPage(1);
    setSearchParams(next);
  };

  const resetFilters = () => {
    setSearchInput('');
    setActiveCuisine('All');
    setMinRating('');
    setMaxPrice('');
    setSortBy('rating');
    setSelectedCity('All');
    setPage(1);
    setSearchParams(new URLSearchParams());
  };

  const handleCuisineClick = (cuisine: string) => {
    setActiveCuisine(cuisine);
    setPage(1);
    const next = new URLSearchParams(searchParams);
    if (cuisine === 'All') next.delete('cuisine');
    else next.set('cuisine', cuisine);
    setSearchParams(next);
  };

  const handleCityChange = (city: string) => {
    setSelectedCity(city);
    setPage(1);
    const next = new URLSearchParams(searchParams);
    if (city === 'All') next.delete('city');
    else next.set('city', city);
    setSearchParams(next);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[#E5E5E5]">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#252525]">
            Restaurant Directory
          </h1>
          <p className="mt-1 text-sm text-[#777777] tabular-nums">
            {totalCount} {totalCount === 1 ? 'kitchen' : 'kitchens'} available
          </p>
        </div>

        <form onSubmit={applySearch} className="flex items-center gap-2 w-full md:w-auto">
          <div className="flex items-center gap-2 px-3.5 py-2 bg-white border border-[#E5E5E5] rounded-lg flex-1 md:w-72">
            <Search className="w-4 h-4 text-[#777777]" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search restaurant or dish..."
              className="w-full bg-transparent text-sm text-[#252525] placeholder:text-[#777777] focus:outline-none"
            />
          </div>
          <Button type="submit" size="md">
            Search
          </Button>
        </form>
      </div>

      {/* Filter Bar */}
      <div className="py-5 border-b border-[#E5E5E5] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-[#F5F5F5] rounded-lg overflow-x-auto">
          {CUISINE_FILTERS.map((cuisine) => (
            <button
              key={cuisine}
              type="button"
              onClick={() => handleCuisineClick(cuisine)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeCuisine === cuisine
                  ? 'bg-white text-[#252525] shadow-sm'
                  : 'text-[#777777] hover:text-[#252525]'
              }`}
            >
              {cuisine}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center gap-1.5 text-xs text-[#777777]">
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Filters:</span>
          </div>

          <select
            aria-label="Filter by city"
            value={selectedCity}
            onChange={(e) => handleCityChange(e.target.value)}
            className="px-3 py-1.5 text-xs border border-[#E5E5E5] rounded-lg bg-white text-[#252525] cursor-pointer"
          >
            <option value="All">All Cities</option>
            {cities.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            aria-label="Minimum rating"
            value={minRating}
            onChange={(e) => {
              setMinRating(e.target.value);
              setPage(1);
            }}
            className="px-3 py-1.5 text-xs border border-[#E5E5E5] rounded-lg bg-white text-[#252525] cursor-pointer"
          >
            <option value="">Any Rating</option>
            <option value="4.5">4.5+ Stars</option>
            <option value="4.0">4.0+ Stars</option>
          </select>

          <select
            aria-label="Maximum price for two"
            value={maxPrice}
            onChange={(e) => {
              setMaxPrice(e.target.value);
              setPage(1);
            }}
            className="px-3 py-1.5 text-xs border border-[#E5E5E5] rounded-lg bg-white text-[#252525] cursor-pointer"
          >
            <option value="">Any Budget</option>
            <option value="700">Under ₹700 for two</option>
            <option value="950">Under ₹950 for two</option>
          </select>

          <select
            aria-label="Sort restaurants"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="px-3 py-1.5 text-xs border border-[#E5E5E5] rounded-lg bg-white text-[#252525] cursor-pointer"
          >
            <option value="rating">Top Rated</option>
            <option value="deliveryTime">Fastest Delivery</option>
            <option value="priceLow">Price: Low to High</option>
            <option value="priceHigh">Price: High to Low</option>
          </select>
        </div>
      </div>

      {/* Results Grid */}
      <div className="pt-8">
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 6 }).map((_, i) => (
              <SkeletonCard key={i} />
            ))}
          </div>
        ) : restaurants.length === 0 ? (
          <EmptyState
            icon={<Store className="w-5 h-5" />}
            title="No matching restaurants found"
            description="Try adjusting your cuisine, rating, or city filters to discover more kitchens."
            actionLabel="Reset All Filters"
            onAction={resetFilters}
          />
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {restaurants.map((r) => (
                <RestaurantCard key={r.id} restaurant={r} />
              ))}
            </div>
            <div className="mt-8">
              <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
