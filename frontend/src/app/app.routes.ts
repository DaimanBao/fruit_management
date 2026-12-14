import { Routes } from '@angular/router';
import { clientAuthGuard } from './core/guards/client-auth.guard';
import { managementAuthGuard } from './core/guards/management-auth.guard';
import { AdminLayoutComponent } from './layouts/admin-layout/admin-layout';
import { CustomerLayoutComponent } from './layouts/customer-layout/customer-layout';
import { CatalogManagePageComponent } from './features/admin/pages/catalog-manage-page/catalog-manage-page';
import { DashboardPageComponent } from './features/admin/pages/dashboard-page/dashboard-page';
import { InventoryBatchPageComponent } from './features/admin/pages/inventory-batch-page/inventory-batch-page';
import { ManagementLoginPageComponent } from './features/admin/pages/management-login-page/management-login-page';
import { ManagementOrdersPageComponent } from './features/admin/pages/management-orders-page/management-orders-page';
import { ManagementPromotionsPageComponent } from './features/admin/pages/management-promotions-page/management-promotions-page';
import { AuthPageComponent } from './features/storefront/pages/auth-page/auth-page';
import { CartPageComponent } from './features/storefront/pages/cart-page/cart-page';
import { CheckoutPageComponent } from './features/storefront/pages/checkout-page/checkout-page';
import { CustomerOrderDetailPageComponent } from './features/storefront/pages/customer-order-detail-page/customer-order-detail-page';
import { CustomerOrdersPageComponent } from './features/storefront/pages/customer-orders-page/customer-orders-page';
import { CustomerProfilePageComponent } from './features/storefront/pages/customer-profile-page/customer-profile-page';
import { HomePageComponent } from './features/storefront/pages/home-page/home-page';
import { ProductDetailPageComponent } from './features/storefront/pages/product-detail-page/product-detail-page';
import { ProductListPageComponent } from './features/storefront/pages/product-list-page/product-list-page';

export const routes: Routes = [
  { path: 'management/login', component: ManagementLoginPageComponent, title: 'Đăng nhập quản lý - Fruit Store' },
  {
    path: 'management',
    component: AdminLayoutComponent,
    canActivate: [managementAuthGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      { path: 'dashboard', component: DashboardPageComponent, title: 'Tổng quan - Fruit Store' },
      { path: 'catalog', component: CatalogManagePageComponent, title: 'Danh mục - Fruit Store' },
      { path: 'inventory', component: InventoryBatchPageComponent, title: 'Tồn kho - Fruit Store' },
      { path: 'orders', component: ManagementOrdersPageComponent, title: 'Đơn hàng - Fruit Store' },
      { path: 'promotions', component: ManagementPromotionsPageComponent, title: 'Khuyến mãi - Fruit Store' },
    ],
  },
  {
    path: '',
    component: CustomerLayoutComponent,
    children: [
      { path: '', component: HomePageComponent, title: 'Trang chủ - Fruit Store' },
      { path: 'products', component: ProductListPageComponent, title: 'Sản phẩm - Fruit Store' },
      { path: 'products/:id', component: ProductDetailPageComponent, title: 'Chi tiết sản phẩm - Fruit Store' },
      { path: 'auth', component: AuthPageComponent, title: 'Đăng nhập - Fruit Store' },
      { path: 'login', pathMatch: 'full', redirectTo: 'auth' },
      { path: 'cart', component: CartPageComponent, canActivate: [clientAuthGuard], title: 'Giỏ hàng - Fruit Store' },
      { path: 'checkout', component: CheckoutPageComponent, canActivate: [clientAuthGuard], title: 'Thanh toán - Fruit Store' },
      { path: 'orders', component: CustomerOrdersPageComponent, canActivate: [clientAuthGuard], title: 'Đơn hàng - Fruit Store' },
      { path: 'orders/:id', component: CustomerOrderDetailPageComponent, canActivate: [clientAuthGuard], title: 'Chi tiết đơn - Fruit Store' },
      { path: 'profile', component: CustomerProfilePageComponent, canActivate: [clientAuthGuard], title: 'Hồ sơ cá nhân - Fruit Store' },
      { path: 'customer/profile', pathMatch: 'full', redirectTo: 'profile' },
      { path: 'customer/orders', pathMatch: 'full', redirectTo: 'orders' },
      { path: 'customer/orders/:id', pathMatch: 'full', redirectTo: 'orders/:id' },
    ],
  },
  { path: '**', redirectTo: '' },
];
