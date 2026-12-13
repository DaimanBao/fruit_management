# Database Design — SOA Fruit Management

## 1. Overview

SOA Fruit Management follows the Database per Service principle.

Each business service owns an independent PostgreSQL database and is responsible for managing its own data, relationships, constraints, and migrations.

The database design prioritizes:

- Clear data ownership.
- Data integrity and consistency.
- Appropriate normalization.
- Explicit relationships.
- Historical data preservation.
- Practical and maintainable business models.
- Minimal unnecessary complexity.

Database design improvements are encouraged but must follow `RULE-00 — Flexibility & Mandatory Human Approval` defined in `AGENTS.md`.

## 2. Source of Truth

The Prisma schema of each service is the authoritative definition of its database structure.

| Service | Schema Location |
|---|---|
| Auth | `backend/services/auth-service/prisma/schema.prisma` |
| User | `backend/services/user-service/prisma/schema.prisma` |
| Product | `backend/services/product-service/prisma/schema.prisma` |
| Order | `backend/services/order-service/prisma/schema.prisma` |
| Payment | `backend/services/payment-service/prisma/schema.prisma` |
| Promotion | `backend/services/promotion-service/prisma/schema.prisma` |

This document explains the purpose, relationships, constraints, and design decisions behind those schemas.

If the Prisma schema, migration history, and approved documentation conflict, investigate the discrepancy and request clarification before making changes.

Do not silently modify one source to match another.

## 3. Database Overview

| Service | Database | Models |
|---|---|---:|
| Auth Service | `fruit_auth_db` | 4 |
| User Service | `fruit_user_db` | 1 |
| Product Service | `fruit_product_db` | 8 |
| Order Service | `fruit_order_db` | 4 |
| Payment Service | `fruit_payment_db` | 2 |
| Promotion Service | `fruit_promotion_db` | 4 |
| **Total** | **6 databases** | **23** |

All six logical databases are hosted within a single PostgreSQL 17 Docker container during local development.

The API Gateway and shared package do not own business databases.

## 4. General Database Conventions

### 4.1. Identifiers

- All business models use UUID primary keys.
- Primary key fields are named `id`.
- Related entity identifiers use descriptive names such as `userId`, `productId`, and `orderId`.
- Internal UUIDs are separate from human-readable business codes.
- Business codes and primary identifiers must not be changed arbitrarily.

### 4.2. Naming Conventions

- Prisma models use PascalCase.
- Model fields use camelCase.
- Enum values use UPPER_SNAKE_CASE.
- Timestamp fields use the `At` suffix.
- Relationship identifiers use the `Id` suffix.

Examples:

- `SupplierProduct`
- `supplierProductId`
- `createdAt`
- `deletedAt`
- `REFUND_PENDING`

### 4.3. Data Types

| Data Category | Database Type |
|---|---|
| Primary and related identifiers | UUID |
| Monetary values | Decimal(18, 2) |
| Product quantities | Decimal(12, 3) |
| Discount percentages | Decimal(5, 2) |
| Status flags | Boolean |
| Fixed business states | Enum |
| Date and time values | DateTime |
| Text fields | VarChar with appropriate limits |

Use decimal arithmetic for monetary and quantity calculations. Monetary discounts in VND are rounded to the nearest integer (`Math.round`).

### 4.4. Timestamps

Common timestamp fields include:

- `createdAt`: Record creation time.
- `updatedAt`: Record modification time.
- `deletedAt`: Soft deletion time.
- `expiresAt`: Expiration time.
- `usedAt`: Verification usage time.
- `releasedAt`: Voucher usage release time.

### 4.5. Relationships

Physical foreign keys are permitted only within the same service database.

Cross-service relationships use logical UUID references. For example, `Account.userId` references `User.id` logically, without a physical foreign key between the Auth and User databases.

The responsible services must validate cross-service relationships through internal APIs.

## 5. Record Lifecycle and Soft Deletion

### 5.1. Master Data Lifecycle

Models supporting activation and soft deletion use the combination of `isActive` and `deletedAt`.

| State | isActive | deletedAt |
|---|---|---|
| Active | true | null |
| Inactive | false | null |
| Deleted | false | Not null |

The combination of `isActive = true` and a non-null `deletedAt` is invalid.

### 5.2. Models Supporting Soft Deletion

- Account
- Category
- Unit
- Origin
- Supplier
- Product
- SupplierProduct
- ProductDiscount
- Voucher

Other models follow their own lifecycle requirements.

### 5.3. Deactivation

Deactivation temporarily prevents a record from participating in applicable business operations. The record remains available for management and future reactivation without removing historical relationships.

### 5.4. Soft Deletion

Soft deletion preserves the record while marking it as deleted. Deleted records must be excluded from normal business operations. Management operations may retrieve deleted records when required for restoration.

