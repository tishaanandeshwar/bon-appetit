import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import axios from 'axios';
import { api, extractErrorMessage } from '../services/api';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
import type { Cart } from '../types';

interface PendingSwitch {
  menuItemId: string;
  quantity: number;
  currentRestaurantName: string;
  newRestaurantName: string;
}

interface CartContextValue {
  cart: Cart | null;
  loading: boolean;
  itemCount: number;
  refreshCart: () => Promise<void>;
  addToCart: (menuItemId: string, quantity?: number, replaceCart?: boolean) => Promise<boolean>;
  updateQuantity: (cartItemId: string, quantity: number) => Promise<void>;
  removeItem: (cartItemId: string) => Promise<void>;
  clearCart: () => Promise<void>;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [cart, setCart] = useState<Cart | null>(null);
  const [loading, setLoading] = useState(false);
  const [pendingSwitch, setPendingSwitch] = useState<PendingSwitch | null>(null);

  const refreshCart = useCallback(async () => {
    if (!user) {
      setCart(null);
      return;
    }
    setLoading(true);
    try {
      const resp = await api.get('/cart');
      setCart(resp.data?.data?.cart || null);
    } catch {
      setCart(null);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void refreshCart();
  }, [refreshCart]);

  const addToCart = useCallback(
    async (menuItemId: string, quantity = 1, replaceCart = false): Promise<boolean> => {
      if (!user) {
        showToast('Please sign in to add items to your cart.', 'info');
        return false;
      }
      try {
        const resp = await api.post('/cart/items', { menuItemId, quantity, replaceCart });
        setCart(resp.data.data.cart);
        showToast('Added to cart', 'success');
        return true;
      } catch (err) {
        if (axios.isAxiosError(err) && err.response?.status === 409 && err.response.data?.requiresConfirmation) {
          setPendingSwitch({
            menuItemId,
            quantity,
            currentRestaurantName: err.response.data.currentRestaurantName,
            newRestaurantName: err.response.data.newRestaurantName,
          });
          return false;
        }
        showToast(extractErrorMessage(err, 'Unable to add item to cart'), 'error');
        return false;
      }
    },
    [user, showToast]
  );

  const confirmReplaceCart = async () => {
    if (!pendingSwitch) return;
    const { menuItemId, quantity } = pendingSwitch;
    setPendingSwitch(null);
    await addToCart(menuItemId, quantity, true);
  };

  const updateQuantity = useCallback(
    async (cartItemId: string, quantity: number) => {
      try {
        const resp = await api.put(`/cart/items/${cartItemId}`, { quantity });
        setCart(resp.data.data.cart);
      } catch (err) {
        showToast(extractErrorMessage(err, 'Failed to update quantity'), 'error');
      }
    },
    [showToast]
  );

  const removeItem = useCallback(
    async (cartItemId: string) => {
      try {
        const resp = await api.delete(`/cart/items/${cartItemId}`);
        setCart(resp.data.data.cart);
        showToast('Item removed from cart', 'info');
      } catch (err) {
        showToast(extractErrorMessage(err, 'Failed to remove item'), 'error');
      }
    },
    [showToast]
  );

  const clearCart = useCallback(async () => {
    try {
      const resp = await api.delete('/cart');
      setCart(resp.data.data.cart);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to clear cart'), 'error');
    }
  }, [showToast]);

  const itemCount = cart?.items.reduce((sum, item) => sum + item.quantity, 0) || 0;

  return (
    <CartContext.Provider
      value={{
        cart,
        loading,
        itemCount,
        refreshCart,
        addToCart,
        updateQuantity,
        removeItem,
        clearCart,
      }}
    >
      {children}

      {pendingSwitch && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="replace-cart-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
        >
          <div className="bg-white border border-[#E5E5E5] rounded-xl max-w-md w-full p-6 shadow-xl">
            <h3 id="replace-cart-title" className="text-lg font-semibold text-[#252525]">
              Replace existing cart?
            </h3>
            <p className="mt-2 text-sm text-[#777777] leading-relaxed">
              Your cart currently contains dishes from{' '}
              <span className="font-medium text-[#252525]">{pendingSwitch.currentRestaurantName}</span>. Orders are
              fulfilled per kitchen—would you like to clear it and start a new order with{' '}
              <span className="font-medium text-[#252525]">{pendingSwitch.newRestaurantName}</span>?
            </p>
            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setPendingSwitch(null)}
                className="px-4 py-2 text-sm font-medium text-[#252525] bg-[#F5F5F5] hover:bg-[#E5E5E5] rounded-lg transition-colors whitespace-nowrap"
              >
                Keep Current Cart
              </button>
              <button
                type="button"
                onClick={confirmReplaceCart}
                className="px-4 py-2 text-sm font-medium text-white bg-[#333333] hover:bg-[#111111] rounded-lg transition-colors whitespace-nowrap"
              >
                Start Fresh Cart
              </button>
            </div>
          </div>
        </div>
      )}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error('useCart must be used within CartProvider');
  }
  return ctx;
}
