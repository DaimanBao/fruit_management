import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { finalize, forkJoin } from 'rxjs';
import { Category, Origin, Product, Supplier, Unit } from '../../../../core/models/api.model';
import { MasterProduct } from '../../../../core/models/management.model';
import { ManagementApiService } from '../../../../core/services/management-api.service';
import { apiErrorMessage } from '../../../../core/errors/api-error-message';

type CatalogSection = 'prices' | 'categories' | 'products' | 'suppliers';

@Component({
  selector: 'app-catalog-manage-page',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './catalog-manage-page.html',
  styleUrl: './catalog-manage-page.scss',
})
export class CatalogManagePageComponent implements OnInit {
  private readonly management = inject(ManagementApiService);

  activeSection: CatalogSection = 'prices';
  readonly categories = signal<Category[]>([]);
  readonly units = signal<Unit[]>([]);
  readonly origins = signal<Origin[]>([]);
  readonly suppliers = signal<Supplier[]>([]);
  readonly products = signal<MasterProduct[]>([]);
  readonly supplierProducts = signal<Product[]>([]);
  readonly isLoading = signal(true);
  readonly errorMessage = signal('');
  readonly successMessage = signal('');
  categoryName = '';
  editingCategoryId = '';
  productForm = { id: '', name: '', categoryId: '', unitId: '' };
  supplierForm = { id: '', code: '', name: '', contactName: '', phone: '', email: '', address: '' };
  priceForm = {
    id: '', productId: '', supplierId: '', originId: '', sku: '', description: '',
    costPrice: 0, price: 0, initialStock: 0,
  };

  ngOnInit(): void {
    this.loadCatalog();
  }

  loadCatalog(): void {
    this.isLoading.set(true);
    forkJoin({
      categories: this.management.categories(),
      units: this.management.units(),
      origins: this.management.origins(),
      suppliers: this.management.suppliers(),
      products: this.management.products(),
      supplierProducts: this.management.supplierProducts(),
    }).pipe(finalize(() => this.isLoading.set(false))).subscribe({
      next: (result) => {
        this.categories.set(result.categories);
        this.units.set(result.units);
        this.origins.set(result.origins);
        this.suppliers.set(result.suppliers);
        this.products.set(result.products);
        this.supplierProducts.set(result.supplierProducts.items);
      },
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  selectSection(section: CatalogSection): void {
    this.activeSection = section;
    this.errorMessage.set('');
    this.successMessage.set('');
  }

  editCategory(category: Category): void {
    this.editingCategoryId = category.id;
    this.categoryName = category.name;
  }

  saveCategory(): void {
    const operation = this.editingCategoryId
      ? this.management.updateCategory(this.editingCategoryId, { name: this.categoryName })
      : this.management.createCategory(this.categoryName);
    operation.subscribe({
      next: () => {
        this.successMessage.set('Danh mục đã được lưu.');
        this.editingCategoryId = '';
        this.categoryName = '';
        this.loadCatalog();
      },
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  deleteCategory(id: string): void {
    this.management.deleteCategory(id).subscribe({
      next: () => this.loadCatalog(),
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  editProduct(product: MasterProduct): void {
    this.productForm = { id: product.id, name: product.name, categoryId: product.categoryId, unitId: product.unitId };
  }

  saveProduct(): void {
    const operation = this.productForm.id
      ? this.management.updateProduct(this.productForm.id, this.productForm)
      : this.management.createProduct(this.productForm);
    operation.subscribe({
      next: () => {
        this.successMessage.set('Sản phẩm đã được lưu.');
        this.productForm = { id: '', name: '', categoryId: '', unitId: '' };
        this.loadCatalog();
      },
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  deleteProduct(id: string): void {
    this.management.deleteProduct(id).subscribe({
      next: () => this.loadCatalog(),
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  editSupplier(supplier: Supplier): void {
    this.supplierForm = {
      id: supplier.id,
      code: supplier.code,
      name: supplier.name,
      contactName: supplier.contactName ?? '',
      phone: supplier.phone,
      email: supplier.email ?? '',
      address: supplier.address,
    };
  }

  saveSupplier(): void {
    const { id, ...values } = this.supplierForm;
    const operation = id
      ? this.management.updateSupplier(id, values)
      : this.management.createSupplier({
          ...values,
          contactName: values.contactName || null,
          email: values.email || null,
        });
    operation.subscribe({
      next: () => {
        this.successMessage.set('Nhà cung cấp đã được lưu.');
        this.supplierForm = { id: '', code: '', name: '', contactName: '', phone: '', email: '', address: '' };
        this.loadCatalog();
      },
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  deleteSupplier(id: string): void {
    this.management.deleteSupplier(id).subscribe({
      next: () => this.loadCatalog(),
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  editPrice(product: Product): void {
    this.priceForm = {
      id: product.id,
      productId: product.productId,
      supplierId: product.supplierId,
      originId: product.originId,
      sku: product.sku,
      description: product.description ?? '',
      costPrice: 0,
      price: product.price,
      initialStock: product.inventory?.stock ?? 0,
    };
  }

  savePrice(): void {
    const operation = this.priceForm.id
      ? this.management.updateSupplierProduct(this.priceForm.id, {
          originId: this.priceForm.originId,
          description: this.priceForm.description || null,
          price: this.priceForm.price,
        })
      : this.management.createSupplierProduct({
          productId: this.priceForm.productId,
          supplierId: this.priceForm.supplierId,
          originId: this.priceForm.originId,
          sku: this.priceForm.sku || undefined,
          description: this.priceForm.description || undefined,
          costPrice: this.priceForm.costPrice,
          price: this.priceForm.price,
          initialStock: this.priceForm.initialStock,
        });
    operation.subscribe({
      next: () => {
        this.successMessage.set('Bảng giá cung ứng đã được lưu.');
        this.priceForm = {
          id: '', productId: '', supplierId: '', originId: '', sku: '', description: '',
          costPrice: 0, price: 0, initialStock: 0,
        };
        this.loadCatalog();
      },
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  deletePrice(id: string): void {
    this.management.deleteSupplierProduct(id).subscribe({
      next: () => this.loadCatalog(),
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }
}
