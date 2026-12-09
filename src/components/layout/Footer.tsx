import { Link } from 'react-router-dom';

export function Footer() {
  return (
    <footer className="bg-[#F5F5F5] border-t border-[#E5E5E5] mt-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          <div className="space-y-3">
            <span className="font-display text-base font-bold text-[#252525]">Bon Appétit</span>
            <p className="text-sm text-[#777777] leading-relaxed">
              Curated food ordering, live kitchen fulfillment, and marketplace administration in a unified platform.
            </p>
          </div>
          <div>
            <h4 className="text-xs font-semibold text-[#252525] mb-3">Marketplace</h4>
            <ul className="space-y-2 text-sm text-[#777777]">
              <li>
                <Link to="/restaurants" className="hover:text-[#252525] transition-colors">
                  Browse Restaurants
                </Link>
              </li>
              <li>
                <Link to="/cart" className="hover:text-[#252525] transition-colors">
                  Shopping Cart
                </Link>
              </li>
              <li>
                <Link to="/orders" className="hover:text-[#252525] transition-colors">
                  Track Orders
                </Link>
              </li>
            </ul>
          </div>
          <div>
            <h4 className="text-xs font-semibold text-[#252525] mb-3">Accounts &amp; Partners</h4>
            <ul className="space-y-2 text-sm text-[#777777]">
              <li>
                <Link to="/register" className="hover:text-[#252525] transition-colors">
                  Create Account
                </Link>
              </li>
              <li>
                <Link to="/register?role=owner" className="hover:text-[#252525] transition-colors">
                  Partner with Us
                </Link>
              </li>
              <li>
                <Link to="/admin" className="hover:text-[#252525] transition-colors">
                  Admin Console
                </Link>
              </li>
            </ul>
          </div>
          <div>
            <h4 className="text-xs font-semibold text-[#252525] mb-3">Active Coupons</h4>
            <p className="text-sm text-[#777777] leading-relaxed">
              Use <span className="font-mono text-[#252525]">WELCOME20</span> on orders above ₹300 or{' '}
              <span className="font-mono text-[#252525]">FLAT100</span> above ₹500 at checkout.
            </p>
          </div>
        </div>
        <div className="mt-10 pt-6 border-t border-[#E5E5E5] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#777777]">
          <span>&copy; {new Date().getFullYear()} Bon Appétit. All rights reserved.</span>
          <span>Cash on Delivery &amp; Verified Checkout</span>
        </div>
      </div>
    </footer>
  );
}
