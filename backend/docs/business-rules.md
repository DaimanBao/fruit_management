# Business Rules — SOA Fruit Management

## 1. Purpose

This document defines the business requirements, constraints, lifecycle rules, and expected behavior of SOA Fruit Management.

It serves as the business reference for frontend and backend implementation.

The system operates as a fruit retailer that purchases products from multiple suppliers and sells them to customers.

It is not a multi-vendor marketplace.

All business rules are governed by `RULE-00 — Flexibility & Mandatory Human Approval` defined in `AGENTS.md`.

Agents may propose improvements but must not independently change approved business behavior.

## 2. General Business Principles

### 2.1. Business Authority

- Backend services are responsible for enforcing business rules.
- Frontend validation improves user experience but does not replace backend validation.
- Each service is authoritative for the data and business operations it owns.
- Cross-service operations must respect service boundaries.
- Business decisions must not be inferred solely from database field definitions.

### 2.2. Data Integrity

- Validate input before executing business operations.
- Validate the existence and availability of required entities.
- Enforce resource ownership and authorization.
- Prevent invalid state transitions.
- Prevent duplicate business operations.
- Preserve historical transaction information.
- Handle concurrent operations safely.

### 2.3. Business Identifiers

Human-readable business identifiers include:

- Username.
- Supplier code.
- Product SKU.
- Order code.
- Product discount campaign code.
- Voucher code.

These identifiers must remain unique according to their respective database constraints.

Identifiers designated as immutable must not be changed after creation.

### 2.4. Master Data Lifecycle

Master data supporting activation and soft deletion has three states:

| State | isActive | deletedAt |
|---|---|---|
| Active | true | null |
| Inactive | false | null |
| Deleted | false | Not null |

Inactive and deleted records must not participate in new business operations where active records are required.

Historical relationships must remain accessible.

When creating a record that conflicts with an existing unique value:

- Active record: reject the duplicate.
- Inactive record: suggest reactivation.
- Deleted record: suggest restoration.

Restoration requires an explicit management action.

Restoration must preserve the original identifier and creation timestamp, validate dependencies, clear the deletion timestamp, and reactivate the record.

Restoring a record must not automatically restore its dependencies.

Transactional records follow their own business lifecycle rather than the master-data deletion mechanism.

## 3. Roles and Access Control

### 3.1. Supported Roles

| Role | General Responsibility |
|---|---|
| CUSTOMER | Shopping and personal account management |
| STAFF | Operational management |
| ADMIN | Administrative and system management |

Roles are fixed and are not dynamically configurable in the current project scope.

### 3.2. Guest Access

Unauthenticated visitors may access public functionality, including:

- Product browsing.
- Product searching and filtering.
- Product details.
- Publicly available promotions.
- Customer registration and authentication.

Authentication is required for:

- Shopping cart operations.
- Checkout.
- Order placement.
- Personal order history.
- Personal account management.

### 3.3. Customer Access

Customers may access their own resources and perform permitted shopping operations.

Customers must not access another customer's private information, cart, orders, or payment records.

### 3.4. Management Access

Management functionality is restricted to authorized STAFF and ADMIN accounts.

STAFF accounts must not perform administrator-only account management operations.

The detailed role permission matrix must be finalized before implementing management authorization.

### 3.5. Independent Sessions

Client and Management authentication sessions are independent.

A user may maintain a Client session and a Management session simultaneously in the same browser.

Logging out of one application area must not automatically terminate the other session.

## 4. Auth Service Business Rules

### 4.1. Account Ownership

Each Account is associated with exactly one User profile through `userId`.

Auth Service owns:

- Username.
- Password hash.
- Account role.
- Account status.
- Authentication sessions.
- OTP verification.
- OAuth associations.

User profile information belongs to User Service.

### 4.2. Customer Registration

Customer registration requires:

- Username.
- Password.
- Display name.
- Phone number.
- Successful phone OTP verification.

Registration rules:

- Username must be unique.
- Username is immutable after registration.
- Username normalization and validation must be applied consistently.
- Passwords must be securely hashed.
- Phone verification must be completed before registration succeeds.
- Email is optional.
- Public registration creates a CUSTOMER account.
- Public registration must not allow the caller to assign STAFF or ADMIN roles.

Registration involves both Auth Service and User Service.

If registration fails after one service has completed its operation, the system must handle the partial failure through the approved cross-service consistency strategy.

The exact operation ordering and compensation implementation must be finalized before implementation.

### 4.3. Staff and Administrator Accounts

STAFF accounts are created through authorized administrative operations.

STAFF accounts cannot be created through public customer registration.

The initial ADMIN account provisioning strategy and subsequent administrator creation policy remain to be finalized.

### 4.4. Username and Password Authentication

Users authenticate using their username and password.

Authentication must verify:

- Account existence.
- Password correctness.
- Account activation state.
- Account deletion state.
- Eligibility for the requested application area.

Inactive and deleted accounts must not establish new authenticated sessions.

Authentication failures must not expose sensitive account information.