### 5.5. Restoration

Restoration must:

- Preserve the original record identifier.
- Preserve the original creation timestamp.
- Clear `deletedAt`.
- Set `isActive` to true.
- Validate required dependencies before restoration.

Restoring a record must not automatically restore its related records.

### 5.6. Unique Constraints and Deleted Records

Unique constraints apply to all records, including inactive and soft-deleted records.

When a conflicting record already exists:

| Existing Record | Expected Handling |
|---|---|
| Active | Reject the duplicate operation |
| Inactive | Suggest reactivation |
| Deleted | Suggest restoration |

Do not automatically restore or reactivate a record without the appropriate user action. Do not introduce partial unique indexes or identifier reuse without approval.

## 6. Auth Database

Database: `fruit_auth_db`

Auth Service owns authentication credentials, account roles, authentication sessions, OTP verification, and external account associations.

### 6.1. Models

| Model | Purpose |
|---|---|
| Account | Authentication identity and account status |
| RefreshToken | Refresh-token sessions |
| OtpVerification | OTP verification challenges |
| OAuthAccount | External authentication associations |

### 6.2. Entity Relationships

```mermaid
erDiagram
    Account ||--o{ RefreshToken : owns
    Account o|--o{ OtpVerification : associates
    Account ||--o{ OAuthAccount : links
```

### 6.3. Account

Important fields: `id`, `userId`, `username`, `passwordHash`, `role`, `isActive`, `deletedAt`.

- `username` and `userId` are unique.
- One authentication account is associated with one user profile.
- Account identifiers and usernames are immutable.
- Passwords must never be stored in plaintext.
- Supported roles: `CUSTOMER`, `STAFF`, `ADMIN`.

### 6.4. RefreshToken

Important fields: `accountId`, `tokenHash`, `expiresAt`, `revokedAt`, `createdAt`.

- An account may have multiple refresh-token records; `tokenHash` is unique.
- Refresh tokens are stored as SHA-256 hashes; expired or revoked tokens are rejected.
- Physical relationship to `Account` uses cascading deletion.

### 6.5. OtpVerification

Important fields: `accountId`, `target`, `channel`, `purpose`, `codeHash`, `attempts`, `expiresAt`, `usedAt`.

- `accountId` is optional because registration verification occurs before an account exists.
- Channels: `EMAIL`, `SMS`.
- Purposes: `REGISTER`, `VERIFY_EMAIL`, `RESET_PASSWORD`, `CHANGE_PASSWORD`, `CHANGE_PHONE`, `CHANGE_EMAIL`, `LOGIN`.
- OTP codes are stored as HMAC-SHA256 hashes, never in plaintext.

### 6.6. OAuthAccount

Important fields: `accountId`, `provider` (`GOOGLE`), `providerAccountId`.

- Unique constraints: `(provider, providerAccountId)` and `(accountId, provider)`.

## 7. User Database

Database: `fruit_user_db`

User Service owns personal information independently of authentication credentials.

### 7.1. Models

| Model | Purpose |
|---|---|
| User | User profile and personal information |

### 7.2. User

| Field | Required | Purpose |
|---|---|---|
| id | Yes | User identifier |
| displayName | Yes | Public display name |
| email | No | Verified email address |
| phone | Yes | Verified phone number |
| address | No | Default address |
| image | No | Profile image URL |
| createdAt | Yes | Creation timestamp |
| updatedAt | Yes | Modification timestamp |

- `email` is nullable and unique; only verified email addresses are stored.
- `phone` is required but is not unique across users.
- `User` does not use the master-data soft deletion mechanism.

## 8. Product Database

Database: `fruit_product_db`

Product Service owns product catalog data, supplier-specific offerings, product images, and inventory.

### 8.1. Models

| Model | Purpose |
|---|---|
| Category | Product classification |
| Unit | Product measurement unit |
| Origin | Product origin |
| Supplier | Supplier information |
| Product | Generic product catalog |
| SupplierProduct | Supplier-specific product offering |
| ProductImage | Product offering images |
| Inventory | Stock and inventory thresholds |

### 8.2. Entity Relationships

```mermaid
erDiagram
    Category ||--o{ Product : classifies
    Unit ||--o{ Product : measures
    Product ||--o{ SupplierProduct : provides
    Supplier ||--o{ SupplierProduct : supplies
    Origin ||--o{ SupplierProduct : identifies
    SupplierProduct ||--o{ ProductImage : contains
    SupplierProduct ||--o| Inventory : owns
```

### 8.3. Category

Important fields: `name` (unique), `isActive`, `deletedAt`. One category may contain multiple products.

### 8.4. Unit

Important fields: `name` (unique), `allowDecimal`, `isActive`, `deletedAt`. `allowDecimal` determines whether fractional product quantities are permitted.

### 8.5. Origin

