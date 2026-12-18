import { Routes } from '@angular/router';
import { adminOnlyGuard } from './core/guards/admin-only.guard';
import { clientAuthGuard } from './core/guards/client-auth.guard';
import { managementAuthGuard } from './core/guards/management-auth.guard';

export const routes: Routes = [
  {
    path: 'management/login',
    loadComponent: () => import('./features/admin/pages/management-login-page/management-login-page')
      .then((module) => module.ManagementLoginPageComponent),
    title: 'Đăng nhập quản lý - Fruit Store',
  },
  {
    path: 'management',
    loadComponent: () => import('./layouts/admin-layout/admin-layout')
      .then((module) => module.AdminLayoutComponent),
    canActivate: [managementAuthGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      {
        path: 'dashboard',
        loadComponent: () => import('./features/admin/pages/dashboard-page/dashboard-page')
          .then((module) => module.DashboardPageComponent),
        title: 'Tổng quan - Fruit Store',
      },
      {
        path: 'catalog',
        loadComponent: () => import('./features/admin/pages/catalog-manage-page/catalog-manage-page')
          .then((module) => module.CatalogManagePageComponent),
        title: 'Danh mục - Fruit Store',
      },
      {
        path: 'inventory',
        loadComponent: () => import('./features/admin/pages/inventory-batch-page/inventory-batch-page')
          .then((module) => module.InventoryBatchPageComponent),
        title: 'Tồn kho - Fruit Store',
      },
      {
        path: 'orders',
        loadComponent: () => import('./features/admin/pages/management-orders-page/management-orders-page')
          .then((module) => module.ManagementOrdersPageComponent),
        title: 'Đơn hàng - Fruit Store',
      },
      {
        path: 'promotions',
        loadComponent: () => import('./features/admin/pages/management-promotions-page/management-promotions-page')
          .then((module) => module.ManagementPromotionsPageComponent),
        title: 'Khuyến mãi - Fruit Store',
      },
      {
        path: 'staff',
        loadComponent: () => import('./features/admin/pages/management-staff-page/management-staff-page')
          .then((module) => module.ManagementStaffPageComponent),
        canActivate: [adminOnlyGuard],
        title: 'Nhân viên - Fruit Store',
      },
      {
        path: 'customers',
        loadComponent: () => import('./features/admin/pages/management-customers-page/management-customers-page')
          .then((module) => module.ManagementCustomersPageComponent),
        title: 'Khách hàng - Fruit Store',
      },
    ],
  },
  {
    path: '',
    loadComponent: () => import('./layouts/customer-layout/customer-layout')
      .then((module) => module.CustomerLayoutComponent),
    children: [
      {
        path: '',
        loadComponent: () => import('./features/storefront/pages/home-page/home-page')
          .then((module) => module.HomePageComponent),
        title: 'Trang chủ - Fruit Store',
      },
      {
        path: 'products',
        loadComponent: () => import('./features/storefront/pages/product-list-page/product-list-page')
          .then((module) => module.ProductListPageComponent),
        title: 'Sản phẩm - Fruit Store',
      },
      {
        path: 'products/:id',
        loadComponent: () => import('./features/storefront/pages/product-detail-page/product-detail-page')
          .then((module) => module.ProductDetailPageComponent),
        title: 'Chi tiết sản phẩm - Fruit Store',
      },
      {
        path: 'auth',
        loadComponent: () => import('./features/storefront/pages/auth-page/auth-page')
          .then((module) => module.AuthPageComponent),
        title: 'Đăng nhập - Fruit Store',
      },
      { path: 'login', pathMatch: 'full', redirectTo: 'auth' },
      {
        path: 'cart',
        loadComponent: () => import('./features/storefront/pages/cart-page/cart-page')
          .then((module) => module.CartPageComponent),
        canActivate: [clientAuthGuard],
        title: 'Giỏ hàng - Fruit Store',
      },
      {
        path: 'checkout',
        loadComponent: () => import('./features/storefront/pages/checkout-page/checkout-page')
          .then((module) => module.CheckoutPageComponent),
        canActivate: [clientAuthGuard],
        title: 'Thanh toán - Fruit Store',
      },
      {
        path: 'payment/success',
        loadComponent: () => import('./features/storefront/pages/payment-success-page/payment-success-page')
          .then((module) => module.PaymentSuccessPageComponent),
        canActivate: [clientAuthGuard],
        title: 'Thanh toán thành công - Fruit Store',
      },
      {
        path: 'payment/cancel',
        loadComponent: () => import('./features/storefront/pages/payment-cancel-page/payment-cancel-page')
          .then((module) => module.PaymentCancelPageComponent),
        canActivate: [clientAuthGuard],
        title: 'Hủy thanh toán - Fruit Store',
      },
      {
        path: 'orders',
        loadComponent: () => import('./features/storefront/pages/customer-orders-page/customer-orders-page')
          .then((module) => module.CustomerOrdersPageComponent),
        canActivate: [clientAuthGuard],
        title: 'Đơn hàng - Fruit Store',
      },
      {
        path: 'orders/:id',
        loadComponent: () => import('./features/storefront/pages/customer-order-detail-page/customer-order-detail-page')
          .then((module) => module.CustomerOrderDetailPageComponent),
        canActivate: [clientAuthGuard],
        title: 'Chi tiết đơn - Fruit Store',
      },
      {
        path: 'profile',
        loadComponent: () => import('./features/storefront/pages/customer-profile-page/customer-profile-page')
          .then((module) => module.CustomerProfilePageComponent),
        canActivate: [clientAuthGuard],
        title: 'Hồ sơ cá nhân - Fruit Store',
      },
      { path: 'customer/profile', pathMatch: 'full', redirectTo: 'profile' },
      { path: 'customer/orders', pathMatch: 'full', redirectTo: 'orders' },
      { path: 'customer/orders/:id', pathMatch: 'full', redirectTo: 'orders/:id' },
    ],
  },
  { path: '**', redirectTo: '' },
];
