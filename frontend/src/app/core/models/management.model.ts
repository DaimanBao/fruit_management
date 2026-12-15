export interface MasterProduct {
  id: string;
  name: string;
  categoryId: string;
  unitId: string;
  isActive: boolean;
}

export interface InventoryProduct {
  id: string;
  sku: string;
  price: number;
  costPrice: number;
  isActive: boolean;
  product: { id: string; name: string; unit: { id: string; name: string } };
  supplier: { id: string; name: string };
  origin: { id: string; name: string };
  inventory: { stock: number; minStock?: number; maxStock?: number } | null;
}
