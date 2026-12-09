import { Link } from 'react-router-dom';
import { Star, Clock } from 'lucide-react';
import { SafeImage } from './ui/SafeImage';
import type { Restaurant } from '../types';

export function RestaurantCard({ restaurant }: { restaurant: Restaurant }) {
  return (
    <Link
      to={`/restaurants/${restaurant.id}`}
      className="group block bg-white border border-[#E5E5E5] rounded-xl overflow-hidden transition-transform duration-150 hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#252525]"
    >
      <div className="relative aspect-[4/3] bg-[#F5F5F5] overflow-hidden">
        <SafeImage
          src={restaurant.coverImage}
          alt={restaurant.name}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
          fallbackLabel={restaurant.name}
        />
        {!restaurant.isOpen && (
          <div className="absolute inset-0 bg-black/55 flex items-center justify-center">
            <span className="text-xs font-medium text-white tracking-wide px-3 py-1 bg-[#252525]/90 rounded-md">
              Currently Closed
            </span>
          </div>
        )}
      </div>

      <div className="p-5">
        <div className="flex items-center justify-between gap-2 text-xs text-[#777777]">
          <span className="truncate">{restaurant.cuisines.slice(0, 2).join(' · ')}</span>
          <span className="inline-flex items-center gap-1 text-[#252525] font-medium tabular-nums shrink-0">
            <Star className="w-3.5 h-3.5 fill-[#252525] text-[#252525]" />
            {restaurant.ratingCount > 0 ? restaurant.ratingAvg.toFixed(1) : 'New'}
          </span>
        </div>

        <h3 className="mt-1.5 text-base font-semibold text-[#252525] truncate">
          {restaurant.name}
        </h3>

        <p className="mt-1 text-sm text-[#777777] line-clamp-1">
          {restaurant.address}, {restaurant.city}
        </p>

        <div className="mt-4 pt-3 border-t border-[#E5E5E5] flex items-center justify-between text-xs text-[#777777] tabular-nums">
          <span className="inline-flex items-center gap-1">
            <Clock className="w-3.5 h-3.5 text-[#777777]" />
            {restaurant.deliveryTimeMinutes} min
          </span>
          <span>₹{restaurant.priceForTwo} for two</span>
          <span>₹{restaurant.deliveryFee} delivery</span>
        </div>
      </div>
    </Link>
  );
}