Login requires an SMS OTP after password verification. The Auth Service checks
account eligibility and the current verified phone before completing login.
See the [Core Authentication contract](auth-service.md) for session rules.

### 4.5. Authentication Tokens

The system uses access tokens and refresh tokens.

Rules:

- Auth Service issues authentication tokens.
- Refresh tokens are stored as hashes.
- Expired and revoked refresh tokens must not be accepted.
- Multiple authentication sessions are supported.
- Client and Management sessions must remain independent.
- Access-token authentication is centralized at the API Gateway.

Access tokens expire after 15 minutes. Refresh tokens expire after seven days,
with a new seven-day lifetime on rotation. Logout revokes the presented refresh
token. A previously issued access token remains valid until its own expiration.

A dedicated access-token blacklist is not part of the current baseline.

### 4.6. OTP Verification

Supported OTP channels:

- SMS.
- Email.

Supported OTP purposes:

| Purpose | Description |
|---|---|
| REGISTER | Customer registration |
| VERIFY_EMAIL | Email verification |
| RESET_PASSWORD | Password recovery |
| CHANGE_PASSWORD | Password change verification |
| CHANGE_PHONE | Phone number change verification |
| CHANGE_EMAIL | Email address change verification |
| LOGIN | Second factor after password verification |

OTP rules:

- OTP codes must not be stored in plaintext.
- OTP verification must be bound to the intended target and purpose.
- Account context must be validated when applicable.
- Expired OTP challenges must not be accepted.
- Successfully consumed OTP challenges must not be reused.
- Verification attempts must be limited.
- OTP issuance and verification must be protected against abuse.

Registration OTP challenges may exist before an Account is created.

