import { getDiscountedPrice } from './catalog.service';
import { ProductDiscount } from '../models/api.model';

describe('getDiscountedPrice', () => {
  const discount: ProductDiscount = {
    id: 'discount-1',
    code: 'SEASONAL',
    name: 'Seasonal discount',
    description: null,
    discountPercent: 10,
    applyToAll: false,
    supplierProductIds: ['supplier-product-1'],
    startAt: '2026-01-01T00:00:00.000Z',
    endAt: '2026-12-31T23:59:59.000Z',
    isActive: true,
  };

  it('applies the discount only to included supplier products', () => {
    expect(getDiscountedPrice(12000, 'supplier-product-1', discount)).toBe(10800);
    expect(getDiscountedPrice(12000, 'supplier-product-2', discount)).toBe(12000);
  });

  it('applies an all-products discount', () => {
    expect(getDiscountedPrice(12000, 'supplier-product-2', {
      ...discount,
      applyToAll: true,
      supplierProductIds: [],
    })).toBe(10800);
  });

  it('leaves the price unchanged when there is no active discount', () => {
    expect(getDiscountedPrice(12000, 'supplier-product-1', null)).toBe(12000);
  });
});
