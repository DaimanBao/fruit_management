import { HttpErrorResponse } from '@angular/common/http';
import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, Subject } from 'rxjs';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { ClientAuthStore } from '../../../../core/stores/client-auth.store';
import { CartService } from '../../../../core/services/cart.service';
import { CatalogService } from '../../../../core/services/catalog.service';
import { Fruit } from '../../../../core/models/fruit.model';
import { PagedResult } from '../../../../core/models/api.model';
import { ProductListPageComponent } from './product-list-page';

describe('ProductListPageComponent', () => {
  let component: ProductListPageComponent;
  let fixture: ComponentFixture<ProductListPageComponent>;
  let productsResponse: Subject<PagedResult<Fruit>>;

  beforeEach(async () => {
    productsResponse = new Subject<PagedResult<Fruit>>();
    await TestBed.configureTestingModule({
      imports: [ProductListPageComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideRouter([]),
        {
          provide: CatalogService,
          useValue: {
            getCategories: () => of([]),
            getActiveDiscount: () => of(null),
            getProducts: () => productsResponse,
          },
        },
        { provide: CartService, useValue: { add: () => of({}) } },
        { provide: ClientAuthStore, useValue: { isAuthenticated: () => true } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ProductListPageComponent);
    component = fixture.componentInstance;
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('updates the rendered loading state after an async response without Zone.js', async () => {
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('Đang tải danh mục');

    productsResponse.next({
      items: [],
      pagination: { page: 1, limit: 12, totalItems: 0, totalPages: 0 },
    });
    productsResponse.complete();
    await fixture.whenStable();

    expect(fixture.nativeElement.textContent).not.toContain('Đang tải danh mục');
    expect(fixture.nativeElement.textContent).toContain('Không tìm thấy sản phẩm phù hợp');
  });

  it('clears loading and renders an error when the request fails', async () => {
    await fixture.whenStable();
    productsResponse.error(new HttpErrorResponse({ status: 503 }));
    await fixture.whenStable();

    expect(component.isLoading()).toBe(false);
    expect(fixture.nativeElement.textContent).not.toContain('Đang tải danh mục');
    expect(fixture.nativeElement.textContent).toContain('Dịch vụ đang tạm thời không khả dụng');
  });
});