Registration and login SMS challenges expire after five minutes and permit five
verification attempts. Sends are limited to one per minute and five per hour
per target. See the [Auth Service OTP lifecycle](auth-service.md#otp).

### 4.7. Password Recovery

Password recovery uses the account's username and verified phone number.

The system must:

- Identify the account through its username.
- Use the verified phone number associated with its User profile.
- Require successful OTP verification before allowing a password reset.
- Securely hash the replacement password.

Phone numbers are not globally unique, so a phone number alone must not be treated as an account identifier.

Session revocation behavior after password recovery remains to be finalized.

### 4.8. Password Change

Authenticated users may change their passwords through the approved verification process.

Successful OTP verification is required.

The replacement password must satisfy the approved password policy and must be securely hashed.

Whether the current password is additionally required and how existing sessions are handled remain to be finalized.

### 4.9. Google OAuth

Google OAuth is supported as an alternative login mechanism for existing accounts.

Rules:

- Google OAuth must not automatically register new customer accounts.
- Only verified Google email information may be used for email-based account matching.
- An existing verified email must belong to the intended User profile.
- External identities must be identified using the provider's stable account identifier.
- One Google identity must not be linked to multiple accounts.
- One account may have at most one Google association.
- Existing OAuth associations must be validated before authentication succeeds.
- Account status and application-area eligibility must still be enforced.

The exact account-linking and OAuth callback workflow must be finalized before implementation.

### 4.10. Account Deactivation and Deletion

Inactive and deleted accounts must not establish new authenticated sessions.

Soft deletion must preserve the Account record and its relationship to the User profile.

Restoration must validate that the associated User profile still exists.

Existing-session invalidation and the effect of account status changes on already-issued access tokens must be finalized during authentication implementation.

## 5. User Service Business Rules

### 5.1. User Profile

A User profile contains:

- Display name.
- Phone number.
- Optional verified email address.
- Optional default address.
- Optional profile image.

Authentication credentials and account roles must not be stored in User Service.

### 5.2. Display Name

Display names are required.

Display names are independent of usernames and may be updated.

Display names are not required to be unique.

### 5.3. Phone Number

Phone numbers are required.

Phone numbers must be verified during registration.

Multiple users may share the same phone number.

Changing a phone number requires successful verification through the approved Auth Service workflow.

The exact verification requirements for the old and new phone numbers remain to be finalized.

### 5.4. Email Address

Email addresses are optional.

Rules:

- Only verified email addresses may be stored.
- A verified email address must be unique across User profiles.
- Email addresses must be normalized consistently.
- An email address already assigned to another user must not be assigned again.
- Email uniqueness must be checked before issuing an applicable verification challenge and before saving the verified email.
- Unverified email addresses must not replace existing verified email addresses.

The User model does not require a separate email verification flag because stored email addresses are verified.

### 5.5. Email Change and Removal

Changing an email address requires successful verification of the replacement address.

The existing email must remain unchanged until verification succeeds.

Users may remove their optional email address.

When an existing verified email is changed or removed, the associated Google OAuth linkage must be removed.

The user may subsequently establish a new Google OAuth association through the approved linking workflow.

Cross-service consistency between email changes and OAuth unlinking must be handled explicitly.

### 5.6. Address

Each User profile supports one optional default address.

The default address may be used to initialize checkout information.

Customers may provide a different shipping address when placing an order.

Changing the profile address must not modify previously created orders.

A multiple-address management system is outside the current scope.

### 5.7. Profile Image

Profile images are optional.

User Service owns profile image management.

Cloudinary is the selected external image provider, subject to integration feasibility.

When no profile image exists, the frontend may display a suitable initials-based or default avatar.

## 6. Product Service Business Rules

### 6.1. Category

Categories classify generic products.

Rules:

- Category names must be unique.
- Names must be normalized consistently.
- Categories support activation, deactivation, soft deletion, and restoration.
- Products associated with unavailable categories must not participate in new sales.

### 6.2. Unit

Units define how product quantities are measured.

Rules:

- Unit names must be unique.
- Each unit defines whether fractional quantities are allowed through `allowDecimal`.
- Quantities must respect the corresponding unit configuration.
- Units support the master-data lifecycle.

Examples:

| Unit | Fractional Quantity |
|---|---|
| Kilogram | Allowed |
| Box | Not allowed |
| Piece | Not allowed |

These examples are illustrative seed data, not hardcoded application values.

### 6.3. Origin

Origins describe where supplier-specific products originate.

Rules:

- Origin names must be unique.
- Origins support the master-data lifecycle.
- Origin belongs to SupplierProduct rather than the generic Product.

Different suppliers may provide the same generic product from different origins.

### 6.4. Supplier

Suppliers provide products to the retailer.

Rules:

- Each supplier has a unique, automatically generated supplier code.
- Supplier codes are immutable.
- Supplier name, phone, and email are not individually unique.
- Suppliers support the master-data lifecycle.
- Unavailable suppliers must not participate in new sales through their associated offerings.

The exact duplicate supplier detection policy remains to be finalized.

### 6.5. Product

Product represents a generic catalog entry.

A Product belongs to one Category and one Unit.

The combination of product name, category, and unit must be unique.

Product does not directly own:

- Supplier-specific selling prices.
- Supplier-specific cost prices.
- Inventory.
- Product images.
- Supplier-specific origins.

These responsibilities belong to SupplierProduct and its related entities.

Packaging differences may be represented through product names.

Examples:

- Orange (500g).
- Orange (1kg).

Both may use the same Box unit.

A separate variant or unit conversion system is outside the current scope.

### 6.6. SupplierProduct

SupplierProduct represents an actual purchasable product offering.

Each SupplierProduct belongs to:

- One Product.
- One Supplier.
- One Origin.

Rules:

- The combination of Product and Supplier must be unique.
- Each SupplierProduct has a unique, automatically generated SKU.
- SKU is immutable.
- Origin is required.
- Description is optional.
- Cost price must not be negative.
- Selling price must be greater than zero.
- Selling below cost price is permitted.
- SupplierProduct supports the master-data lifecycle.

The same generic Product may have multiple supplier-specific offerings.

Each offering maintains independent prices, stock, origin, description, and images.

Customers purchase a specific supplier offering.

Inventory must not be pooled across suppliers.

### 6.7. Product Images

Images belong to SupplierProduct.

Rules:

- A SupplierProduct may contain multiple images.
- The first image becomes the main image.
- An offering available for sale must have at least one image and exactly one main image.
- Changing the main image must preserve main-image uniqueness.
- Main-image changes must be performed consistently under concurrent operations.
- Product images use physical deletion rather than soft deletion.

The exact behavior when deleting the current main image must be finalized before implementation.

Cloudinary is the selected external image provider, subject to integration feasibility.

### 6.8. Product Availability

A SupplierProduct is eligible for sale only when:

- SupplierProduct is active and not deleted.
- Product is active and not deleted.
- Category is active and not deleted.
- Unit is active and not deleted.
- Supplier is active and not deleted.
- Origin is active and not deleted.
- An Inventory record exists.
- Required product image conditions are satisfied.

A purchase additionally requires sufficient available stock.

Catalog visibility and out-of-stock presentation must be defined consistently during frontend and API implementation.

Management functionality may access unavailable records according to its permissions.

### 6.9. Product Prices

Product Service is the authoritative source for current selling prices and cost prices.

Promotion Service determines applicable promotional discounts.

Frontend clients must not determine authoritative purchase prices.

Existing order snapshots must not be modified when current product prices change.

## 7. Inventory Business Rules

### 7.1. Inventory Ownership

Inventory belongs to Product Service.

Each SupplierProduct may have at most one Inventory record.

Inventory is created through a management operation rather than being automatically required when creating a SupplierProduct.

A SupplierProduct without Inventory cannot be purchased.

### 7.2. Inventory Quantities

Inventory contains:

- Current stock.
- Minimum stock threshold.
- Maximum stock threshold.

Rules:

- Current stock must not be negative.
- Minimum stock must not be negative.
- Maximum stock must be greater than zero.
- Minimum stock must not exceed maximum stock.
- Quantities must respect the associated unit's decimal quantity policy.

Maximum stock is a management warning threshold rather than a strict capacity limit.

Stock may exceed the configured maximum threshold.

### 7.3. Inventory Status

Inventory status is derived from current stock and thresholds.

Apply the following conditions in order:

| Condition | Derived Status |
|---|---|
| stock = 0 | Out of stock |
| stock > maxStock | Overstock |
| stock <= minStock | Low stock |
| Otherwise | Sufficient stock |

Inventory status is not stored as a separate database field.

### 7.4. Stock Management

Authorized management users may update inventory according to approved business rules.

Inventory operations must preserve valid stock quantities.

Inventory records remain associated with their SupplierProduct when the offering is deactivated or soft-deleted.

### 7.5. Stock Deduction

Stock is deducted as part of successful order creation.

Adding a product to a cart does not reserve or deduct stock.

Stock deduction must:

- Validate current availability.
- Validate the requested quantity.
- Prevent negative stock.
- Handle concurrent checkout operations safely.
- Prevent duplicate deduction for the same business operation.

The Product Service must perform the actual stock modification.

### 7.6. Stock Restoration

Stock must be restored when an applicable order is cancelled or order creation fails after stock has already been deducted.

Restoration must return the correct quantity to the original SupplierProduct.

Repeated cancellation or compensation requests must not restore stock multiple times.

The exact stock-operation idempotency and compensation mechanism remains to be finalized.

### 7.7. Inventory Scope

The current scope does not include:

- Inventory movement history.
- Purchase import history.
- Warehouse transfers.
- Multiple warehouses.
- Batch or lot tracking.
- Product expiration tracking.

These features must not be introduced without approval.

## 8. Shopping Cart Business Rules

### 8.1. Cart Ownership

Authentication is required to use the shopping cart.

Each user may have at most one Cart.

A Cart may be created when the user first adds a product.

An empty Cart may remain stored.

### 8.2. Cart Items

CartItem references a specific SupplierProduct.

Rules:

- A SupplierProduct may appear only once in the same Cart.
- Adding an existing offering increases its existing quantity.
- Quantity must be greater than zero.
- Quantity must respect the associated Unit.
- Product availability and stock must be checked when adding or updating items.
- Removing a CartItem physically deletes the record.

### 8.3. Cart Pricing

Cart prices are based on current product and promotion information.

CartItem does not store permanent selling-price snapshots.

The displayed cart price may change when:

- Product prices change.
- Promotions start or expire.
- Promotion eligibility changes.

The final authoritative price must be calculated again during checkout.

### 8.4. Unavailable Cart Items

A CartItem may become unavailable after being added.

Unavailable items should remain visible with an appropriate warning rather than being silently removed.

Unavailable items must not be included in successful checkout.

### 8.5. Stock Reservation

Cart operations do not reserve inventory.

Adding an item to a cart does not guarantee that stock will remain available.

Stock must be validated again during checkout.

### 8.6. Partial Checkout

Customers may select specific CartItems for checkout.

Rules:

- Selected items must belong to the authenticated user's Cart.
- Selected items must be validated again before order creation.
- Only successfully purchased CartItems are removed.
- Unselected CartItems remain in the Cart.
- Failed checkout must not incorrectly remove CartItems.

## 9. Order Service Business Rules

### 9.1. Order Creation

Only authenticated customers may place orders.

An order may contain products supplied by multiple suppliers.

The retailer processes the order as one customer order.

Separate supplier orders are not required.

Order creation requires:

- Valid customer identity.
- Valid selected CartItems.
- Valid and available SupplierProducts.
- Sufficient stock.
- Valid quantities.
- Valid shipping information.
- Valid payment method.
- Valid promotional discounts where applicable.

The system must calculate order amounts using authoritative service data.

Frontend-submitted prices and totals must not be trusted as authoritative values.

### 9.2. Shipping Information

Each order stores a snapshot of:

- Customer name.
- Customer phone number.
- Shipping address.
- Optional customer note.

Checkout information may differ from the current User profile.

Changes to the User profile must not modify existing order information.

### 9.3. Order Code

Each order has a unique, automatically generated order code.

Order codes are immutable.

### 9.4. Order Item Snapshots

Each OrderItem preserves relevant purchase-time information:

- SupplierProduct identifier.
- Product identifier.
- Product name.
- Supplier identifier.
- Supplier name.
- SKU.
- Unit name.
- Unit cost price.
- Original unit selling price.
- Purchased quantity.
- Product discount amount.
- Final line subtotal.

Existing OrderItem snapshots must not be recalculated from current product information.

### 9.5. Order Amount Calculation

Original line amount:

```text
Original Line Amount = Unit Selling Price × Quantity
```

Line subtotal:

```text
OrderItem.subTotal
    = Original Line Amount
    - OrderItem.discountAmount
```

Order subtotal:

```text
Order.subTotal
    = Sum of Original Line Amounts
```

Product discount total:

```text
Order.productDiscountAmount
    = Sum of OrderItem.discountAmount
```

Final order amount:

```text
Order.totalAmount
    = Order.subTotal
    - Order.productDiscountAmount
    - Order.voucherDiscountAmount
    + Order.shippingFee
```

Product discounts are applied before voucher discounts.

Shipping fees are added after merchandise discounts.

The exact rounding, shipping fee, voucher discount cap, and zero-value order policies remain to be finalized.

### 9.6. Order Lifecycle

Supported statuses:

- PENDING.
- CONFIRMED.
- SHIPPING.
- COMPLETED.
- CANCELLED.

```mermaid
stateDiagram-v2
    [*] --> PENDING
    PENDING --> CONFIRMED
    PENDING --> CANCELLED
    CONFIRMED --> SHIPPING
    CONFIRMED --> CANCELLED
    SHIPPING --> COMPLETED
    COMPLETED --> [*]
    CANCELLED --> [*]
```

Order status transitions must follow the approved lifecycle.

Arbitrary status changes are not permitted.

### 9.7. Order Confirmation

An order initially has the PENDING status.

Authorized management users may confirm eligible orders.

For Stripe orders, payment must be PAID before the order can be confirmed.

COD orders may be confirmed before payment collection.

Successful confirmation records the corresponding confirmation timestamp.

### 9.8. Shipping

Only CONFIRMED orders may transition to SHIPPING.

Shipping operations are performed by authorized management users.

The shipping timestamp must be recorded.

A separate shipment tracking system is outside the current scope.

### 9.9. Order Completion

Only SHIPPING orders may transition to COMPLETED.

Payment requirements must be satisfied before completion.

For COD orders, payment collection must be confirmed before order completion.

The completion timestamp must be recorded.

Completed orders are terminal under the current business lifecycle.

### 9.10. Order Cancellation

| Current Status | Customer | Authorized Management |
|---|---|---|
| PENDING | Allowed | Allowed |
| CONFIRMED | Not allowed | Allowed |
| SHIPPING | Not allowed | Not allowed |
| COMPLETED | Not allowed | Not allowed |
| CANCELLED | Not allowed | Not allowed |

Cancellation must:

- Validate the current order status.
- Validate the caller's permissions and ownership.
- Record cancellation information.
- Restore previously deducted stock.
- Release applicable voucher usage.
- Coordinate payment cancellation or refund where required.

Cancellation must not duplicate stock restoration, voucher release, or refund operations.

Automatic cancellation of expired unpaid Stripe orders follows the payment expiration workflow.

### 9.11. Order History

Customers may access their own order history.

Authorized management users may access orders according to their permissions.

Historical orders must remain available even when related products, suppliers, or promotions become inactive or deleted.

Orders are not physically deleted or soft-deleted through normal business operations.

Cancelled orders cannot be restored to an active lifecycle state.

### 9.12. Order Scope

The current order lifecycle does not include:

- Return requests.
- Exchanges.
- Partial order cancellation.
- Failed delivery workflows.
- Order status history records.
- Separate supplier order processing.

## 10. Payment Service Business Rules

### 10.1. Payment Ownership

Payment Service owns payment records, payment transactions, and refund operations.

Order Service owns order records and order status.

Payment status and order status are separate concepts.

Each order may have at most one Payment record.

### 10.2. Supported Payment Methods

| Method | Description |
|---|---|
| COD | Cash on delivery |
| STRIPE | Online payment through Stripe |

The payment method is selected during checkout.

Changing the payment method after order creation is not supported in the current design.

### 10.3. Payment Amount

Payment amount must correspond to the authoritative order total.

The default currency is VND.

Payment Service must not trust payment amounts supplied directly by the frontend.

Provider-specific currency conversion and amount restrictions must be handled correctly.

### 10.4. Payment Status

| Status | Meaning |
|---|---|
| PENDING | Awaiting payment |
| PAID | Payment successfully completed |
| FAILED | Latest payment attempt failed |
| CANCELLED | Unpaid payment cancelled |
| REFUND_PENDING | Refund required or being processed |
| REFUNDED | Full refund successfully completed |

Payment status must reflect the actual payment lifecycle.

### 10.5. Payment Transactions

A Payment may contain multiple PaymentTransaction records.

Transaction types:

- PAYMENT.
- REFUND.

Transaction statuses:

- PENDING.
- SUCCESS.
- FAILED.
- CANCELLED.

Transactions preserve individual payment and refund operation information.

Provider transaction identifiers and idempotency keys must respect their uniqueness constraints.

### 10.6. Cash on Delivery

COD payments initially await collection.

Rules:

- COD payments do not use the Stripe payment expiration deadline.
- COD orders may be confirmed before payment collection.
- Authorized management users confirm successful payment collection.
- Successful collection creates the applicable payment transaction record.
- Payment must be marked PAID before order completion.
- Repeated confirmation must not create duplicate successful collection records.

### 10.7. Stripe Online Payment

Stripe is used for online payments.

Rules:

- Payment must be associated with an existing order.
- Payment amount must match the authoritative order amount.
- Payment success must be verified through trusted Stripe information.
- Frontend redirects must not be treated as authoritative payment confirmation.
- Stripe webhook signatures must be verified.
- Duplicate provider notifications must not cause duplicate business operations.
- Successful payment must be communicated to Order Service.

### 10.8. Payment Expiration

Stripe payments have a payment deadline of one hour.

The deadline must not be extended merely because the customer retries payment.

When the payment deadline is reached:

- Verify the authoritative Stripe payment state.
- Determine whether the payment has actually succeeded.
- Cancel the unpaid payment when appropriate.
- Coordinate order cancellation.
- Restore previously deducted stock.
- Release applicable voucher usage.

The system must not cancel an order solely because a frontend payment page has expired.

If a successful payment is discovered after the associated order has already been cancelled, the system must handle the required refund.

The exact expiration scheduling and reconciliation implementation remains to be finalized.

### 10.9. Payment Retry

Failed Stripe payments may be retried within the original payment deadline.

Retries must:

- Reuse the existing Payment record.
- Preserve the original payment method.
- Respect the original payment deadline.
- Maintain appropriate transaction records.
- Prevent duplicate successful charges.

The exact Stripe PaymentIntent and transaction mapping strategy must be finalized during integration.

### 10.10. Payment Cancellation

An unpaid payment may be cancelled when its associated order is validly cancelled.

The payment provider state must be checked when applicable.

A successful payment must not be represented as an unpaid cancellation.

Paid orders requiring cancellation must follow the refund workflow.

### 10.11. Refunds

The current scope supports full refunds only.

Rules:

- Refunds must be associated with a valid Payment.
- Refund amounts must correspond to the approved full-refund policy.
- Stripe refunds must be processed through Stripe.
- Refund operations must be idempotent.
- Successful refunds must update the payment lifecycle.
- Failed refund attempts must not be reported as successful.
- Payments requiring an unsuccessful refund remain REFUND_PENDING until resolved.

PaymentTransaction records must preserve relevant refund attempts and outcomes.

The exact handling of exceptional COD refund scenarios remains to be finalized.

### 10.12. Payment Security

The system must not store sensitive card details.

External provider credentials must not be exposed to frontend clients or application logs.

Payment failure information must not expose sensitive provider data.

## 11. Promotion Service Business Rules

### 11.1. Promotion Types

The system supports two promotion types.

| Type | Discount Method | Application |
|---|---|---|
| Product Discount | Percentage | Eligible SupplierProducts |
| Voucher | Fixed monetary amount | Eligible orders |

Promotion Service is responsible for promotion eligibility and discount calculation.

### 11.2. Product Discount Campaign

A ProductDiscount represents a percentage-based discount campaign.

Each campaign contains:

- Unique campaign code.
- Campaign name.
- Optional description.
- Discount percentage.
- Application scope.
- Start time.
- End time.
- Activation state.

Campaign codes are immutable.

### 11.3. Product Discount Scope

A campaign may apply to:

- All eligible SupplierProducts.
- Explicitly selected SupplierProducts.

When `applyToAll` is true:

- Explicit campaign item associations are not required.
- Newly created eligible offerings are included automatically.

When `applyToAll` is false:

- At least one SupplierProduct must be selected.
- Duplicate campaign item associations are not permitted.

Changing campaign membership uses physical deletion and creation of association records as appropriate.

### 11.4. Campaign Availability

A campaign is applicable when:

- It is active.
- It is not deleted.
- The current time is at or after its start time.
- The current time is before its end time.
- The SupplierProduct is within the campaign scope.

The start boundary is inclusive.

The end boundary is exclusive.

Campaign status is derived from its configuration and the current time.

A separate stored campaign status is not required.

### 11.5. Campaign Overlap

Only one enabled product discount campaign may be applicable at a time across the entire system.

Enabled campaign time ranges must not overlap, even when their selected SupplierProducts differ.

Product discount campaigns cannot be stacked.

Overlap restrictions must be enforced during creation, editing, activation, and restoration.

### 11.6. Campaign Management

Product discount campaigns may be:

- Created.
- Edited.
- Activated.
- Deactivated.
- Soft-deleted.
- Restored.
- Reused through updated validity periods.

Active and expired campaigns may be edited subject to applicable business validation.

Historical order discount snapshots must not be changed when campaign configuration changes.

A separate campaign configuration history is outside the current scope.

### 11.7. Product Discount Calculation

Product discounts are calculated using the original selling price and purchased quantity.

```text
Original Line Amount
    = Unit Selling Price × Quantity

Product Discount Amount
    = Original Line Amount × Discount Percentage / 100

Discounted Line Amount
    = Original Line Amount - Product Discount Amount
```

The final rounding policy must be defined before implementation.

### 11.8. Voucher

A Voucher represents a fixed monetary discount applied to an eligible order.

Each voucher contains:

- Unique voucher code.
- Voucher name.
- Optional description.
- Fixed discount amount.
- Minimum order amount.
- Total usage limit.
- Per-user usage limit.
- Start time.
- End time.
- Activation state.

Voucher codes are immutable.

The current scope supports public vouchers only.

Personalized vouchers are not supported.

### 11.9. Voucher Eligibility

A voucher is eligible when:

- It exists.
- It is active.
- It is not deleted.
- Its validity period includes the current time.
- The order satisfies its minimum amount requirement.
- Its total usage limit has not been reached.
- The customer's usage limit has not been reached.

Voucher validity uses an inclusive start boundary and an exclusive end boundary.

The minimum order amount is evaluated after product discounts and before shipping fees.

### 11.10. Voucher Application

Rules:

- An order may use at most one voucher.
- Multiple different vouchers may be available simultaneously.
- Vouchers cannot be stacked with other vouchers.
- A voucher may be combined with an applicable product discount campaign.
- Product discounts are calculated first.
- The voucher discount is applied to the remaining merchandise amount.
- Vouchers do not discount shipping fees.

The exact discount cap and zero-value order handling remain to be finalized.

### 11.11. Voucher Validation

Customers may validate voucher eligibility before checkout.

Validation does not reserve voucher usage.

A voucher that is valid during cart interaction may become unavailable before checkout.

Voucher eligibility must be checked again during order creation.

### 11.12. Voucher Usage

Voucher usage is recorded through VoucherUsage.

Supported states:

| Status | Meaning |
|---|---|
| ACTIVE | Usage currently consumes voucher availability |
| RELEASED | Usage has been released |

ACTIVE includes usage associated with completed orders.

Total and per-user usage are derived from applicable ACTIVE records.

A separate stored usage counter is not required.

Voucher usage must be reserved safely during order creation.

Concurrent orders must not exceed configured usage limits.

### 11.13. Voucher Release

Voucher usage must be released when:

- Order creation fails after usage has been reserved.
- An eligible order is cancelled.
- An unpaid Stripe order is cancelled following expiration.

Release operations must:

- Identify the correct usage record.
- Change its status to RELEASED.
- Record the release timestamp.
- Prevent duplicate release effects.
- Preserve the historical usage record.

Voucher usage associated with completed orders must not be released through normal operations.

### 11.14. Voucher Management

Vouchers may be:

- Created.
- Edited.
- Activated.
- Deactivated.
- Soft-deleted.
- Restored.
- Reused through updated validity periods.

Reusing a voucher does not reset its existing usage history.

Changing voucher configuration must not modify historical order discounts.

The policy for reducing usage limits below existing usage remains to be finalized.

## 12. Cross-Service Business Workflows

### 12.1. General Requirements

Cross-service workflows must follow the approved compensating transaction architecture.

Each service performs its own local database operations.

The initiating service coordinates required operations through internal APIs.

Business workflows must account for:

- Partial failures.
- Duplicate requests.
- Concurrent requests.
- Request timeouts.
- Unknown operation outcomes.
- Failed compensation.
- Recovery and reconciliation.

The workflows below describe required business outcomes rather than finalized implementation sequences.

### 12.2. Customer Registration

Required successful outcome:

- Phone verification is completed.
- User profile exists.
- Account exists.
- Account references the correct User.
- Account has the CUSTOMER role.
- Credentials are securely stored.

If registration cannot be completed, partial data must be handled according to the approved compensation strategy.

### 12.3. Checkout

Required successful outcome:

- Customer and selected cart items are validated.
- Product availability and stock are validated.
- Current prices and discounts are calculated.
- Applicable voucher usage is reserved.
- Order and OrderItem snapshots are created.
- Required stock is deducted.
- Payment record is created.
- Successfully purchased CartItems are removed.

```mermaid
flowchart TD
    A[Customer Checkout] --> B[Order Service]
    B --> C[Validate User Information]
    B --> D[Validate Product and Stock]
    B --> E[Calculate Promotions]
    C --> F[Coordinate Order Creation]
    D --> F
    E --> F
    F --> G[Persist Order and Snapshots]
    F --> H[Deduct Stock]
    F --> I[Reserve Voucher if Applied]
    F --> J[Create Payment]
    G --> K[Successful Checkout]
    H --> K
    I --> K
    J --> K
    K --> L[Remove Purchased Cart Items]
```

This diagram identifies participating operations.

It does not authorize parallel execution or establish the final operation ordering.

The exact orchestration and compensation sequence must be finalized before checkout implementation.

### 12.4. Order Cancellation

Required successful outcome:

- Order cancellation is valid.
- Order lifecycle reflects cancellation.
- Previously deducted stock is restored.
- Applicable voucher usage is released.
- Unpaid payments are cancelled.
- Paid payments enter the required refund workflow.

Each operation must be protected against duplicate execution.

Refund completion may occur after order cancellation.

Pending refund obligations must remain visible and recoverable.

### 12.5. Payment Success

Required successful outcome:

- Payment success is authoritatively verified.
- Payment status reflects successful payment.
- Applicable transaction records are preserved.
- Order Service receives the payment outcome.
- The order becomes eligible for its next permitted lifecycle operation.

Payment success must not automatically bypass required management order confirmation.

### 12.6. Stripe Payment Expiration

Required outcome for an expired unpaid order:

- Provider payment state is reconciled.
- Unpaid payment is cancelled.
- Order is cancelled.
- Stock is restored.
- Voucher usage is released.

Late successful payments must be reconciled and refunded when the associated order has already been cancelled.

## 13. Management and Reporting

### 13.1. Management Scope

Management functionality includes:

- Dashboard.
- Product catalog management.
- Category management.
- Unit management.
- Origin management.
- Supplier management.
- Inventory management.
- Order management.
- Customer management.
- Promotion management.
- Business reporting.

Access depends on the finalized role permission matrix.

### 13.2. Dashboard

The dashboard may aggregate relevant business information from existing services.

Potential dashboard information includes:

- Order statistics.
- Revenue statistics.
- Inventory warnings.
- Product performance.
- Customer statistics.

A separate Dashboard Service is not required.

### 13.3. Inventory Reporting

Inventory reports use current stock and configured thresholds.

Reports may identify:

- Out-of-stock offerings.
- Low-stock offerings.
- Sufficient-stock offerings.
- Overstocked offerings.
- Stock by supplier.

### 13.4. Order and Revenue Reporting

Completed orders are the basis for recognized order revenue reporting.

Reporting periods use the order completion timestamp.

Historical financial reports must use stored order snapshots rather than current product prices.

Cancelled orders must not be counted as completed sales.

The exact treatment of shipping revenue, discounts, and refund reconciliation must be finalized before implementing financial reports.

### 13.5. Product and Supplier Reporting

Reports may include:

- Best-selling products.
- Sales by SupplierProduct.
- Sales by supplier.
- Purchased quantities.
- Sales revenue.
- Historical cost amounts.
- Gross profit estimates.

Product and supplier reports must use OrderItem snapshots.

Quantities with different measurement units must not be combined into a misleading total quantity.

Voucher discount allocation across order items and suppliers remains to be finalized.

### 13.6. Customer Reporting

Customer reporting may use existing user and order information.

Potential reports include:

- Customer order counts.
- Customer purchase history.
- Completed purchase amounts.
- Customer activity within selected reporting periods.

No separate Reporting Service or reporting database is required in the current scope.

The exact report contracts, filters, calculations, and export formats must be finalized before implementation.

## 14. Business Scope Control

The following functionality is outside the current approved baseline:

- Product reviews and ratings.
- Loyalty points.
- Personalized product recommendations.
- Personalized vouchers.
- Multi-vendor marketplace operations.
- Supplier-specific order splitting.
- Multiple saved customer addresses.
- Product variant management.
- Multiple warehouses.
- Inventory movement history.
- Purchase import history.
- Batch and expiration tracking.
- Order return and exchange workflows.
- Partial refunds.
- Partial order cancellation.
- Shipment tracking.
- Dynamic payment methods.
- Dynamic role and permission management.

Additional functionality may be proposed when justified by project requirements.

Do not implement out-of-scope features without following the approved change process.

## 15. Pending Business and Implementation Decisions

The following items must be resolved when their corresponding functionality is implemented.

### Authentication and User

- Username validation details.
- Password policy.
- Login OTP requirements.
- OTP expiration and attempt limits.
- OTP resend and abuse prevention policies.
- Access-token and refresh-token durations.
- Refresh-token rotation.
- Session revocation policies.
- Current-password verification during password change.
- Old and new phone verification requirements.
- Google OAuth linking workflow.
- Administrator provisioning.
- Detailed STAFF and ADMIN permission matrix.

### Product and Inventory

- Supplier duplicate detection.
- Business code and SKU generation formats.
- Main-image deletion behavior.
- Out-of-stock catalog presentation.
- Inventory deduction and restoration idempotency.
- Inventory management operation details.

### Order

- Shipping fee calculation.
- Monetary rounding.
- Order code generation format.
- Voucher discount cap.
- Zero-value order handling.
- Checkout orchestration.
- Cancellation compensation ordering.

### Payment

- Stripe PaymentIntent and transaction mapping.
- Payment expiration scheduling.
- Webhook deduplication.
- Payment reconciliation.
- Refund retry and recovery.
- Exceptional COD refund handling.

### Promotion

- Voucher code generation policy.
- Discount validation limits.
- Reducing existing voucher usage limits.
- Concurrent campaign overlap enforcement.
- Voucher reservation and release implementation.

### Reporting

- Financial report formulas.
- Voucher discount allocation.
- Shipping revenue treatment.
- Gross profit calculation.
- Report filtering and export formats.

### Cross-Service Consistency

- Durable operation tracking.
- Compensation persistence.
- Retry policies.
- Unknown outcome reconciliation.
- Failed compensation recovery.

These pending items are not authorization to invent business requirements or modify approved database structures.

Agents must request clarification when a pending decision is necessary to complete an assigned task.

## 16. Related Documentation

- `README.MD` — Project overview and development setup.
- `AGENTS.md` — AI development rules and mandatory approval process.
- `architecture.md` — System architecture and service communication.
- `database-design.md` — Database structures and constraints.
- `api-conventions.md` — API standards and contracts.
- `project-conventions.md` — Development conventions.

## Final Principle

Implement business functionality according to approved requirements rather than assumptions.

Preserve business correctness, data integrity, historical accuracy, and clear service responsibilities.

Prefer straightforward implementations that satisfy the actual project requirements.

Business improvements are encouraged, but every change to an approved business decision requires explicit human review and acceptance.
