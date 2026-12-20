# Business Rules — SOA Fruit Management

## 1. Purpose & Core Principles
SOA Fruit Management is a fruit e-commerce and retail management system built on Service-Oriented Architecture (SOA). It operates as a single retailer sourcing from multiple suppliers (not a multi-vendor marketplace).

- **Business Authority:** Backend services enforce all business rules; frontend validation is for UX only.
- **Service Boundaries:** Each service owns its database and business logic. Cross-service actions use internal REST APIs.
- **Data Integrity:** Validate inputs, enforce ownership/roles, preserve historical snapshots on orders, and handle concurrency safely via local transactions.
- **Governance:** Major changes to approved rules, schemas, or API contracts require human review and acceptance (`RULE-00` in `AGENTS.md`).

---

## 2. Master Data Lifecycle & Identifiers

### 2.1. Lifecycle States
Models supporting soft deletion (`Account`, `Category`, `Unit`, `Origin`, `Supplier`, `Product`, `SupplierProduct`, `ProductDiscount`, `Voucher`) use `isActive` and `deletedAt`:

| State | `isActive` | `deletedAt` | Behavior |
|---|---|---|---|
| Active | `true` | `null` | Participates in all normal operations |
| Inactive | `false` | `null` | Excluded from new sales/operations; can be reactivated |
| Deleted | `false` | Non-null | Soft-deleted; excluded from operations; requires explicit restoration |

- Creating a record with a conflicting unique key rejects if Active, suggests reactivation if Inactive, and suggests restoration if Deleted.
- Restoration clears `deletedAt`, sets `isActive = true`, preserves `id` and `createdAt`, validates dependencies, and does not auto-restore child records.

### 2.2. Business Identifiers
- Human-readable codes: `username`, `Supplier.code`, `SupplierProduct.sku`, `Order.orderCode`, `ProductDiscount.code`, `Voucher.code`.
- All business codes are unique and **immutable after creation**.

---

## 3. Roles & Access Control

| Role | Access Scope |
|---|---|
| `GUEST` (Unauthenticated) | Browse/search/filter active products & categories, view active public promotions, register, login |
| `CUSTOMER` | Own profile, shopping cart, checkout, own order history, own order cancellation (`PENDING` only), payments |
| `STAFF` | Operational management (catalog, suppliers, inventory, orders, promotions, reports) |
| `ADMIN` | All `STAFF` permissions plus administrative account management |

- **Independent Sessions:** Client (`CUSTOMER`) and Management (`STAFF`/`ADMIN`) sessions are completely separate. Logging out of one does not terminate the other.
- **Ownership:** Customers can never read or mutate another customer's cart, orders, or payments.

---

## 4. Auth & User Services (`auth-service`, `user-service`)
- **Account & Profile Split:** `Auth Service` owns credentials (`username`, Argon2id `passwordHash`), `role`, `isActive`, `RefreshToken`, `OtpVerification`, and `OAuthAccount`. `User Service` owns `displayName`, `phone`, verified `email`, `address`, and `image`.
- **Registration & Login:** Customer registration creates a `CUSTOMER` account after phone OTP verification (`REGISTER`). Login supports username/password + SMS OTP (`LOGIN`), issuing a 15-minute JWT access token and a 7-day HttpOnly refresh cookie (`client_refresh_token` or `management_refresh_token`).
- **Contact Rules:** `phone` is required (E.164 format, non-unique across users). `email` is optional, verified-only, and unique across users; changing or removing a verified email unlinks any associated Google OAuth account.

---

## 5. Product & Inventory Service (`product-service`)

### 5.1. Catalog & Master Data
- **Category:** Unique `name`. Inactive/deleted categories block associated products from sale.
- **Unit:** Unique `name` and `allowDecimal` flag controlling whether fractional quantities are allowed.
- **Origin:** Unique `name`, attached to `SupplierProduct`.
- **Supplier:** Management provides a unique, immutable `code` upon creation (`name`, `phone`, `email` are non-unique).
- **Product:** Generic catalog item (`name`, `categoryId`, `unitId` — composite unique). Packaging variants (e.g., "Orange 500g", "Orange 1kg") are distinct `Product` entries.

