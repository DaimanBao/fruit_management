export interface Pagination {
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
}

export interface PagedResult<T> {
  items: T[];
  pagination: Pagination;
}

export interface AccessAccount {
  id: string;
  userId: string;
  username: string;
  role: 'CUSTOMER' | 'STAFF' | 'ADMIN';
}

export interface AccessResponse {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
  account?: AccessAccount;
}

export interface OtpChallenge {
  challengeId: string;
  expiresIn: number;
  resendAfter: number;
}

export interface Category {
  id: string;
  name: string;
  isActive: boolean;
}

export interface Unit {
  id: string;
  name: string;
  allowDecimal: boolean;
  isActive: boolean;
}

export interface Origin {
  id: string;
  name: string;
  isActive: boolean;
}

export interface Supplier {
  id: string;
  code: string;
  name: string;
  contactName: string | null;
  phone: string;
  email: string | null;
  address: string;
  isActive: boolean;
}

export interface Product {
  id: string;
  productId: string;
  supplierId: string;
  originId: string;
  sku: string;
  description: string | null;
  price: number;
  isActive: boolean;
  product: {
    id: string;
    name: string;
    category: { id: string; name: string };
    unit: { id: string; name: string; allowDecimal: boolean };
  };
  supplier: { id: string; name: string };
  origin: { id: string; name: string };
  images: Array<{ id: string; imageUrl: string; isMain: boolean }>;
  inventory: { stock: number; minStock?: number; maxStock?: number } | null;
}

export interface ProductDiscount {
  id: string;
  code: string;
  name: string;
  description: string | null;
  discountPercent: number;
  applyToAll: boolean;
  supplierProductIds: string[];
  startAt: string;
  endAt: string;
  isActive: boolean;
  deletedAt?: string | null;
}

export interface Voucher {
  id: string;
  code: string;
  name: string;
  description: string | null;
  discountAmount: number;
  minOrderAmount: number;
  usageLimit: number;
  perUserLimit: number;
  startAt: string;
  endAt: string;
  remainingUses?: number;
  usedCount?: number;
  isActive?: boolean;
  deletedAt?: string | null;
  userUsedCount?: number;
  maxUsesPerUser?: number | null;
  userRemainingUses?: number | null;
  isExhaustedByUser?: boolean;
}

export interface CartItem {
  id: string;
  supplierProductId: string;
  quantity: number;
  product: {
    productId: string;
    productName: string;
    supplierId: string;
    supplierName: string;
    sku: string;
    unitName: string;
    imageUrl: string | null;
    price: number;
    stock: number | null;
    allowDecimal: boolean;
  } | null;
  isAvailable: boolean;
  warning: string | null;
}

export interface Cart {
  id: string;
  userId: string;
  items: CartItem[];
}

export type OrderStatus = 'PENDING' | 'CONFIRMED' | 'SHIPPING' | 'COMPLETED' | 'CANCELLED';

export interface OrderItem {
  id: string;
  productName: string;
  unitName: string;
  quantity: number;
  price: number;
  subTotal: number;
}

export interface Payment {
  id: string;
  method: 'COD' | 'STRIPE';
  status: 'PENDING' | 'PAID' | 'FAILED' | 'CANCELLED' | 'REFUND_PENDING' | 'REFUNDED';
  amount: number;
  currency: string;
}

export interface Order {
  id: string;
  orderCode: string;
  userId: string;
  customerName: string;
  customerPhone: string;
  shippingAddress: string;
  note: string | null;
  status: OrderStatus;
  subTotal: number;
  productDiscountAmount: number;
  voucherDiscountAmount: number;
  voucherId: string | null;
  voucherCode: string | null;
  shippingFee: number;
  totalAmount: number;
  items?: OrderItem[];
  payment?: Payment;
  createdAt: string;
  updatedAt: string;
}

export interface UserProfile {
  id: string;
  displayName: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  image: string | null;
}
