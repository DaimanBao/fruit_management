export type GatewayService =
    | "auth"
    | "user"
    | "product"
    | "order"
    | "payment"
    | "promotion";

export type ApiNamespace = "client" | "management";

export interface GatewayRoute {
    method: string;
    path: string;
    service: GatewayService;
    namespace: ApiNamespace;
    isPublic: boolean;
    upstreamPath?: string;
}

function routes(
    service: GatewayService,
    namespace: ApiNamespace,
    isPublic: boolean,
    entries: Array<[string, string, string?]>,
): GatewayRoute[] {
    return entries.map(([method, path, upstreamPath]) => ({
        method,
        path,
        service,
        namespace,
        isPublic,
        ...(upstreamPath ? { upstreamPath } : {}),
    }));
}

export const gatewayRoutes: GatewayRoute[] = [
    ...routes("auth", "client", true, [
        ["POST", "/api/client/auth/register/otp"],
        ["POST", "/api/client/auth/register"],
        ["POST", "/api/client/auth/login"],
        ["POST", "/api/client/auth/google"],
        ["POST", "/api/client/auth/password/forgot/otp"],
        ["POST", "/api/client/auth/password/forgot/verify"],
        ["POST", "/api/client/auth/refresh"],
        ["POST", "/api/client/auth/logout"],
    ]),
    ...routes("auth", "client", false, [
        ["POST", "/api/client/auth/password/change"],
    ]),
    ...routes("auth", "management", true, [
        ["POST", "/api/management/auth/login"],
        ["POST", "/api/management/auth/refresh"],
        ["POST", "/api/management/auth/logout"],
    ]),
    ...routes("auth", "management", false, [
        ["GET", "/api/management/staff"],
        ["POST", "/api/management/staff"],
        ["PATCH", "/api/management/staff/:id"],
        ["POST", "/api/management/staff/:id/reset-password"],
        ["POST", "/api/management/staff/:id/ban"],
        ["POST", "/api/management/staff/:id/unban"],
        ["DELETE", "/api/management/staff/:id"],
        ["GET", "/api/management/customers"],
        ["POST", "/api/management/customers/:id/ban"],
        ["POST", "/api/management/customers/:id/unban"],
    ]),
    ...routes("user", "client", false, [
        ["GET", "/api/client/users/me"],
        ["PATCH", "/api/client/users/me"],
        ["PUT", "/api/client/users/me/avatar"],
        ["DELETE", "/api/client/users/me/avatar"],
    ]),
    ...routes("user", "management", false, [
        ["GET", "/api/management/users"],
        ["GET", "/api/management/users/:id"],
    ]),
    ...routes("product", "client", true, [
        ["GET", "/api/client/categories", "/internal/client/products/categories"],
        ["GET", "/api/client/products"],
        ["GET", "/api/client/products/:id"],
    ]),
    ...routes("product", "management", false, [
        ["GET", "/api/management/categories"],
        ["POST", "/api/management/categories"],
        ["PATCH", "/api/management/categories/:id"],
        ["DELETE", "/api/management/categories/:id"],
        ["GET", "/api/management/units"],
        ["POST", "/api/management/units"],
        ["PATCH", "/api/management/units/:id"],
        ["DELETE", "/api/management/units/:id"],
        ["GET", "/api/management/origins"],
        ["POST", "/api/management/origins"],
        ["PATCH", "/api/management/origins/:id"],
        ["DELETE", "/api/management/origins/:id"],
        ["GET", "/api/management/suppliers"],
        ["POST", "/api/management/suppliers"],
        ["PATCH", "/api/management/suppliers/:id"],
        ["DELETE", "/api/management/suppliers/:id"],
        ["GET", "/api/management/products"],
        ["POST", "/api/management/products"],
        ["PATCH", "/api/management/products/:id"],
        ["DELETE", "/api/management/products/:id"],
        ["GET", "/api/management/supplier-products"],
        ["POST", "/api/management/supplier-products"],
        ["GET", "/api/management/supplier-products/:id"],
        ["PATCH", "/api/management/supplier-products/:id"],
        ["DELETE", "/api/management/supplier-products/:id"],
        ["POST", "/api/management/supplier-products/:id/images"],
        ["DELETE", "/api/management/supplier-products/:id/images/:imageId"],
        ["PUT", "/api/management/supplier-products/:id/inventory"],
    ]),
    ...routes("order", "client", false, [
        ["GET", "/api/client/cart"],
        ["DELETE", "/api/client/cart"],
        ["POST", "/api/client/cart/items"],
        ["PATCH", "/api/client/cart/items/:itemId"],
        ["DELETE", "/api/client/cart/items/:itemId"],
        ["POST", "/api/client/orders/checkout"],
        ["GET", "/api/client/orders"],
        ["GET", "/api/client/orders/:id"],
        ["POST", "/api/client/orders/:id/cancel"],
    ]),
    ...routes("order", "management", false, [
        ["GET", "/api/management/orders"],
        ["GET", "/api/management/orders/:id"],
        ["POST", "/api/management/orders/:id/confirm"],
        ["POST", "/api/management/orders/:id/ship"],
        ["POST", "/api/management/orders/:id/complete"],
        ["POST", "/api/management/orders/:id/cancel"],
    ]),
    ...routes("payment", "client", false, [
        ["GET", "/api/client/payments/orders/:orderId"],
        ["POST", "/api/client/payments/orders/:orderId/simulate-pay"],
        ["POST", "/api/client/payments/orders/:orderId/stripe-checkout"],
        ["POST", "/api/client/payments/orders/:orderId/stripe-verify"],
    ]),
    ...routes("payment", "management", false, [
        ["GET", "/api/management/payments"],
        ["GET", "/api/management/payments/:id"],
        ["POST", "/api/management/payments/:id/confirm-cod"],
        ["POST", "/api/management/payments/:id/confirm-refund"],
    ]),
    ...routes("promotion", "client", true, [
        ["GET", "/api/client/promotions/active-discount"],
        ["GET", "/api/client/promotions/vouchers"],
    ]),
    ...routes("promotion", "client", false, [
        ["POST", "/api/client/promotions/vouchers/preview"],
    ]),
    ...routes("promotion", "management", false, [
        ["GET", "/api/management/promotions/product-discounts"],
        ["POST", "/api/management/promotions/product-discounts"],
        ["GET", "/api/management/promotions/product-discounts/:id"],
        ["PATCH", "/api/management/promotions/product-discounts/:id"],
        ["DELETE", "/api/management/promotions/product-discounts/:id"],
        ["POST", "/api/management/promotions/product-discounts/:id/restore"],
        ["GET", "/api/management/promotions/vouchers"],
        ["POST", "/api/management/promotions/vouchers"],
        ["GET", "/api/management/promotions/vouchers/:id"],
        ["PATCH", "/api/management/promotions/vouchers/:id"],
        ["DELETE", "/api/management/promotions/vouchers/:id"],
        ["POST", "/api/management/promotions/vouchers/:id/restore"],
    ]),
];

function escapeRegex(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function matchesPath(template: string, pathname: string): boolean {
    const pattern = template
        .split("/")
        .map((segment) => segment.startsWith(":") ? "[^/]+" : escapeRegex(segment))
        .join("/");
    return new RegExp(`^${pattern}/?$`).test(pathname);
}

export function resolveGatewayRoute(method: string, pathname: string): GatewayRoute | undefined {
    return gatewayRoutes.find((route) =>
        route.method === method.toUpperCase() && matchesPath(route.path, pathname));
}

export function isAllowedPreflightPath(pathname: string): boolean {
    return gatewayRoutes.some((route) => matchesPath(route.path, pathname));
}
