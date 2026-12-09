import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';

export function Navbar() {
  const { user, logout } = useAuth();
  const { itemCount } = useCart();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isActive = (path: string) =>
    path === '/' ? location.pathname === '/' : location.pathname.startsWith(path);

  const dashboardPath =
    user?.role === 'admin'
      ? '/admin'
      : user?.role === 'owner'
        ? '/owner'
        : '/account';

  const dashboardLabel =
    user?.role === 'admin'
      ? 'Admin'
      : user?.role === 'owner'
        ? 'Kitchen'
        : 'Account';

  const handleSignOut = async () => {
    await logout();
    setMobileOpen(false);
    navigate('/');
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-[#E5E5E5]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single text element wordmark */}
        <Link
          to="/"
          className="font-display text-lg font-bold tracking-tight text-[#252525] whitespace-nowrap shrink-0"
        >
          Bon Appétit
        </Link>

        {/* Zone 2: Clean single-line text navigation links */}
        <nav aria-label="Primary Navigation" className="hidden md:flex items-center gap-6 text-sm font-medium">
          <Link
            to="/"
            className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#252525] ${
              isActive('/') ? 'text-[#252525] underline underline-offset-8 decoration-2' : 'text-[#777777]'
            }`}
          >
            Discover
          </Link>
          <Link
            to="/restaurants"
            className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#252525] ${
              isActive('/restaurants')
                ? 'text-[#252525] underline underline-offset-8 decoration-2'
                : 'text-[#777777]'
            }`}
          >
            Restaurants
          </Link>
          <Link
            to="/orders"
            className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#252525] ${
              isActive('/orders')
                ? 'text-[#252525] underline underline-offset-8 decoration-2'
                : 'text-[#777777]'
            }`}
          >
            Orders
          </Link>
          <Link
            to="/cart"
            className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#252525] tabular-nums ${
              isActive('/cart')
                ? 'text-[#252525] underline underline-offset-8 decoration-2'
                : 'text-[#777777]'
            }`}
          >
            Cart ({itemCount})
          </Link>
          {user && (
            <Link
              to={dashboardPath}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#252525] ${
                isActive(dashboardPath)
                  ? 'text-[#252525] underline underline-offset-8 decoration-2'
                  : 'text-[#777777]'
              }`}
            >
              {dashboardLabel}
            </Link>
          )}
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="hidden md:flex items-center shrink-0">
          {user ? (
            <button
              type="button"
              onClick={handleSignOut}
              className="px-4 py-2 text-xs font-medium text-white bg-[#333333] hover:bg-[#111111] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign out
            </button>
          ) : (
            <Link
              to="/login"
              className="px-4 py-2 text-xs font-medium text-white bg-[#333333] hover:bg-[#111111] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Sign in
            </Link>
          )}
        </div>

        {/* Mobile menu button */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          className="md:hidden p-2 rounded-lg text-[#252525] hover:bg-[#F5F5F5]"
          aria-label="Toggle navigation menu"
          aria-expanded={mobileOpen}
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-[#E5E5E5] bg-white px-4 py-4 space-y-2">
          <Link
            to="/"
            onClick={() => setMobileOpen(false)}
            className="block py-2 text-sm font-medium text-[#252525]"
          >
            Discover
          </Link>
          <Link
            to="/restaurants"
            onClick={() => setMobileOpen(false)}
            className="block py-2 text-sm font-medium text-[#252525]"
          >
            Restaurants
          </Link>
          <Link
            to="/orders"
            onClick={() => setMobileOpen(false)}
            className="block py-2 text-sm font-medium text-[#252525]"
          >
            Orders
          </Link>
          <Link
            to="/cart"
            onClick={() => setMobileOpen(false)}
            className="block py-2 text-sm font-medium text-[#252525]"
          >
            Cart ({itemCount})
          </Link>
          {user ? (
            <>
              <Link
                to={dashboardPath}
                onClick={() => setMobileOpen(false)}
                className="block py-2 text-sm font-medium text-[#252525]"
              >
                {dashboardLabel} Dashboard
              </Link>
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full mt-2 px-4 py-2.5 text-sm font-medium text-white bg-[#333333] rounded-lg text-center"
              >
                Sign out
              </button>
            </>
          ) : (
            <Link
              to="/login"
              onClick={() => setMobileOpen(false)}
              className="block w-full mt-2 px-4 py-2.5 text-sm font-medium text-white bg-[#333333] rounded-lg text-center"
            >
              Sign in
            </Link>
          )}
        </div>
      )}
    </header>
  );
}
