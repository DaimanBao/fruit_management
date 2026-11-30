# System Architecture — SOA Fruit Management

## 1. Architecture Overview

SOA Fruit Management follows Service-Oriented Architecture (SOA).

The system is divided into independent business services, each responsible for a specific business domain and its associated data.

The architecture prioritizes:

- Clear separation of responsibilities.
- Independent service development.
- Explicit service boundaries.
- Independent database ownership.
- Secure service communication.
- Simplicity and maintainability.
- Practical implementation appropriate to the project scope.

Architectural decisions are governed by the mandatory review and acceptance process defined in `AGENTS.md`.

This document describes the approved target architecture. It does not imply that every architectural component has already been implemented.

## 2. High-Level Architecture

```mermaid
flowchart TD
    Client[Angular Client]
    Management[Angular Management]

    Client --> Gateway[API Gateway]
    Management --> Gateway

    Gateway --> Auth[Auth Service]
    Gateway --> User[User Service]
    Gateway --> Product[Product Service]
    Gateway --> Order[Order Service]
    Gateway --> Payment[Payment Service]
    Gateway --> Promotion[Promotion Service]

    Auth --> AuthDB[(Auth Database)]
    User --> UserDB[(User Database)]
    Product --> ProductDB[(Product Database)]
    Order --> OrderDB[(Order Database)]
    Payment --> PaymentDB[(Payment Database)]
    Promotion --> PromotionDB[(Promotion Database)]
```

The diagram represents the primary request-routing architecture and database ownership. Direct service-to-service communication is described separately.

## 3. System Components

### 3.1. Frontend

The Angular application contains two main application areas.

**Client Application**

Responsible for customer-facing functionality, including product browsing, shopping carts, orders, payments, promotions, and account management.

**Management Application**

Responsible for administrative and operational functionality, including product management, supplier management, inventory management, order processing, customer management, promotions, and business reports.

Client and Management functionality must maintain separate authentication states and sessions.

### 3.2. API Gateway

The API Gateway is the centralized entry point for frontend API requests.

Responsibilities:

- Route requests to the appropriate business service.
- Authenticate user access tokens.
- Enforce route-level access restrictions.
- Forward trusted user identity and role information.
- Attach internal authentication credentials.
- Generate and propagate request IDs.
- Forward service responses and HTTP status codes.
- Provide aggregated service health information.

The API Gateway must not contain domain-specific business logic or directly access business databases.

### 3.3. Business Services

| Service | Port | Business Responsibility |
|---|---:|---|
| API Gateway | 3000 | Routing, authentication and request forwarding |
| Auth Service | 3001 | Accounts, credentials, tokens, OTP and OAuth |
| User Service | 3002 | User profiles and personal information |
| Product Service | 3003 | Products, categories, units, origins, suppliers, images and inventory |
| Order Service | 3004 | Shopping carts, checkout and order lifecycle |
| Payment Service | 3005 | Payment processing, transactions and refunds |
| Promotion Service | 3006 | Product discounts, vouchers and voucher usage |

Each business service is independently responsible for its own domain.

Additional services must not be introduced without following the approval process defined in `AGENTS.md`.

## 4. Service Boundaries

### 4.1. Auth Service

Owns:

- Authentication accounts.
- User credentials.
- Account roles and account status.
- Access-token issuance.
- Refresh-token management.
- OTP verification.
- Google OAuth account associations.

Auth Service communicates with User Service when authentication workflows require user profile information or profile creation.

Auth Service must not directly access the User database.

Phase 03.1.2 implements the [internal Core Authentication API](auth-service.md).
Auth Service uses Twilio Programmable Messaging for SMS and owns OTP state.
Gateway token verification and public cookie forwarding remain Phase 04 work.

### 4.2. User Service

Owns:

- User identity and profile information.
- Display names.
- Phone numbers.
- Verified email addresses.
- Addresses.
- Profile images.

Authentication credentials and account roles belong to Auth Service.

The [User Service contract](user-service.md) defines the Phase 03.1.1 internal
profile, avatar, and service-to-service APIs. Management profile reads remain
disabled until Auth Service can establish the customer scope.

### 4.3. Product Service

Owns:

- Categories.
- Units.
- Origins.
- Suppliers.
- Products.
- Supplier-specific products.
- Product images.
- Inventory.

Product Service is the authoritative source for product information, selling prices, cost prices, and available stock.

Inventory operations must be performed through Product Service.

### 4.4. Order Service

Owns:

- Shopping carts.
- Cart items.
- Orders.
- Order items.
- Order lifecycle and status transitions.
- Order-related historical snapshots.