Important fields: `name` (unique), `isActive`, `deletedAt`. Associated with `SupplierProduct` rather than generic `Product`.

### 8.6. Supplier

Represents a business supplier.

- Important fields: `code`, `name`, `contactName`, `phone`, `email`, `address`, `isActive`, `deletedAt`.
- `code` is provided upon creation, unique, and strictly immutable afterward.
- `name`, `phone`, and `email` are not individually unique in the current schema.

### 8.7. Product

Represents a generic product catalog entry.

- Important fields: `name`, `categoryId`, `unitId`, `isActive`, `deletedAt`.
- Unique constraint: `(name, categoryId, unitId)`.
- Packaging differences are represented through distinct product names and units rather than a separate variant model.

### 8.8. SupplierProduct

Represents an actual product offering supplied by a specific supplier.

- Important fields: `productId`, `supplierId`, `originId`, `sku`, `description`, `costPrice`, `price`, `isActive`, `deletedAt`.
- Unique constraints: `sku` and `(productId, supplierId)`.
- `sku` may be optionally provided at creation (auto-generated if omitted) and is strictly immutable afterward.
- Each offering maintains independent prices, origin, description, images, and inventory. Customers purchase a specific `SupplierProduct`.

### 8.9. ProductImage

Represents an image associated with `SupplierProduct`.

- Important fields: `supplierProductId`, `imageUrl`, `isMain`, `createdAt`.
- Accepts direct `imageUrl` strings in the MVP and uses physical deletion.
- Service transactions enforce that an available offering has at least one image and exactly one `isMain = true` image. Deleting the current `isMain = true` image automatically promotes the oldest remaining image (`createdAt` ascending) to `isMain = true`.

### 8.10. Inventory

Represents stock information for a specific `SupplierProduct`.

- Important fields: `supplierProductId` (unique), `stock`, `minStock`, `maxStock`.
- Automatically initialized when creating a `SupplierProduct` (defaults: `stock = 0`, `minStock = 0`, `maxStock = 1000` if omitted).
- Constraints: `stock >= 0`, `minStock >= 0`, `maxStock > 0`, `minStock <= maxStock`.
- `maxStock` is a management warning threshold rather than a strict capacity limit. Inventory status (`Out of stock`, `Low stock`, `Overstock`, `Sufficient stock`) is derived dynamically.
- Stock restoration runs inside a local transaction without an idempotency key in the MVP; callers must invoke restoration at most once per cancellation/compensation.

## 9. Order Database

Database: `fruit_order_db`

Order Service owns shopping carts, orders, order items, and historical purchase information.

### 9.1. Models

| Model | Purpose |
|---|---|
| Cart | User shopping cart |
| CartItem | Supplier-specific product in a cart |
| Order | Order information and financial summary |
| OrderItem | Historical order line item |

### 9.2. Entity Relationships

```mermaid
erDiagram
    Cart ||--o{ CartItem : contains
    Order ||--o{ OrderItem : contains
```

### 9.3. Cart

Important fields: `userId` (unique), `createdAt`, `updatedAt`. Each user has at most one shopping cart.

### 9.4. CartItem

Important fields: `cartId`, `supplierProductId`, `quantity`.

- Unique constraint: `(cartId, supplierProductId)`.
- Stores quantity and product identity rather than permanent price snapshots. Uses physical deletion.

### 9.5. Order

Important fields: `orderCode` (unique, immutable), `userId`, `customerName`, `customerPhone`, `shippingAddress`, `note`, `status`, `subTotal`, `productDiscountAmount`, `voucherDiscountAmount`, `voucherId`, `voucherCode`, `shippingFee`, `totalAmount`, `cancelReason`, `confirmedAt`, `shippedAt`, `completedAt`, `cancelledAt`.

- Supported statuses: `PENDING`, `CONFIRMED`, `SHIPPING`, `COMPLETED`, `CANCELLED`.
- Order records do not use soft deletion.

### 9.6. OrderItem

Stores purchased product information as an immutable historical snapshot: `supplierProductId`, `productId`, `productName`, `supplierId`, `supplierName`, `sku`, `unitName`, `costPrice`, `price`, `quantity`, `discountAmount`, `subTotal`.

- Unique constraint: `(orderId, supplierProductId)`.

### 9.7. Financial Data Structure

```text
OrderItem.subTotal = (OrderItem.price × OrderItem.quantity) - OrderItem.discountAmount
Order.subTotal = Sum of original line amounts
Order.productDiscountAmount = Sum of product-level discount amounts
Order.totalAmount = max(0, Order.subTotal - Order.productDiscountAmount - Order.voucherDiscountAmount) + Order.shippingFee
```

Default `shippingFee` is `0` VND in the MVP.

## 10. Payment Database

Database: `fruit_payment_db`

