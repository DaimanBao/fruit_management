import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { finalize, forkJoin } from 'rxjs';
import { Category, Origin, Product, Supplier, Unit } from '../../../../core/models/api.model';
import { MasterProduct } from '../../../../core/models/management.model';
import { ManagementApiService } from '../../../../core/services/management-api.service';
import { apiErrorMessage } from '../../../../core/errors/api-error-message';
import { ConfirmService } from '../../../../core/services/confirm.service';
import { ManagementDrawerComponent } from '../../../../core/components/management-drawer/management-drawer';

type CatalogSection = 'prices' | 'categories' | 'products' | 'suppliers';

@Component({
  selector: 'app-catalog-manage-page',
  standalone: true,
  imports: [CommonModule, FormsModule, ManagementDrawerComponent],
  templateUrl: './catalog-manage-page.html',
  styleUrl: './catalog-manage-page.scss',
})
export class CatalogManagePageComponent implements OnInit {
  private readonly management = inject(ManagementApiService);
  private readonly confirmations = inject(ConfirmService);

  activeSection: CatalogSection = 'prices';
  readonly activeForm = signal<CatalogSection | null>(null);
  readonly categories = signal<Category[]>([]);
  readonly units = signal<Unit[]>([]);
  readonly origins = signal<Origin[]>([]);
  readonly suppliers = signal<Supplier[]>([]);
  readonly products = signal<MasterProduct[]>([]);
  readonly supplierProducts = signal<Product[]>([]);
  readonly isLoading = signal(true);
  readonly isSaving = signal(false);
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
    this.closeForm();
    this.activeSection = section;
    this.errorMessage.set('');
    this.successMessage.set('');
  }

  openForm(section: CatalogSection): void {
    this.activeForm.set(section);
    if (section === 'categories') {
      this.editingCategoryId = '';
      this.categoryName = '';
    } else if (section === 'products') {
      this.productForm = { id: '', name: '', categoryId: '', unitId: '' };
    } else if (section === 'suppliers') {
      this.supplierForm = { id: '', code: '', name: '', contactName: '', phone: '', email: '', address: '' };
    } else {
      this.priceForm = {
        id: '', productId: '', supplierId: '', originId: '', sku: '', description: '',
        costPrice: 0, price: 0, initialStock: 0,
      };
    }
  }

  closeForm(): void {
    this.activeForm.set(null);
  }

  editCategory(category: Category): void {
    this.editingCategoryId = category.id;
    this.categoryName = category.name;
    this.activeForm.set('categories');
  }

  async saveCategory(): Promise<void> {
    const editing = Boolean(this.editingCategoryId);
    if (!await this.confirmations.confirm({
      title: editing ? 'Lưu thay đổi danh mục?' : 'Tạo danh mục?',
      message: editing ? 'Thông tin danh mục sẽ được cập nhật.' : 'Danh mục mới sẽ được thêm vào cửa hàng.',
      confirmLabel: editing ? 'Lưu thay đổi' : 'Tạo danh mục',
      tone: 'primary',
    })) return;

    this.isSaving.set(true);
    const operation = this.editingCategoryId
      ? this.management.updateCategory(this.editingCategoryId, { name: this.categoryName })
      : this.management.createCategory(this.categoryName);
    operation.pipe(finalize(() => this.isSaving.set(false))).subscribe({
      next: () => {
        this.successMessage.set('Danh mục đã được lưu.');
        this.editingCategoryId = '';
        this.categoryName = '';
        this.closeForm();
        this.loadCatalog();
      },
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  async deleteCategory(id: string): Promise<void> {
    const category = this.categories().find((item) => item.id === id);
    if (!await this.confirmations.confirm({
      title: 'Xóa danh mục?',
      message: `Danh mục “${category?.name ?? ''}” sẽ bị gỡ khỏi hệ thống quản lý.`,
      confirmLabel: 'Xóa danh mục',
      tone: 'danger',
    })) return;

    this.management.deleteCategory(id).subscribe({
      next: () => this.loadCatalog(),
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  editProduct(product: MasterProduct): void {
    this.productForm = { id: product.id, name: product.name, categoryId: product.categoryId, unitId: product.unitId };
    this.activeForm.set('products');
  }

  async saveProduct(): Promise<void> {
    const editing = Boolean(this.productForm.id);
    if (!await this.confirmations.confirm({
      title: editing ? 'Lưu thay đổi sản phẩm?' : 'Tạo sản phẩm?',
      message: editing ? 'Thông tin sản phẩm sẽ được cập nhật.' : 'Sản phẩm mới sẽ được thêm vào danh mục.',
      confirmLabel: editing ? 'Lưu thay đổi' : 'Tạo sản phẩm',
      tone: 'primary',
    })) return;

    this.isSaving.set(true);
    const operation = this.productForm.id
      ? this.management.updateProduct(this.productForm.id, this.productForm)
      : this.management.createProduct(this.productForm);
    operation.pipe(finalize(() => this.isSaving.set(false))).subscribe({
      next: () => {
        this.successMessage.set('Sản phẩm đã được lưu.');
        this.productForm = { id: '', name: '', categoryId: '', unitId: '' };
        this.closeForm();
        this.loadCatalog();
      },
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  async deleteProduct(id: string): Promise<void> {
    const product = this.products().find((item) => item.id === id);
    if (!await this.confirmations.confirm({
      title: 'Xóa sản phẩm?',
      message: `Sản phẩm “${product?.name ?? ''}” sẽ bị gỡ khỏi danh mục.`,
      confirmLabel: 'Xóa sản phẩm',
      tone: 'danger',
    })) return;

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
    this.activeForm.set('suppliers');
  }

  async saveSupplier(): Promise<void> {
    const editing = Boolean(this.supplierForm.id);
    if (!await this.confirmations.confirm({
      title: editing ? 'Lưu thay đổi nhà cung cấp?' : 'Thêm nhà cung cấp?',
      message: editing ? 'Thông tin liên hệ sẽ được cập nhật.' : 'Nhà cung cấp mới sẽ được thêm vào danh mục.',
      confirmLabel: editing ? 'Lưu thay đổi' : 'Thêm nhà cung cấp',
      tone: 'primary',
    })) return;

    this.isSaving.set(true);
    const { id, ...values } = this.supplierForm;
    const operation = id
      ? this.management.updateSupplier(id, values)
      : this.management.createSupplier({
          ...values,
          contactName: values.contactName || null,
          email: values.email || null,
        });
    operation.pipe(finalize(() => this.isSaving.set(false))).subscribe({
      next: () => {
        this.successMessage.set('Nhà cung cấp đã được lưu.');
        this.supplierForm = { id: '', code: '', name: '', contactName: '', phone: '', email: '', address: '' };
        this.closeForm();
        this.loadCatalog();
      },
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  async deleteSupplier(id: string): Promise<void> {
    const supplier = this.suppliers().find((item) => item.id === id);
    if (!await this.confirmations.confirm({
      title: 'Xóa nhà cung cấp?',
      message: `Nhà cung cấp “${supplier?.name ?? ''}” sẽ bị gỡ khỏi hệ thống.`,
      confirmLabel: 'Xóa nhà cung cấp',
      tone: 'danger',
    })) return;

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
    this.activeForm.set('prices');
  }

  async savePrice(): Promise<void> {
    const editing = Boolean(this.priceForm.id);
    if (!await this.confirmations.confirm({
      title: editing ? 'Lưu thay đổi mặt hàng?' : 'Thêm mặt hàng cung ứng?',
      message: editing ? 'Giá bán và thông tin mặt hàng sẽ được cập nhật.' : 'Mặt hàng mới sẽ được mở bán theo thông tin đã nhập.',
      confirmLabel: editing ? 'Lưu thay đổi' : 'Thêm mặt hàng',
      tone: 'primary',
    })) return;

    this.isSaving.set(true);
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
    operation.pipe(finalize(() => this.isSaving.set(false))).subscribe({
      next: () => {
        this.successMessage.set('Bảng giá cung ứng đã được lưu.');
        this.priceForm = {
          id: '', productId: '', supplierId: '', originId: '', sku: '', description: '',
          costPrice: 0, price: 0, initialStock: 0,
        };
        this.closeForm();
        this.loadCatalog();
      },
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  async deletePrice(id: string): Promise<void> {
    const product = this.supplierProducts().find((item) => item.id === id);
    if (!await this.confirmations.confirm({
      title: 'Gỡ mặt hàng cung ứng?',
      message: `Mặt hàng “${product?.product.name ?? ''}” sẽ không còn được bán từ nhà cung cấp này.`,
      confirmLabel: 'Gỡ mặt hàng',
      tone: 'danger',
    })) return;

    this.management.deleteSupplierProduct(id).subscribe({
      next: () => this.loadCatalog(),
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }
}
