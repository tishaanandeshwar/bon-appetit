export type UserRole = 'customer' | 'owner' | 'admin';

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  profileImage: string;
  isActive: boolean;
  createdAt?: string;
}

export interface Category {
  id: string;
  name: string;
  description: string;
  image: string;
  isActive: boolean | number;
}

export interface Restaurant {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  address: string;
  city: string;
  latitude: number;
  longitude: number;
  contactNumber: string;
  cuisines: string[];
  logo: string;
  coverImage: string;
  openingHours: string;
  deliveryFee: number;
  deliveryTimeMinutes: number;
  minOrderAmount: number;
  priceForTwo: number;
  approvalStatus: 'pending' | 'approved' | 'rejected' | 'suspended';
  isOpen: boolean;
  ratingAvg: number;
  ratingCount: number;
  ownerName?: string;
  ownerEmail?: string;
}

export interface MenuItem {
  id: string;
  restaurantId: string;
  restaurantName?: string;
  restaurantCity?: string;
  categoryId: string | null;
  categoryName?: string | null;
  name: string;
  description: string;
  image: string;
  price: number;
  foodType: 'veg' | 'non-veg' | 'vegan';
  preparationTime: number;
  isAvailable: boolean;
  isPopular: boolean;
}

export interface Address {
  id: string;
  userId: string;
  addressLabel: string;
  fullAddress: string;
  city: string;
  state: string;
  postalCode: string;
  isDefault: number | boolean;
}

export interface CartItem {
  id: string;
  menuItemId: string;
  quantity: number;
  name: string;
  price: number;
  image: string;
  foodType: string;
  isAvailable: boolean;
}

export interface Cart {
  id: string;
  restaurantId: string | null;
  restaurant: {
    id: string;
    name: string;
    deliveryFee: number;
    minOrderAmount: number;
    deliveryTimeMinutes: number;
    isOpen: number | boolean;
    city: string;
  } | null;
  items: CartItem[];
  subtotal: number;
  tax: number;
  deliveryFee: number;
  totalAmount: number;
}

export type OrderStatus =
  | 'Pending'
  | 'Confirmed'
  | 'Preparing'
  | 'Ready for Pickup'
  | 'Out for Delivery'
  | 'Delivered'
  | 'Cancelled'
  | 'Rejected';

export interface OrderItemSnapshot {
  menuItemId: string;
  name: string;
  price: number;
  quantity: number;
  foodType: string;
  image?: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  userId: string;
  restaurantId: string;
  restaurantName?: string;
  restaurantAddress?: string;
  restaurantCity?: string;
  customerName?: string;
  customerEmail?: string;
  deliveryTimeMinutes?: number;
  deliveryAddress: {
    addressLabel: string;
    fullAddress: string;
    city: string;
    state?: string;
    postalCode?: string;
  };
  contactPhone: string;
  items: OrderItemSnapshot[];
  subtotal: number;
  tax: number;
  deliveryFee: number;
  discount: number;
  couponCode: string | null;
  totalAmount: number;
  paymentMethod: 'cod' | 'razorpay';
  paymentStatus: 'pending' | 'paid' | 'failed' | 'refunded';
  orderStatus: OrderStatus;
  rejectionReason: string | null;
  specialInstructions: string;
  paymentProvider?: string;
  transactionId?: string | null;
  paidAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Review {
  id: string;
  userId: string;
  restaurantId: string;
  restaurantName?: string;
  customerName?: string;
  orderId: string | null;
  rating: number;
  comment: string;
  isHidden: boolean;
  complaintNote?: string | null;
  createdAt: string;
}

export interface Coupon {
  id: string;
  code: string;
  discountType: 'percent' | 'flat';
  discountValue: number;
  minimumOrderAmount: number;
  maximumDiscount: number;
  expiryDate: string;
  usageLimit: number;
  usedCount: number;
  isActive: number | boolean;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  type: string;
  isRead: number | boolean;
  createdAt: string;
}