### 5.2. SupplierProduct & Images (MVP Rules)
- **SupplierProduct:** Specific purchasable offering (`productId`, `supplierId` composite unique).
  - `sku` may be optionally provided at creation (auto-generated if omitted) and is immutable afterward.
  - `costPrice >= 0`, `price > 0` (selling below cost is allowed).
- **ProductImage:** Accepts direct `imageUrl` strings in the MVP (external Cloudinary upload is deferred) and uses physical deletion.
  - The first image uploaded becomes `isMain = true`. Setting a new `isMain = true` resets all other images of that offering to `false` inside a transaction.
  - Deleting the current `isMain = true` image automatically promotes the oldest remaining image (`createdAt` ascending) to `isMain = true`. If no images remain, the offering becomes unavailable for sale.

### 5.3. Product Availability
A `SupplierProduct` is available for Client APIs and internal checkout (`isAvailable = true`) **only when**:
1. `SupplierProduct`, `Product`, `Category`, `Unit`, `Supplier`, and `Origin` are all `isActive = true` and `deletedAt = null`.
2. An `Inventory` record exists.
3. At least one `ProductImage` exists with **exactly one** `isMain = true` image.

### 5.4. Inventory & Stock Operations
- **Auto-Initialization:** Creating a `SupplierProduct` automatically initializes an `Inventory` record (defaults: `stock = 0`, `minStock = 0`, `maxStock = 1000` if omitted).
- **Thresholds:** `stock >= 0`, `minStock >= 0`, `maxStock > 0`, `minStock <= maxStock`. `maxStock` is a warning threshold (stock may exceed it).
- **Derived Status:** `stock == 0` -> Out of stock; `stock > maxStock` -> Overstock; `stock <= minStock` -> Low stock; otherwise Sufficient stock.
- **Stock Deduction (`POST /internal/service/products/stock/deduct`):** Executed atomically in a transaction during checkout. Validates availability and `stock >= quantity` for every item; throws `INSUFFICIENT_STOCK` (409) and rolls back if any item lacks stock.
- **Stock Restoration (`POST /internal/service/products/stock/restore`):** Executed in a local transaction without an idempotency key in the MVP. `Order Service` is responsible for calling restore **at most once** per cancellation or checkout compensation.

---

## 6. Promotion Service (`promotion-service`)

### 6.1. Product Discount Campaigns
- Percentage-based discount (`discountPercent` 0–100) with unique immutable `code`, `applyToAll` flag, `startAt` (inclusive), and `endAt` (exclusive).
- **Non-Overlapping Rule:** At most **one** active, non-deleted campaign may be active at any given time across the entire system (time ranges of active campaigns must never overlap).
- **Calculation:** Rounded to nearest integer VND: `discountAmount = Math.round(originalLineAmount * discountPercent / 100)`.

### 6.2. Vouchers
- Fixed monetary discount (`discountAmount`) with unique immutable `code`, `minOrderAmount`, `usageLimit` (total), `perUserLimit`, `startAt` (inclusive), and `endAt` (exclusive). Public vouchers only.
- **Eligibility & Application:**
  - At most one voucher per order; can combine with an active product discount campaign.
  - `minOrderAmount` is evaluated against merchandise amount **after** product discounts and **before** shipping fee.
  - Voucher discount cannot exceed the remaining merchandise subtotal (`Order.totalAmount >= 0`). Vouchers never discount shipping fees.
- **Usage Tracking (`VoucherUsage`):**
  - Usage counts are derived from `ACTIVE` records (completed orders keep `ACTIVE` status).
  - Reserved atomically during checkout (`ACTIVE`) to prevent exceeding `usageLimit` or `perUserLimit` under concurrency.
  - Released (`status = RELEASED`, `releasedAt = now()`) if checkout fails after reservation or when an eligible order is cancelled.
  - Management may reduce `usageLimit` below current active usage; the voucher simply becomes ineligible for new orders until active usage drops below the new limit.

---

## 7. Shopping Cart & Order Service (`order-service`)

