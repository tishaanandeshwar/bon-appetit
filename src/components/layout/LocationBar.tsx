import { useLocation, useNavigate } from 'react-router-dom';
import { MapPin } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export function LocationBar() {
  const { user, selectedCity, setSelectedCity, cities } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  // Show on storefront and customer routes (skip dedicated admin/owner/auth forms)
  const hiddenRoutes = ['/login', '/register', '/admin', '/owner'];
  if (hiddenRoutes.some((r) => location.pathname.startsWith(r))) {
    return null;
  }

  const handleCityChange = (nextCity: string) => {
    setSelectedCity(nextCity);
    if (location.pathname.startsWith('/restaurants/')) {
      navigate('/restaurants');
    }
  };

  return (
    <div className="bg-[#F5F5F5] border-b border-[#E5E5E5]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2.5">
          <MapPin className="w-3.5 h-3.5 text-[#252525] shrink-0" />
          <label htmlFor="global-city-select" className="text-[#777777] whitespace-nowrap">
            {user ? `Delivering to ${user.name}:` : 'Location:'}
          </label>
          <select
            id="global-city-select"
            value={selectedCity}
            onChange={(e) => handleCityChange(e.target.value)}
            className="bg-white border border-[#E5E5E5] rounded-md px-2.5 py-1 text-xs font-medium text-[#252525] focus:outline-none focus:border-[#252525] cursor-pointer"
          >
            <option value="All">All Cities</option>
            {cities.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );
}