Order Service coordinates checkout and order cancellation workflows by communicating with the relevant services.

Order Service must not directly modify inventory, payment records, or voucher usage records in another service's database.

### 4.5. Payment Service

Owns:

- Payment records.
- Payment transactions.
- Payment status.
- Online payment processing.
- Cash-on-delivery payment confirmation.
- Refund processing.

Payment Service integrates with external payment providers and communicates payment outcomes to Order Service.

Payment status and order status are separate business concepts.

### 4.6. Promotion Service

Owns:

- Product discount campaigns.
- Discount campaign items.
- Vouchers.
- Voucher usage records.

Promotion Service is responsible for validating promotion eligibility, calculating applicable discounts, and managing voucher usage.

Other services must not directly modify promotion records.

## 5. Database Architecture

### 5.1. Database per Service

Each business service owns a separate PostgreSQL database.

| Service | Database |
|---|---|
| Auth Service | `fruit_auth_db` |
| User Service | `fruit_user_db` |
| Product Service | `fruit_product_db` |
| Order Service | `fruit_order_db` |
| Payment Service | `fruit_payment_db` |
| Promotion Service | `fruit_promotion_db` |

During local development, all six logical databases are hosted within a single PostgreSQL 17 Docker container.

Database ownership remains independent even though the databases share the same PostgreSQL instance.

### 5.2. Database Access Rules

- Each service accesses only its own database.
- Prisma ORM is used for database operations.
- Each service maintains its own Prisma schema and migrations.
- Primary identifiers use UUIDs.
- Cross-service relationships use logical identifiers.
- Physical foreign keys are restricted to relationships within the same database.
- Cross-service data must be retrieved or modified through internal APIs.
- Local database transactions must remain within their owning service.

The API Gateway and shared package must not own or directly access business databases.

Detailed database structures are documented in `database-design.md`.

## 6. API Architecture

### 6.1. API Namespaces

The system separates frontend-facing APIs from internal service APIs.

| Namespace | Purpose |
|---|---|
| `/api/client/*` | Client-facing Gateway endpoints |
| `/api/management/*` | Management-facing Gateway endpoints |
| `/internal/client/*` | Business service endpoints for Client requests |
| `/internal/management/*` | Business service endpoints for Management requests |
| `/internal/service/*` | Direct service-to-service endpoints |

### 6.2. Gateway Routing

The API Gateway uses reverse proxy routing to forward requests to the responsible service.

Example mappings:

| Gateway Endpoint | Service Endpoint |
|---|---|
| `/api/client/products` | `/internal/client/products` |
| `/api/management/products` | `/internal/management/products` |
| `/api/client/orders` | `/internal/client/orders` |
| `/api/management/orders` | `/internal/management/orders` |

These examples illustrate namespace mapping rather than finalized endpoint contracts.

Only explicitly permitted routes may be exposed through the Gateway.

The `/internal/service/*` namespace must not be exposed through public Gateway routes.

### 6.3. Client and Management Separation

Client and Management APIs may expose different operations and response data according to their business requirements.

For example:

- Client APIs expose customer-facing product information.
- Management APIs may expose cost prices, inventory information, and administrative operations.

Business logic and repositories should be reused where appropriate.

Separate API namespaces must not result in unnecessary duplication of business logic.

Detailed API standards are documented in `api-conventions.md`.

## 7. Service Communication

### 7.1. Communication Protocol

Services communicate synchronously through HTTP-based REST APIs.

Axios is used for direct service-to-service HTTP communication.

The API Gateway uses reverse proxy routing rather than manually implementing an Axios request for every frontend endpoint.

### 7.2. Communication Flow

```mermaid
sequenceDiagram
    participant FE as Angular
    participant GW as API Gateway
    participant A as Business Service A
    participant B as Business Service B

    FE->>GW: HTTP Request
    GW->>GW: Authenticate and authorize route
    GW->>A: Forward request with trusted context
    A->>A: Validate internal authentication
    A->>B: Internal API request using Axios
    B->>B: Validate internal authentication
    B-->>A: Internal API response
    A-->>GW: Business response
    GW-->>FE: HTTP response
```

Authentication requirements depend on whether the requested route is public or protected.

### 7.3. Axios Configuration

Service-to-service HTTP clients should use consistent Axios configuration.

The configuration must support:

- Internal API key injection.
- Request ID propagation.
- Appropriate request timeouts.
- Consistent handling of communication failures.

An Axios Request Interceptor is used to attach internal authentication credentials.

Reusable technical configuration may be maintained in the shared package.

Automatic retries must not cause duplicate business operations.

## 8. Authentication and Security Architecture

