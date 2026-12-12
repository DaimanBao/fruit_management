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

Use decimal arithmetic for monetary and quantity calculations.

Avoid floating-point arithmetic where precision is important.

The exact monetary rounding policy must be finalized before implementing financial calculations.

### 4.4. Timestamps

Common timestamp fields include:

- `createdAt`: Record creation time.
- `updatedAt`: Record modification time.
- `deletedAt`: Soft deletion time.
- `expiresAt`: Expiration time.
- `usedAt`: Verification usage time.
- `releasedAt`: Voucher usage release time.

Additional timestamps are used when required by specific business lifecycles.

Not every model requires every timestamp.

### 4.5. Relationships

Physical foreign keys are permitted only within the same service database.

Cross-service relationships use logical UUID references.

For example, `Account.userId` references `User.id` logically, but no physical foreign key exists between the Auth and User databases.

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

Deactivation temporarily prevents a record from participating in applicable business operations.

The record remains available for management and future reactivation.

Deactivation does not remove historical relationships.

### 5.4. Soft Deletion

Soft deletion preserves the record while marking it as deleted.

Deleted records must be excluded from normal business operations.

Management operations may retrieve deleted records when required for restoration.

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

Do not automatically restore or reactivate a record without the appropriate user action.

Do not introduce partial unique indexes or identifier reuse without approval.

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

Important fields:

| Field | Purpose |
|---|---|
| id | Authentication account identifier |
| userId | Logical reference to User Service |
| username | Unique login identifier |
| passwordHash | Hashed account password |
| role | Account authorization role |
| isActive | Account activation state |
| deletedAt | Account soft deletion timestamp |

Design constraints:

- `username` is unique.
- `userId` is unique.
- One authentication account is associated with one user profile.
- Account identifiers and usernames are immutable under the approved business design.
- Passwords must never be stored in plaintext.
- Profile information belongs to User Service.

Supported roles:

- `CUSTOMER`
- `STAFF`
- `ADMIN`

Roles are represented by an enum rather than separate role and permission tables.

### 6.4. RefreshToken

Important fields:

- `accountId`
- `tokenHash`
- `expiresAt`
- `revokedAt`
- `createdAt`

Design constraints:

- An account may have multiple refresh-token records.
- `tokenHash` is unique.
- Refresh tokens must be stored as hashes.
- Expired or revoked tokens must not be accepted.
- The physical relationship to Account uses cascading deletion.

Refresh-token rotation, expiration duration, and session management details must follow the approved authentication workflow.

### 6.5. OtpVerification

Important fields:

- `accountId`
- `target`
- `channel`
- `purpose`
- `codeHash`
- `attempts`
- `expiresAt`
- `usedAt`

The account reference is optional because registration verification may occur before an account exists.

Supported channels:

- `EMAIL`
- `SMS`

Supported purposes:

- `REGISTER`
- `VERIFY_EMAIL`
- `RESET_PASSWORD`
- `CHANGE_PASSWORD`
- `CHANGE_PHONE`
- `CHANGE_EMAIL`
- `LOGIN`

OTP verification must consider the intended target, purpose, account context, expiration, usage state, and attempt limits.

OTP codes must not be stored in plaintext.

### 6.6. OAuthAccount

Important fields:

- `accountId`
- `provider`
- `providerAccountId`

Currently supported provider:

- `GOOGLE`

Unique constraints:

- `(provider, providerAccountId)`
- `(accountId, provider)`

These constraints prevent the same external identity from being linked to multiple accounts and prevent multiple associations with the same provider for one account.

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

Design decisions:

- `email` is nullable and unique.
- `phone` is required but is not unique.
- Phone verification is required during registration.
- Only verified email addresses are stored.
- Authentication credentials are not stored in this database.
- Account roles and account activation status belong to Auth Service.
- The User model does not use the master-data soft deletion mechanism.

User Service maintains the authoritative profile identifier referenced by other services.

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

Represents product classification.

Important fields:

- `name`
- `isActive`
- `deletedAt`

The category name is unique.

One category may contain multiple products.

### 8.4. Unit

Represents a product measurement unit.

Important fields:

- `name`
- `allowDecimal`
- `isActive`
- `deletedAt`

The unit name is unique.

`allowDecimal` determines whether fractional product quantities are permitted.

The database quantity type supports decimal values, while the service must enforce the quantity rules associated with each unit.

### 8.5. Origin

Represents the origin of a supplier-specific product.

The origin name is unique.

Origin is associated with SupplierProduct rather than the generic Product model because different suppliers may provide products from different origins.

### 8.6. Supplier

Represents a business supplier.

Important fields:

- `code`
- `name`
- `contactName`
- `phone`
- `email`
- `address`

The supplier code is unique and immutable under the approved business design.

