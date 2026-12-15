export interface Fruit {
  id: string;
  productId: string;
  supplierId: string;
  originId: string;
  categoryId: string;
  name: string;
  description: string;
  price: number;
  stock: number;
  categoryName: string;
  originName: string;
  unitName: string;
  allowDecimal: boolean;
  imageUrl: string;
}

export interface FilterOption {
  id: number;
  name: string;
}

export interface ProductFilterParams {
  keyword?: string;
  categoryId?: number | null;
  originId?: number | null;
  minPrice?: number | null;
  maxPrice?: number | null;
  pageIndex: number;
  pageSize: number;
}

export interface PagedProductResponse {
  items: Fruit[];
  totalItems: number;
  pageIndex: number;
  pageSize: number;
  totalPages: number;
}