### 8.1. User Authentication

Auth Service is responsible for authenticating accounts and issuing access and refresh tokens.

The API Gateway is responsible for validating user access tokens on protected frontend-facing routes.

After successful authentication, the Gateway forwards trusted user identity and role information to the responsible service.

Business services do not independently revalidate user access tokens for normal Gateway-forwarded requests.

Refresh-token validation remains the responsibility of Auth Service.

### 8.2. Internal Authentication

Internal communication is protected using a shared `INTERNAL_API_KEY`.

The API Gateway and business services obtain this key from their environment configuration.

Each business service validates the internal API key before processing protected internal requests.

The internal API key must:

- Never be exposed to the frontend.
- Never be hardcoded in source code.
- Never be committed to the repository.
- Never be included in application logs.

The shared key establishes a trusted internal service boundary. It does not provide independent service identities or fine-grained service-to-service permissions.

### 8.3. Trusted Request Context

The API Gateway must remove untrusted client-supplied internal authentication and identity headers before forwarding requests.

Trusted identity information must be derived from successfully authenticated user credentials.

Business services must not trust arbitrary identity information supplied by the frontend.

### 8.4. Authorization

The system uses fixed account roles:

- `CUSTOMER`
- `STAFF`
- `ADMIN`

Authorization is divided into two levels:

**Gateway-level authorization**

Controls access to public, authenticated Client, and Management routes.

**Business-level authorization**

Controls resource ownership, business permissions, and allowed operations within the responsible service.

The detailed permission matrix must be defined before implementing role-sensitive business operations.

### 8.5. Independent Authentication Sessions

Client and Management authentication sessions must remain independent.

Each application area maintains its own:

- Authentication state.
- Session credentials.
- Route protection.
- Logout behavior.

Logging out of one application area must not automatically terminate the other application's session.

The exact token storage and session implementation must be finalized before authentication integration.

### 8.6. Network Boundary

Business service ports are available during local development.

In a deployed environment, business services should remain within a private network boundary rather than being directly exposed to external clients.

Internal API authentication must still be enforced.

## 9. Cross-Service Data Consistency

### 9.1. Consistency Strategy

The system uses compensating transactions through synchronous HTTP communication.

A local Prisma transaction cannot provide atomicity across independent service databases.

When a business operation involves multiple services, the initiating service coordinates the required operations.

If a later operation fails, previously completed operations must be compensated where appropriate.

### 9.2. Conceptual Example

```mermaid
flowchart TD
    A[Start cross-service operation] --> B[Execute operation A]
    B --> C{Operation A successful?}
    C -- No --> F[Return failure]
    C -- Yes --> D[Execute operation B]
    D --> E{Operation B successful?}
    E -- Yes --> G[Complete operation]
    E -- No --> H[Compensate operation A]
    H --> I{Compensation successful?}
    I -- Yes --> F
    I -- No --> J[Record failure for recovery]
```

This diagram illustrates the consistency strategy. Actual operation ordering depends on the approved business workflow.

### 9.3. Compensation Requirements

Cross-service workflows must consider:

- Local transaction boundaries.
- Partial failures.
- Request timeouts.
- Unknown operation outcomes.
- Duplicate requests.
- Idempotent business operations.
- Compensation failures.
- Recovery and retry requirements.

Failed compensation must not be silently ignored.

The system must not report successful completion when required operations remain inconsistent.

Detailed orchestration, idempotency, persistence, and recovery mechanisms must be finalized for each relevant business workflow before implementation.

Any required database or architectural changes must follow the approval process defined in `AGENTS.md`.

## 10. Shared Package Architecture

### 10.1. Purpose

The lightweight shared package is located at:

`backend/shared/`

It provides reusable technical utilities for the API Gateway and business services.

It is a library, not an independently running service.

### 10.2. Permitted Responsibilities

The shared package may contain:

- Standard API response utilities.
- Common error definitions and handling.
- Internal authentication middleware.
- Request ID utilities.
- Axios client configuration.
- Pino logging configuration.
- Shared technical types.
- General-purpose utilities.

### 10.3. Restrictions

The shared package must not contain:

- Domain-specific business logic.
- Service-specific repositories.
- Prisma clients.
- Database connections.
- Database schemas.
- Credentials or secrets.
- Dependencies on individual business services.

Each service executes imported shared code within its own process.

The shared package does not provide shared runtime memory or centralized application state.

The package linking and build configuration must be finalized during implementation.

## 11. Logging and Request Tracking

### 11.1. Structured Logging

Pino is used for structured application logging.

Logs should provide sufficient context to investigate application behavior and failures.

Sensitive information must not be logged, including:

- Passwords.
- Access tokens.
- Refresh tokens.
- OTP codes.
- Internal API keys.
- External provider credentials.
- Sensitive payment information.

### 11.2. Request ID

The API Gateway generates a request ID for incoming frontend requests.

The request ID is propagated through related internal service calls using the `x-request-id` header.

Services should include the request ID in relevant structured logs.

```mermaid
flowchart LR
    A[API Gateway] -->|Request ID| B[Service A]
    B -->|Same Request ID| C[Service B]
    C -->|Same Request ID| D[Service C]
```

This allows developers to trace related operations across multiple services without introducing a dedicated distributed tracing platform.

## 12. Health Check Architecture

Each backend application provides an individual health endpoint.

The Gateway's individual endpoint checks its own availability. Each business
service checks readiness using its own Prisma client.

The Gateway's development-only aggregate reports the availability of all six
business services. It runs the upstream checks concurrently with a fixed
deadline for each check. Health checks use dedicated payloads. See
[Health Check APIs](api-conventions.md#17-health-check-apis) for the contracts.

Health checks must:

- Use bounded request timeouts.
- Report unavailable services clearly.
- Avoid exposing sensitive configuration.
- Avoid performing unnecessary business operations.


## 13. External Service Integrations

The system uses external services where they provide practical business functionality.

| External Service | Purpose | Responsible Service |
|---|---|---|
| Google OAuth | External account authentication | Auth Service |
| Twilio | SMS OTP verification | Auth Service |
| SendGrid | Email OTP verification | Auth Service |
| Stripe | Online payments and refunds | Payment Service |
| Cloudinary | Profile image management | User Service |
| Cloudinary | Product image management | Product Service |

External provider credentials must be managed through environment configuration.

External service integration must remain within the responsible business service.

Cloudinary is shared as an external provider, but User Service and Product Service independently own their respective image-management operations.

No separate Media Service is required.

External provider availability, configuration, pricing, and compatibility must be verified before implementation.

Provider replacements must follow the approved change process.

## 14. Local Development Architecture

The local development environment consists of:

- Angular frontend.
- Seven independent Node.js backend processes.
- One PostgreSQL Docker container.
- Six independent logical PostgreSQL databases.

| Component | Port |
|---|---:|
| Angular Frontend | 4200 |
| API Gateway | 3000 |
| Auth Service | 3001 |
| User Service | 3002 |
| Product Service | 3003 |
| Order Service | 3004 |
| Payment Service | 3005 |
| Promotion Service | 3006 |
| PostgreSQL | 5432 |

Docker Compose manages the PostgreSQL environment.

Backend applications run independently using their respective npm scripts.

The root environment configuration is used for Docker Compose, while backend applications maintain their own environment configuration.

Database initialization scripts are maintained in `docker/init-db/`.

Database seeding should provide consistent development data across service boundaries.

Detailed seeding implementation remains to be finalized.

## 15. Architecture Scope Control

The current architecture does not require:

- Additional business services.
- A separate Media Service.
- Cross-database access.
- Distributed database transactions.
- A dedicated distributed tracing platform.
- A centralized logging platform.
- A dedicated monitoring dashboard.
- An event-driven messaging architecture.

Redis, RabbitMQ, GraphQL, and other additional technologies are not part of the currently approved baseline architecture.

They may be proposed when justified by actual project requirements.

Do not introduce architectural complexity solely because it is commonly used in larger production systems.

All proposed architectural changes must follow `RULE-00 — Flexibility & Mandatory Human Approval` in `AGENTS.md`.

## 16. Pending Technical Decisions

The following implementation details remain to be finalized:

- Reverse proxy library and configuration.
- Exact trusted identity header names.
- Client and Management token storage.
- Detailed role permission matrix.
- Cross-service operation ordering.
- Durable compensation and recovery mechanisms.
- Idempotency implementation.
- Database seeding implementation.
- External provider configuration and integration details.

These items are not authorization to invent or independently change business requirements.

Resolve them when their corresponding implementation tasks require a decision.

## 17. Related Documentation

- `README.MD` — Project overview and development environment.
- `AGENTS.md` — AI development rules and approval process.
- `database-design.md` — Database structures and data ownership.
- `business-rules.md` — Business requirements and workflows.
- `api-conventions.md` — API standards and conventions.
- `project-conventions.md` — Project organization and coding conventions.

## Final Principle

Maintain clear service boundaries, independent data ownership, secure communication, and practical implementation.

Prefer the simplest architecture that correctly satisfies the approved business requirements.

Architectural improvements are encouraged, but changes to approved decisions require explicit human review and acceptance.