Payment Service owns payment records, payment transactions, and refund information.

### 10.1. Models

| Model | Purpose |
|---|---|
| Payment | Overall payment state of an order |
| PaymentTransaction | Individual payment or refund operation |

### 10.2. Entity Relationships

```mermaid
erDiagram
    Payment ||--o{ PaymentTransaction : records
```

### 10.3. Payment

Important fields: `orderId` (unique), `method` (`COD`, `STRIPE`), `status` (`PENDING`, `PAID`, `FAILED`, `CANCELLED`, `REFUND_PENDING`, `REFUNDED`), `amount`, `currency` (default `VND`), `expiresAt`, `paidAt`, `cancelledAt`, `refundedAt`.

- Payment status is independent of order status.

### 10.4. PaymentTransaction

Important fields: `paymentId`, `type` (`PAYMENT`, `REFUND`), `status` (`PENDING`, `SUCCESS`, `FAILED`, `CANCELLED`), `amount`, `providerTransactionId` (unique when present), `idempotencyKey` (unique), `failureReason`, `processedBy`, `processedAt`.

- Sensitive card information and provider secrets are never stored.

## 11. Promotion Database

Database: `fruit_promotion_db`

Promotion Service owns product discount campaigns, vouchers, and voucher usage records.

### 11.1. Models

| Model | Purpose |
|---|---|
| ProductDiscount | Percentage-based discount campaign |
| ProductDiscountItem | Product offering associated with a campaign |
| Voucher | Fixed-amount order discount |
| VoucherUsage | Voucher usage and release tracking |

### 11.2. Entity Relationships

```mermaid
erDiagram
    ProductDiscount ||--o{ ProductDiscountItem : applies
    Voucher ||--o{ VoucherUsage : tracks
```

### 11.3. ProductDiscount

Important fields: `code` (unique, immutable), `name`, `description`, `discountPercent`, `applyToAll`, `startAt`, `endAt`, `isActive`, `deletedAt`.

- At most one active, non-deleted campaign may be active at any given time across the entire system (no overlapping time ranges).

### 11.4. ProductDiscountItem

Important fields: `productDiscountId`, `supplierProductId`, `createdAt`. Unique constraint: `(productDiscountId, supplierProductId)`. Uses physical deletion when campaign membership changes.

### 11.5. Voucher

Important fields: `code` (unique, immutable), `name`, `description`, `discountAmount`, `minOrderAmount`, `usageLimit`, `perUserLimit`, `startAt`, `endAt`, `isActive`, `deletedAt`.

- Usage counts are derived dynamically from `ACTIVE` `VoucherUsage` records.

### 11.6. VoucherUsage

Important fields: `voucherId`, `userId`, `orderId`, `discountAmount`, `status` (`ACTIVE`, `RELEASED`), `createdAt`, `releasedAt`.

- Unique constraint: `(voucherId, orderId)`.
- Preserved historically (never physically deleted).

## 12. Cross-Service Logical Relationships

| Source Field | Referenced Entity |
|---|---|
| Account.userId | User.id |
| Cart.userId | User.id |
| CartItem.supplierProductId | SupplierProduct.id |
| Order.userId | User.id |
| Order.voucherId | Voucher.id |
| OrderItem.supplierProductId | SupplierProduct.id |
| OrderItem.productId | Product.id |
| OrderItem.supplierId | Supplier.id |
| Payment.orderId | Order.id |
| PaymentTransaction.processedBy | User.id |
| ProductDiscountItem.supplierProductId | SupplierProduct.id |
| VoucherUsage.userId | User.id |
| VoucherUsage.orderId | Order.id |

Cross-service relationships use logical UUIDs validated via internal APIs, with no physical cross-database foreign keys.

## 13. Data Integrity, Concurrency & Migrations

- **Transactions & Concurrency:** Local database transactions and atomic updates protect stock deduction/restoration, voucher reservation/release, payment/refund transitions, main-image selection, OTP consumption, and refresh-token rotation.
- **Prisma Migrations:** Each service maintains its own migrations under `prisma/migrations/`. Do not modify approved schemas or generate new schema-changing migrations without explicit `RULE-00` approval. Generated Prisma Client files (`src/generated/prisma/`) must not be committed.
- **Out-of-Scope Models:** Do not introduce dedicated tables for dynamic RBAC, token blacklists, login history, multiple addresses, product variants, inventory movement/import logs, price/order status history, returns, shipment tracking, webhook event logs, or personalized vouchers without explicit approval.

## 14. Related Documentation

- `README.MD` — Project overview and development setup.
- `AGENTS.md` — AI development rules and mandatory approval process.
- `architecture.md` — Service architecture and communication.
- `business-rules.md` — Finalized business requirements and MVP rules.
- `api-conventions.md` — API contracts and standards.
- `project-conventions.md` — Development conventions.