### 7.1. Shopping Cart
- One `Cart` per authenticated `CUSTOMER`. `CartItem` stores `(cartId, supplierProductId, quantity)` without price snapshots.
- Adding an existing item increments quantity. Quantities must be `> 0` and obey `Unit.allowDecimal`.
- Cart operations do **not** reserve stock. Unavailable items remain visible in the cart with a warning flag and cannot be checked out.
- **Partial Checkout:** Customer selects specific `CartItem` IDs; only purchased items are removed upon successful order creation.

### 7.2. Order Calculation & Snapshots
- Auto-generated immutable `orderCode` (`ORD-YYYYMMDD-XXXXXX`). Default `shippingFee = 0` VND in the MVP.
- `OrderItem` stores immutable purchase-time snapshots (`productName`, `supplierName`, `sku`, `unitName`, `costPrice`, `price`, `quantity`, `discountAmount`, `subTotal`).
- **Formulas:**
  - `OrderItem.subTotal = (price * quantity) - discountAmount`
  - `Order.subTotal = sum(price * quantity)`
  - `Order.productDiscountAmount = sum(OrderItem.discountAmount)`
  - `Order.totalAmount = max(0, Order.subTotal - Order.productDiscountAmount - Order.voucherDiscountAmount) + Order.shippingFee`

### 7.3. Checkout Orchestration (Compensating Transaction)
1. Validate customer cart items and fetch authoritative snapshots/availability from `product-service`.
2. Calculate product and voucher discounts via `promotion-service`.
3. Persist `Order` (`PENDING`) and `OrderItem` snapshots locally.
4. Deduct stock via `product-service` (`stock/deduct`).
5. Reserve voucher usage via `promotion-service` (if voucher applied).
6. Create payment record via `payment-service`.
7. Delete purchased `CartItem`s.
- **Compensation:** If step 4, 5, or 6 fails, roll back completed steps in reverse order (release voucher -> restore stock -> mark order `CANCELLED`).

### 7.4. Order Lifecycle & Cancellation
- **State Machine:** `PENDING` -> `CONFIRMED` -> `SHIPPING` -> `COMPLETED`; `PENDING` or `CONFIRMED` -> `CANCELLED`.
- **Transitions:**
  - `PENDING -> CONFIRMED` (Management): Requires `Payment.status == PAID` for `STRIPE`; allowed before payment for `COD`.
  - `CONFIRMED -> SHIPPING` (Management).
  - `SHIPPING -> COMPLETED` (Management): Requires `Payment.status == PAID` (for `COD`, management must confirm payment collection first).
- **Cancellation Permissions:**
  - `CUSTOMER`: Allowed only when `status == PENDING`.
  - `STAFF` / `ADMIN`: Allowed when `status` is `PENDING` or `CONFIRMED`.
- **Cancellation Side Effects:** Restore stock once (`product-service`), release voucher once (`promotion-service`), and cancel unpaid payment or trigger `REFUND_PENDING` for paid online orders (`payment-service`).

---

## 8. Payment Service (`payment-service`)
- **Ownership & Methods:** One `Payment` per `orderId`. Supports `COD` and `STRIPE` (currency: `VND`). Payment status (`PENDING`, `PAID`, `FAILED`, `CANCELLED`, `REFUND_PENDING`, `REFUNDED`) is independent of `Order.status`.
- **COD Flow:** Starts as `PENDING`. Management confirms cash collection -> records `PAYMENT` `SUCCESS` transaction -> sets `Payment.status = PAID`.
- **Online (`STRIPE`) Flow:** Supports Stripe PaymentIntent/webhook verification as well as sandbox/simulated confirmation, cancellation, and full refund endpoints (`PENDING` -> `PAID` -> `REFUND_PENDING` -> `REFUNDED`) for local demo environments without live Stripe keys.
- **Idempotency:** `PaymentTransaction` enforces unique `idempotencyKey` and `providerTransactionId` to prevent duplicate charges or duplicate refunds.

---

## 9. Out of Scope (MVP Boundary)
Do **not** implement without explicit `RULE-00` approval:
- Product reviews, loyalty points, personalized vouchers, multi-vendor splitting, multiple customer addresses, product variants, multiple warehouses, inventory movement/import logs, batch/expiry tracking, partial refunds, partial cancellations, return/exchange flows, shipment tracking, or dynamic RBAC.