Supplier name, phone, and email are not individually unique in the current schema.

### 8.7. Product

Represents a generic product catalog entry.

Important fields:

- `name`
- `categoryId`
- `unitId`

Unique constraint:

`(name, categoryId, unitId)`

Product does not directly store:

- Supplier-specific selling prices.
- Supplier-specific cost prices.
- Inventory quantities.
- Product images.
- Supplier-specific origin.

These responsibilities belong to SupplierProduct and its related models.

Packaging differences may be represented through product names and units.

A separate product variant system is not part of the current design.

### 8.8. SupplierProduct

Represents an actual product offering supplied by a specific supplier.

Important fields:

- `productId`
- `supplierId`
- `originId`
- `sku`
- `description`
- `costPrice`
- `price`

Unique constraints:

- `sku`
- `(productId, supplierId)`

The same generic product may be supplied by multiple suppliers.

Each supplier-specific offering maintains independent prices, origin, description, images, and inventory.

Customers purchase a specific SupplierProduct rather than a generic Product.

The SKU is immutable under the approved business design.

### 8.9. ProductImage

Represents an image associated with SupplierProduct.

Important fields:

- `supplierProductId`
- `imageUrl`
- `isMain`
- `createdAt`

A SupplierProduct may have multiple images.

Only one image should be designated as the main image for an offering.

The current Prisma schema does not enforce main-image uniqueness through a database constraint. The service must enforce this rule consistently.

ProductImage records use physical deletion rather than soft deletion.

### 8.10. Inventory

Represents stock information for a specific SupplierProduct.

Important fields:

- `supplierProductId`
- `stock`
- `minStock`
- `maxStock`

The `supplierProductId` field is unique.

A SupplierProduct may have zero or one Inventory record.

Inventory is not shared between different suppliers.

Inventory constraints enforced by business logic:

- Stock must not be negative.
- Minimum stock must not be negative.
- Maximum stock must be greater than zero.
- Minimum stock must not exceed maximum stock.

Maximum stock is a management threshold rather than a strict storage limit.

Inventory status is derived from current stock and thresholds instead of being stored as a separate database field.

Inventory records do not use the master-data soft deletion mechanism.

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

Important fields:

- `userId`
- `createdAt`
- `updatedAt`

The `userId` field is unique.

Each user may have at most one shopping cart.

The user reference is logical and belongs to User Service.

### 9.4. CartItem

Important fields:

- `cartId`
- `supplierProductId`
- `quantity`

Unique constraint:

`(cartId, supplierProductId)`

The same SupplierProduct cannot appear as multiple separate records within one cart.

CartItem stores quantity and product identity rather than permanent price snapshots.

Current prices, promotions, and product availability must be obtained from the responsible services.

CartItem records use physical deletion.

### 9.5. Order

Represents a confirmed order record created through the checkout process, initially using the `PENDING` lifecycle status.

Important fields:

- `orderCode`
- `userId`
- `customerName`
- `customerPhone`
- `shippingAddress`
- `note`
- `status`
- `subTotal`
- `productDiscountAmount`
- `voucherDiscountAmount`
- `voucherId`
- `voucherCode`
- `shippingFee`
- `totalAmount`
- `cancelReason`

The order code is unique and immutable.

Supported order statuses:

- `PENDING`
- `CONFIRMED`
- `SHIPPING`
- `COMPLETED`
- `CANCELLED`

Lifecycle timestamps:

- `confirmedAt`
- `shippedAt`
- `completedAt`
- `cancelledAt`

Order records do not use soft deletion.

Cancellation is represented by the order lifecycle rather than record deletion.

### 9.6. OrderItem

Stores the purchased product information as a historical snapshot.

Important fields:

| Field | Purpose |
|---|---|
| supplierProductId | Original product offering identifier |
| productId | Original generic product identifier |
| productName | Product name at purchase time |
| supplierId | Original supplier identifier |
| supplierName | Supplier name at purchase time |
| sku | Product SKU at purchase time |
| unitName | Measurement unit at purchase time |
| costPrice | Unit cost at purchase time |
| price | Original unit selling price |
| quantity | Purchased quantity |
| discountAmount | Product discount applied to the line |
| subTotal | Line amount after product discount |

Unique constraint:

`(orderId, supplierProductId)`

OrderItem records preserve historical purchase information even when the original product, supplier, price, or unit changes.

Existing order snapshots must not be recalculated using current catalog data.

### 9.7. Financial Data Structure

The order financial summary follows:

```text
Order.subTotal
    = Sum of original line amounts

Order.productDiscountAmount
    = Sum of product-level discount amounts

Order.totalAmount
    = Order.subTotal
    - Order.productDiscountAmount
    - Order.voucherDiscountAmount
    + Order.shippingFee
```

For each order item:

```text
OrderItem.subTotal
    = OrderItem.price × OrderItem.quantity
    - OrderItem.discountAmount
```

Exact rounding and voucher allocation policies remain to be finalized.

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

Important fields:

- `orderId`
- `method`
- `status`
- `amount`
- `currency`
- `expiresAt`
- `paidAt`
- `cancelledAt`
- `refundedAt`

The `orderId` field is unique.

An order may have at most one Payment record.

The order reference is logical and belongs to Order Service.

Supported payment methods:

- `COD`
- `STRIPE`

Supported payment statuses:

- `PENDING`
- `PAID`
- `FAILED`
- `CANCELLED`
- `REFUND_PENDING`
- `REFUNDED`

The default currency is `VND`.

Payment amount represents the amount payable for the associated order.

Payment status is independent of order status.

### 10.4. PaymentTransaction

Important fields:

- `paymentId`
- `type`
- `status`
- `amount`
- `providerTransactionId`
- `idempotencyKey`
- `failureReason`
- `processedBy`
- `processedAt`

Supported transaction types:

- `PAYMENT`
- `REFUND`

Supported transaction statuses:

- `PENDING`
- `SUCCESS`
- `FAILED`
- `CANCELLED`

Unique constraints:

- `providerTransactionId`, when present.
- `idempotencyKey`.

One Payment may contain multiple transaction records.

The optional `processedBy` field logically references the responsible user.

Transaction records support payment attempts, provider references, refund processing, and idempotent operations.

Sensitive card information and external provider credentials must not be stored in these models.

Payment and PaymentTransaction records do not use soft deletion.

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

Important fields:

- `code`
- `name`
- `description`
- `discountPercent`
- `applyToAll`
- `startAt`
- `endAt`
- `isActive`
- `deletedAt`

The campaign code is unique.

The campaign supports two application scopes:

- All eligible supplier-specific product offerings.
- Explicitly selected supplier-specific product offerings.

When `applyToAll` is true, explicit ProductDiscountItem records are not required.

When `applyToAll` is false, the campaign must contain at least one selected offering.

Campaign availability is derived from activation state, deletion state, and the configured time range.

The current business design permits only one applicable product discount campaign at a time across the system.

The service must enforce campaign overlap restrictions.

### 11.4. ProductDiscountItem

Important fields:

- `productDiscountId`
- `supplierProductId`
- `createdAt`

Unique constraint:

`(productDiscountId, supplierProductId)`

The supplier-specific product reference is logical and belongs to Product Service.

ProductDiscountItem records use physical deletion when campaign membership changes.

### 11.5. Voucher

Important fields:

- `code`
- `name`
- `description`
- `discountAmount`
- `minOrderAmount`
- `usageLimit`
- `perUserLimit`
- `startAt`
- `endAt`
- `isActive`
- `deletedAt`

The voucher code is unique and immutable.

Vouchers provide fixed monetary discounts.

The model supports:

- Total usage limits.
- Per-user usage limits.
- Minimum order amount requirements.
- Validity periods.
- Activation and soft deletion.

Voucher availability is derived from its configuration and usage records.

A separate stored usage counter is not part of the current design.

### 11.6. VoucherUsage

Important fields:

- `voucherId`
- `userId`
- `orderId`
- `discountAmount`
- `status`
- `createdAt`
- `releasedAt`

Supported statuses:

- `ACTIVE`
- `RELEASED`

Unique constraint:

`(voucherId, orderId)`

`ACTIVE` represents usage that currently consumes voucher availability, including usage associated with completed orders.

`RELEASED` represents usage released following an applicable failure or cancellation.

Usage records are preserved rather than physically deleted.

Voucher usage limits must be enforced safely under concurrent checkout operations.

The current unique constraint prevents duplicate usage of the same voucher for the same order.

The rule allowing only one voucher per order must additionally be enforced by the responsible business services.

## 12. Cross-Service Logical Relationships

The following relationships exist logically across service databases.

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

These references are not physical foreign keys.

Cross-service relationships must be validated through internal APIs and appropriate business workflows.

Do not create direct database connections between services to enforce these relationships.

## 13. Historical Data and Snapshots

Transactional records must preserve relevant historical business information.

Examples include:

- Customer name, phone number, and shipping address stored in Order.
- Product name, supplier name, SKU, unit, cost price, and selling price stored in OrderItem.
- Applied product and voucher discounts.
- Payment amounts and transaction results.
- Voucher usage discount amounts.

Historical snapshots intentionally duplicate selected information from other business domains.

This duplication preserves transaction accuracy and historical reporting.

Changes to current profile, product, supplier, price, or promotion information must not rewrite historical transaction data.

## 14. Data Integrity and Concurrency

Database constraints and business validation must complement each other.

### 14.1. Database-Level Integrity

The current Prisma schemas define:

- Primary keys.
- Unique constraints.
- Local foreign keys.
- Required and optional fields.
- Data types.
- Indexes.
- Referential actions.

### 14.2. Application-Level Integrity

Business services must enforce rules that are not fully represented by the current database constraints.

Examples include:

- Valid soft deletion state combinations.
- Non-negative stock.
- Valid inventory thresholds.
- Valid product prices and quantities.
- Main product image uniqueness.
- Valid order status transitions.
- Promotion time-range validity.
- Product discount campaign overlap restrictions.
- Voucher usage limits.
- One voucher per order.
- Cross-service reference validity.

Do not assume that Prisma field definitions alone enforce all business rules.

### 14.3. Concurrent Operations

Pay particular attention to concurrent operations involving:

- Inventory deduction and restoration.
- Voucher usage reservation and release.
- Order status transitions.
- Payment processing.
- Refund processing.
- OTP verification.
- Refresh-token operations.

Use appropriate local database transactions and concurrency controls.

A read followed by an unprotected write must not be assumed to provide concurrency safety.

Cross-service consistency follows the compensating transaction architecture defined in `architecture.md`.

Any additional database structures required for concurrency, idempotency, or recovery must follow the approved change process.

## 15. Indexing Strategy

The existing Prisma schemas define indexes for commonly accessed relationships and business queries.

Examples include:

- Account-related authentication records.
- OTP target and purpose.
- Product category and unit references.
- Supplier and origin references.
- Order user identifiers and statuses.
- Order creation and completion timestamps.
- Payment statuses.
- Promotion validity periods.
- Voucher usage lookups.

Use existing indexes appropriately.

Additional indexes should be proposed based on actual query requirements rather than speculative optimization.

Do not add, remove, or modify approved indexes without following RULE-00.

## 16. Database Migrations

Each business service maintains its own Prisma migrations.

Common development commands:

```bash
npm run db:generate
npm run db:migrate
npm run db:studio
```

To apply existing committed migrations:

```bash
npx prisma migrate deploy
```

Migration rules:

- Inspect the current schema and migration history before proposing changes.
- Do not modify approved schemas without human review and acceptance.
- Do not create migrations for unapproved schema changes.
- Review migration SQL and potential data impact.
- Preserve existing data unless destructive changes are explicitly authorized.
- Do not rewrite previously applied migrations without approval.
- Do not execute destructive database reset commands without explicit authorization.

Generated Prisma Client files must not be committed to the repository.

Each service generates its own Prisma Client from its corresponding schema.

## 17. Database Seeding

Development seed data should support consistent testing and demonstration across services.

Seed data may include:

- User profiles and authentication accounts.
- Product categories, units, and origins.
- Suppliers and supplier-specific products.
- Inventory records.
- Product discount campaigns.
- Vouchers.
- Sample orders and payment records where appropriate.

Cross-service seed data must use consistent logical identifiers.

Seed operations must respect data ownership and dependency ordering.

The exact seeding strategy, sample data, and execution workflow remain to be finalized.

## 18. Current Design Scope

The current database design does not include dedicated models for:

- Dynamic roles and permissions.
- Access-token blacklists.
- Login history.
- Multiple saved shipping addresses.
- Product variants.
- Inventory movement history.
- Purchase import history.
- Product price history.
- Order status history.
- Return management.
- Shipment tracking.
- Dynamic payment methods.
- Payment disputes.
- Dedicated webhook event storage.
- Personalized vouchers.
- Promotion configuration history.

These models are intentionally outside the current baseline design.

They may be proposed if justified by actual business or technical requirements.

Do not introduce additional models merely because they are commonly used in larger e-commerce systems.

## 19. Pending Design Decisions

The following details require further clarification during business implementation:

- Monetary rounding rules.
- Shipping fee calculation.
- Voucher discount allocation for financial reporting.
- Zero-value order handling.
- Inventory operation idempotency.
- Durable cross-service compensation tracking.
- Payment webhook deduplication and recovery.
- OTP expiration and attempt policies.
- Refresh-token expiration and rotation policies.
- Supplier duplicate detection.
- Exact database seeding workflow.

These pending decisions do not authorize independent schema modifications.

## 20. Related Documentation

- `README.MD` — Project overview and development setup.
- `AGENTS.md` — Development rules and mandatory approval process.
- `architecture.md` — Service architecture and communication.
- `business-rules.md` — Business requirements and workflows.
- `api-conventions.md` — API contracts and standards.
- `project-conventions.md` — Development conventions.

## Final Principle

Maintain a database design that accurately represents approved business requirements while preserving data integrity, clear ownership, and historical correctness.

Prefer straightforward data models over unnecessary abstractions.

Database improvements are encouraged, but every change to an approved database design requires explicit human review and acceptance.
