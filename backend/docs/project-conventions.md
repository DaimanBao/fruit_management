# Project Conventions — SOA Fruit Management

## 1. Purpose

This document defines the development conventions for SOA Fruit Management.

These conventions apply to all developers and AI agents working on the project.

The objectives are:

- Consistent project organization.
- Simple and readable source code.
- Clear separation of responsibilities.
- Maintainable implementations.
- Type safety.
- Secure configuration.
- Effective collaboration.
- Minimal unnecessary complexity.

All conventions are governed by `RULE-00 — Flexibility & Mandatory Human Approval` defined in `AGENTS.md`.

Conventions should improve development quality rather than introduce unnecessary development overhead.

## 2. Technology Stack

### 2.1. Core Technologies

| Technology | Purpose |
|---|---|
| Angular | Frontend development |
| Node.js | Backend runtime |
| Express.js 5 | Backend framework |
| TypeScript | Application development |
| PostgreSQL 17 | Relational database |
| Prisma 7 | Database access and migrations |
| Docker Compose | Local database infrastructure |
| REST | API communication |
| Axios | Service-to-service HTTP communication |
| JWT | User authentication |
| Zod | Input validation |
| Pino | Structured logging |
| dotenv | Environment configuration |

Use the versions declared in the corresponding package configuration files.

Do not independently upgrade, downgrade, replace, or introduce technologies without following the approved change process.

### 2.2. External Services

| Service | Purpose |
|---|---|
| Google OAuth | External authentication |
| Twilio | SMS OTP |
| SendGrid | Email OTP |
| Stripe | Online payments and refunds |
| Cloudinary | Image management |

External integrations must remain within their responsible business services.

Provider availability, configuration, compatibility, and integration feasibility must be verified before implementation.

## 3. Repository Structure

The repository follows a monorepo structure containing the frontend, backend applications, development infrastructure, and project documentation.

```text
fruit_management/
├── .agents/
│   └── skills/
├── .github/
├── .vscode/
├── backend/
│   ├── api-gateway/
│   ├── docs/
│   ├── scripts/
│   ├── services/
│   │   ├── auth-service/
│   │   ├── user-service/
│   │   ├── product-service/
│   │   ├── order-service/
│   │   ├── payment-service/
│   │   └── promotion-service/
│   └── shared/
├── docker/
│   └── init-db/
├── frontend/
├── .env.example
├── .gitignore
├── docker-compose.yaml
├── skills-lock.json
├── AGENTS.md
└── README.MD
```

This structure represents the intended repository organization.

Some directories or components may not yet be implemented.

Do not create unnecessary directories solely to reproduce this structure.

## 4. Backend Service Structure

### 4.1. Standard Service Organization

Business services should follow a consistent directory structure.

```text
service-name/
├── prisma/
│   ├── migrations/
│   └── schema.prisma
├── src/
│   ├── config/
│   ├── controllers/
│   ├── services/
│   ├── repositories/
│   ├── routes/
│   ├── middlewares/
│   ├── dtos/
│   ├── validators/
│   ├── clients/
│   ├── utils/
│   ├── types/
│   ├── generated/
│   │   └── prisma/
│   ├── app.ts
│   └── server.ts
├── .env
├── .env.example
├── package.json
├── package-lock.json
├── prisma7.config.ts
└── tsconfig.json
```

The structure is a convention rather than a requirement to create every directory immediately.

Create directories and files only when their responsibilities are required.

Preserve existing working configuration filenames unless a change is approved.

### 4.2. Directory Responsibilities

| Directory | Responsibility |
|---|---|
| config | Application and infrastructure configuration |
| controllers | HTTP request and response handling |
| services | Business logic and orchestration |
| repositories | Database access |
| routes | Endpoint registration |
| middlewares | Cross-cutting request processing |
| dtos | Request and response data contracts |
| validators | Input validation schemas |
| clients | Internal and external HTTP communication |
| utils | General-purpose helper functions |
| types | Shared service-level TypeScript types |
| generated | Generated Prisma Client and related artifacts |

Avoid creating directories with overlapping or unclear responsibilities.

### 4.3. Application Entry Points

`app.ts` is responsible for configuring the Express application.

Typical responsibilities include:

- Registering application middleware.
- Registering routes.
- Configuring request processing.
- Registering global error handling.
- Exporting the configured application.

`server.ts` is responsible for application startup.

Typical responsibilities include:

- Loading required configuration.
- Starting the HTTP server.
- Reporting startup information.
- Handling application shutdown when required.

Keep application configuration separate from server startup.

## 5. Backend Layered Architecture

### 5.1. Standard Request Flow

```mermaid
flowchart TD
    Request[HTTP Request]
    Request --> Route[Route]
    Route --> Middleware[Middleware]
    Middleware --> Controller[Controller]
    Controller --> Service[Service]
    Service --> Repository[Repository]
    Repository --> Prisma[Prisma Client]
    Prisma --> Database[(PostgreSQL)]
    Service --> Client[HTTP Client]
    Client --> External[Other Service or External Provider]
```

This diagram represents the general dependency direction.

Not every operation requires every layer.

Do not introduce empty pass-through layers or unnecessary abstractions solely to reproduce the diagram.

### 5.2. Routes

Routes are responsible for:

- Registering endpoint paths.
- Selecting HTTP methods.
- Applying required middleware.
- Connecting endpoints to controllers.

Routes must not contain domain-specific business logic or direct database operations.

### 5.3. Controllers

Controllers are responsible for:

- Receiving HTTP requests.
- Obtaining validated request data.
- Obtaining trusted authentication context.
- Calling the appropriate service operation.
- Returning standardized HTTP responses.

Controllers should remain focused on HTTP-related responsibilities.

Controllers must not contain complex business workflows or direct Prisma queries.

### 5.4. Services

Services are responsible for:

- Implementing business rules.
- Validating business conditions.
- Coordinating repositories.
- Managing business state transitions.
- Coordinating internal service calls.
- Coordinating external provider operations.
- Defining local transaction boundaries.
- Handling cross-service compensation when applicable.

Services should not depend directly on Express request and response objects.

Business logic should remain usable independently of HTTP transport.

### 5.5. Repositories

Repositories are responsible for:

- Retrieving database records.
- Creating database records.
- Updating database records.
- Deleting records where permitted.
- Executing database queries.
- Supporting local transactional operations.

Repositories must access only the database owned by their service.

Repositories should not contain HTTP request handling, external provider communication, or unrelated business orchestration.

Avoid unnecessary generic repository abstractions.

Use Prisma capabilities directly within repositories when appropriate.

### 5.6. Middleware

Middleware is responsible for reusable request-processing concerns.

Examples include:

- Authentication.
- Internal API authentication.
- Route-level authorization.
- Request validation.
- Request ID handling.
- Request logging.
- Rate limiting.
- Global error handling.

Resource-specific business authorization remains the responsibility of the appropriate business service.

Do not move complex business logic into middleware.

### 5.7. Validators

Validators define and validate incoming data structures.

Zod is used for validation.

Validators may validate:

- Request bodies.
- Path parameters.
- Query parameters.
- Required headers.
- Environment configuration when appropriate.

Validators must not replace business validation.

For example, a validator may verify that a quantity is positive, while the service determines whether sufficient stock exists.

### 5.8. DTOs

DTOs define data contracts between application boundaries.

DTOs may represent:

- Request data.
- Response data.
- Internal service requests.
- Internal service responses.
- External provider integration data.

Do not create DTOs that provide no meaningful boundary or type-safety benefit.

Avoid unnecessary duplication between Zod schemas and TypeScript types.

Infer types from validation schemas when this improves consistency and readability.

### 5.9. Clients

Clients encapsulate communication with other services or external providers.

Examples:

- User Service client.
- Product Service client.
- Promotion Service client.
- Payment Service client.
- Stripe client.
- Cloudinary client.

Clients are responsible for communication details rather than domain-specific business decisions.

Use Axios for internal service-to-service HTTP communication.

### 5.10. Utilities

Utilities contain reusable helper functions with clear technical responsibilities.

Examples include:

- Identifier formatting.
- Date utilities.
- String normalization.
- Decimal calculation helpers.
- General-purpose data transformations.

Do not use utility files as a dumping ground for unrelated business logic.

Business-specific behavior should remain within its responsible service.

## 6. API Gateway Organization

The API Gateway has different responsibilities from business services.

Its organization should reflect those responsibilities.

An illustrative structure is:

```text
api-gateway/
├── src/
│   ├── config/
│   ├── routes/
│   ├── middlewares/
│   ├── proxies/
│   ├── utils/
│   ├── types/
│   ├── app.ts
│   └── server.ts
├── .env
├── .env.example
├── package.json
└── tsconfig.json
```

The exact proxy organization must be finalized during Gateway implementation.

The Gateway does not require business repositories or Prisma configuration.

Do not force the Gateway to follow business-service layers that do not apply to its responsibilities.

The Gateway must remain focused on:

- Reverse proxy routing.
- User authentication.
- Route-level authorization.
- Trusted request context.
- Internal authentication.
- Request tracking.
- Upstream error handling.
- Aggregated health checks.

## 7. Shared Package Conventions

### 7.1. Purpose

The shared package is located at:

`backend/shared/`

It contains reusable technical components that provide meaningful benefits across multiple backend applications.

### 7.2. Suggested Organization

```text
shared/
├── src/
│   ├── responses/
│   ├── errors/
│   ├── middlewares/
│   ├── clients/
│   ├── logger/
│   ├── types/
│   ├── utils/
│   └── index.ts
├── package.json
└── tsconfig.json
```

This is an illustrative structure.

Create only the components required by actual implementation.

### 7.3. Permitted Shared Components

The shared package may contain:

- Standard API response helpers.
- Common application error definitions.
- Reusable error-handling utilities.
- Internal authentication middleware.
- Request ID utilities.
- Axios client configuration.
- Pino logging configuration.
- Shared technical types.
- General-purpose utilities.

### 7.4. Restrictions

The shared package must not contain:

- Service-specific business logic.
- Service-specific repositories.
- Database connections.
- Prisma clients.
- Database schemas.
- Credentials or secrets.
- Dependencies on individual business services.

The shared package must not become a common business layer that removes service independence.

### 7.5. Reuse Principles

Reuse code when:

- The responsibility is genuinely shared.
- The behavior is consistent across consumers.
- Reuse reduces maintenance effort.
- Reuse does not introduce unnecessary coupling.

Do not extract code into the shared package merely because two implementations appear similar.

The package name, dependency-linking strategy, and build configuration remain to be finalized.

## 8. Naming Conventions

### 8.1. Files and Directories

Use kebab-case for application files and directories.

Examples:

```text
product-service/
supplier-product.service.ts
supplier-product.repository.ts
product-image.controller.ts
internal-auth.middleware.ts
create-product.validator.ts
```

Framework-specific and existing configuration filenames may follow their established conventions.

### 8.2. TypeScript Naming

| Element | Convention | Example |
|---|---|---|
| Variable | camelCase | `supplierProduct` |
| Function | camelCase | `createOrder` |
| Method | camelCase | `findById` |
| Class | PascalCase | `OrderService` |
| Interface | PascalCase | `CreateOrderRequest` |
| Type | PascalCase | `OrderResponse` |
| Enum | PascalCase | `OrderStatus` |
| Enum value | UPPER_SNAKE_CASE | `REFUND_PENDING` |
| Constant | UPPER_SNAKE_CASE | `DEFAULT_PAGE_SIZE` |
| Environment variable | UPPER_SNAKE_CASE | `DATABASE_URL` |

Use meaningful names that communicate purpose.

Avoid unclear abbreviations and generic names when a more descriptive name is appropriate.

### 8.3. File Responsibility Suffixes

Use responsibility-based suffixes where appropriate.

| Responsibility | Example |
|---|---|
| Controller | `product.controller.ts` |
| Service | `product.service.ts` |
| Repository | `product.repository.ts` |
| Route | `product.route.ts` |
| Middleware | `auth.middleware.ts` |
| Validator | `product.validator.ts` |
| DTO | `product.dto.ts` |
| Client | `product.client.ts` |
| Type | `product.type.ts` |
| Configuration | `database.config.ts` |
| Utility | `decimal.util.ts` |

These suffixes are conventions for readability rather than requirements to split every responsibility into a separate file.

### 8.4. Function Naming

Function names should describe their behavior.

Examples:

```typescript
createProduct()
findProductById()
updateSupplier()
restoreCategory()
deductStock()
releaseVoucherUsage()
confirmOrder()
calculateOrderTotal()
```

Boolean values and predicates should use meaningful names.

Examples:

```typescript
isActive
isAvailable
hasPermission
canCancelOrder
isVoucherExpired
```

Avoid misleading function names that conceal important side effects.

### 8.5. Database Naming

Follow the database naming conventions defined in `database-design.md`.

### 8.6. API Naming

Follow the endpoint, JSON field, and error-code naming conventions defined in `api-conventions.md`.

## 9. Code Quality

### 9.1. Core Principles

Apply the following principles pragmatically:

- Clean Code.
- KISS.
- DRY.
- Separation of Concerns.
- Single Responsibility.
- High Cohesion.
- Low Coupling.

Do not introduce complexity solely to demonstrate knowledge of architectural patterns.

Prefer the simplest implementation that correctly satisfies approved requirements.

### 9.2. Readable Control Flow

Prefer clear and understandable control flow.

Use:

- Meaningful variable names.
- Guard clauses where appropriate.
- Explicit conditions.
- Straightforward execution sequences.
- Focused functions.

Avoid:

- Unnecessary nested conditions.
- Complex chained expressions that reduce readability.
- Excessive ternary expressions.
- Unnecessary callbacks.
- Hidden side effects.
- Premature abstractions.

### 9.3. Guard Clauses

Guard clauses may improve readability by handling invalid conditions early.

Illustrative example:

```typescript
if (!product) {
  throw new Error('Product not found');
}

if (!product.isActive) {
  throw new Error('Product is unavailable');
}

// Continue the business operation.
```

This example demonstrates control flow only.

Actual implementations must use the approved application error-handling mechanism.

### 9.4. Function and File Size

Functions and files should remain focused and understandable.

Do not enforce arbitrary line-count limits.

Extract a function or file when extraction provides a meaningful benefit, such as:

- Clearer responsibility.
- Improved readability.
- Appropriate reuse.
- Independent testing.
- Reduced unnecessary complexity.

Do not split a straightforward business operation into many small functions merely to satisfy a stylistic preference.

### 9.5. Classes and Functions

Use classes or functions according to the needs of the implementation.

Do not introduce classes solely to imitate enterprise architecture.

Do not introduce inheritance, factories, dependency injection containers, or design patterns without a practical requirement.

The exact implementation style may be selected within permitted technical autonomy.

### 9.6. Code Reuse

Reuse existing implementations when appropriate.

Avoid unnecessary duplication, but do not force unrelated business operations into a shared abstraction.

Similar code may remain separate when the responsibilities or future business requirements differ.

### 9.7. Comments

Write source code comments in English.

Comments should explain:

- Non-obvious business constraints.
- Important technical decisions.
- Complex calculations.
- Concurrency requirements.
- Security-sensitive behavior.
- Compensation and recovery behavior.

Avoid comments that merely repeat obvious code.

Keep comments consistent with the implementation.

### 9.8. Formatting

Maintain consistent formatting within each application.

Follow existing repository formatting configuration when available.

Do not perform unrelated repository-wide formatting during feature implementation.

The exact formatter and linting configuration must be finalized before introducing additional tooling.

## 10. TypeScript Conventions

### 10.1. Type Safety

Maintain strong TypeScript type safety.

Use strict compiler settings according to the approved application configuration.

Avoid unnecessary use of:

- `any`
- Unsafe type assertions.
- Non-null assertions without justification.
- Suppressed TypeScript errors.

Do not disable type checking merely to make an implementation compile.

### 10.2. Type Definitions

Use explicit types where they improve clarity and contract safety.

Prefer type inference for straightforward local values.

Use interfaces and type aliases according to their practical suitability.

Do not create complex generic types when a simple type is sufficient.

### 10.3. External Data

Treat external and unvalidated data as untrusted.

Validate external data before relying on its structure.

A TypeScript type assertion does not perform runtime validation.

### 10.4. Asynchronous Operations

Use async/await for asynchronous workflows when it improves readability.

Handle rejected promises appropriately.

Do not ignore asynchronous operation failures.

Do not execute dependent business operations concurrently when their ordering is required.

Parallel execution should be used only when the operations are independent and the behavior is safe.

### 10.5. Null and Undefined

Handle nullable and optional values explicitly.

Respect the nullability defined by Prisma schemas and API contracts.

Do not use placeholder values to conceal missing required business information.

## 11. Database Access Conventions

### 11.1. Prisma Client

Each business service maintains its own generated Prisma Client.

The generated client is located under:

`src/generated/prisma/`

Generated Prisma Client files must not be committed to the repository.

Use the Prisma configuration already established within the corresponding service.

### 11.2. Database Ownership

Each service accesses only its own database.

Do not import another service's Prisma Client.

Do not create direct cross-service database queries.

Use approved internal APIs to access information owned by other services.

### 11.3. Query Design

Write queries that retrieve only the data required by the operation.

Use appropriate Prisma features such as:

- `select`
- `include`
- `where`
- `orderBy`
- Pagination
- Local transactions
- Atomic updates

Avoid unnecessary database queries and excessive data retrieval.

Do not introduce query optimization complexity without a meaningful requirement.

### 11.4. Transactions

Use local database transactions when multiple related database operations must succeed or fail together.

The service layer determines the business transaction boundary.

Repositories participate in the corresponding database transaction where necessary.

Avoid unnecessarily long transactions.

Do not assume that an HTTP request to another service participates in a local Prisma transaction.

Cross-service consistency must follow the approved compensation strategy.

### 11.5. Concurrency

Operations involving shared mutable business data must account for concurrent requests.

Examples include:

- Stock deduction.
- Stock restoration.
- Voucher reservation.
- Voucher release.
- Payment processing.
- Order lifecycle transitions.
- Main-image selection.
- OTP consumption.

Use appropriate database operations and concurrency controls.

Do not rely solely on an earlier read when another request may modify the same data before a subsequent write.

### 11.6. Decimal Values

Use appropriate decimal arithmetic for monetary values and product quantities.

Avoid unsafe conversions that may introduce precision loss.

Follow the approved rounding and API serialization policies when finalized.

### 11.7. Schema and Migration Control

The initial database schemas and migrations have been completed for all six business services according to the project owner's confirmation.

Do not recreate or reset the databases unnecessarily.

Do not modify approved schemas or create new schema-changing migrations without following RULE-00.

Inspect existing schemas and migrations before implementing database-related functionality.

## 12. Validation Conventions

### 12.1. Input Validation

Use Zod to validate incoming API data.

Validation should occur at the appropriate application boundary before business operations are executed.

Validate:

- Required fields.
- Data types.
- Allowed values.
- String lengths.
- Numeric ranges.
- UUID formats.
- Applicable date and input formats.

### 12.2. Business Validation

Business validation belongs to the responsible service.

Examples include:

- Username availability.
- Product availability.
- Sufficient inventory.
- Valid order lifecycle transitions.
- Voucher eligibility.
- Account ownership.
- Payment eligibility.

Do not assume that structurally valid input is valid business input.

### 12.3. Database Constraints

Database constraints provide an additional layer of data integrity.

Application validation must not replace required database constraints.

Expected database constraint failures must be handled consistently.

### 12.4. Validation Reuse

Reuse validation schemas when their requirements are genuinely identical.

Do not combine unrelated request schemas solely to reduce file count.

Keep request contracts understandable and explicit.

## 13. Error Handling Conventions

### 13.1. Centralized Error Handling

Each backend application must use centralized error handling.

Use the standard API response envelope defined in `api-conventions.md`.

Avoid implementing inconsistent error response logic in individual controllers.

### 13.2. Expected Errors

Expected application errors include:

- Invalid input.
- Missing resources.
- Duplicate records.
- Insufficient permissions.
- Invalid business states.
- Insufficient inventory.
- Expired promotions.
- External service failures.

Expected errors should provide meaningful HTTP statuses and stable error codes.

### 13.3. Unexpected Errors

Unexpected errors must be:

- Handled safely.
- Logged appropriately.
- Converted into suitable API responses.
- Prevented from exposing internal implementation details.

Do not silently ignore unexpected failures.

### 13.4. Error Propagation

Allow errors to propagate to the appropriate handling boundary.

Catch errors when the implementation needs to:

- Recover from the failure.
- Translate an external or database error.
- Perform compensation.
- Add meaningful context.
- Execute required cleanup.

Avoid unnecessary try/catch blocks that only rethrow the same error.

### 13.5. Express Error Handling

Use error-handling behavior compatible with Express 5.

Do not introduce redundant asynchronous controller wrappers without a practical requirement.

The exact shared application error structure must be finalized during backend foundation implementation.

## 14. Logging Conventions

### 14.1. Logging Library

Pino is used for structured backend logging.

Use consistent logging configuration across backend applications.

Reusable logging configuration may be maintained in the shared package.

### 14.2. Log Levels

Use appropriate logging levels.

| Level | Typical Purpose |
|---|---|
| trace | Highly detailed diagnostic information |
| debug | Development and diagnostic information |
| info | Normal application events |
| warn | Recoverable problems and unexpected conditions |
| error | Failed operations and application errors |
| fatal | Critical failures preventing continued operation |

Use logging levels proportionally.

Avoid excessive logging that makes important events difficult to identify.

### 14.3. Request Tracking

Include the request ID in relevant logs.

Propagate `x-request-id` through related service calls.

Logs should provide enough context to identify the responsible service and operation.

### 14.4. Sensitive Information

Never log:

- Passwords.
- Password hashes.
- OTP codes.
- OTP hashes.
- Access tokens.
- Refresh tokens.
- Internal API keys.
- External provider secrets.
- Sensitive payment information.

Avoid unnecessary logging of personal information.

### 14.5. Console Logging

Prefer the configured application logger for normal backend application logging.

Temporary diagnostic output must not become uncontrolled production logging.

## 15. Environment and Configuration

### 15.1. Environment Variables

Use environment variables for environment-specific configuration and secrets.

Examples:

```text
PORT
DATABASE_URL
INTERNAL_API_KEY
JWT_SECRET
LOG_LEVEL
USER_SERVICE_URL
PRODUCT_SERVICE_URL
```

These names are illustrative except where already established by the approved architecture or existing configuration.

Do not independently finalize new security configuration contracts through examples.

### 15.2. Environment Files

Each backend application maintains its own environment configuration.

The root environment configuration is used for Docker Compose.

The actual `.env` files must not be committed.

Provide `.env.example` files containing the required configuration names and safe placeholder values.

### 15.3. Configuration Validation

Required configuration should be validated during application startup.

Missing or invalid critical configuration must be reported clearly.

Do not silently use insecure default values for credentials or secrets.

### 15.4. Hardcoding

Do not hardcode:

- Credentials.
- API keys.
- Tokens.
- Environment-specific service URLs.
- Dynamic business data.
- Configurable business policies.
- Database-generated identifiers.

Use appropriate configuration, database records, enums, or meaningful constants.

Genuinely invariant technical values may be represented by constants.

Do not introduce a database table or configuration system for every fixed value.

## 16. Frontend Conventions

### 16.1. Angular Organization

The frontend uses Angular.

Maintain clear separation between Client and Management functionality.

An illustrative feature-based structure is:

```text
frontend/
└── src/
    └── app/
        ├── core/
        ├── shared/
        ├── client/
        ├── management/
        ├── app.config.ts
        └── app.routes.ts
```

The exact frontend directory structure remains to be finalized.

Do not create unnecessary Angular abstractions or modules solely to reproduce this example.

### 16.2. Feature Organization

Group related frontend functionality by business feature where appropriate.

A feature may contain:

- Pages.
- Components.
- Services.
- Models.
- Routes.
- Feature-specific utilities.

Create additional directories only when the feature's complexity justifies them.

### 16.3. Components

Components are responsible for:

- Rendering user interfaces.
- Handling user interaction.
- Managing appropriate presentation state.
- Coordinating frontend services.

Avoid placing complex API communication and unrelated business logic directly inside components.

### 16.4. Angular Services

Angular services may handle:

- API communication.
- Authentication state.
- Reusable application logic.
- Shared feature state.
- Data transformations.

Avoid unnecessary service abstractions for trivial operations.

### 16.5. Forms

Prefer Angular Reactive Forms for form handling.

Frontend validation should provide clear feedback to users.

Backend validation remains authoritative.

Do not rely exclusively on frontend form validation to enforce business rules.

### 16.6. API Communication

Frontend applications communicate through the API Gateway.

Do not hardcode individual business service URLs in frontend components.

Use the approved Client and Management API namespaces.

Use typed request and response contracts.

### 16.7. Authentication Separation

Client and Management must maintain independent authentication states and sessions.

Their authentication logic must not unintentionally overwrite each other's credentials.

Route guards and HTTP interceptors should respect the application area's authentication context.

The exact implementation must follow the finalized authentication design.

### 16.8. State Management

Use Angular's existing capabilities where they satisfy the requirements.

Avoid introducing additional state management libraries without a practical need and approval.

Use RxJS, Signals, and other Angular mechanisms according to their appropriate responsibilities.

Do not force every feature to use the same state-management technique.

### 16.9. UI and UX

Maintain consistent and understandable user interfaces.

Consider:

- Loading states.
- Empty states.
- Error states.
- Form validation feedback.
- Responsive layouts.
- Accessibility.
- Clear business status presentation.

Do not silently redesign existing approved interfaces.

Frontend design improvements may be proposed through the approved change process.

## 17. Security Conventions

### 17.1. Authentication

Follow the centralized authentication architecture defined in `architecture.md`.

Do not independently introduce alternative authentication mechanisms.

### 17.2. Authorization

Enforce authorization at the appropriate backend boundary.

Validate:

- Required authentication.
- Caller role.
- Resource ownership.
- Business permissions.
- Applicable resource state.

Frontend route guards are not sufficient authorization enforcement.

### 17.3. Sensitive Data

Sensitive data must not be exposed through:

- API responses.
- Application logs.
- Git commits.
- Client-side configuration.
- Error messages.

### 17.4. Internal Communication

Protect internal service endpoints using the approved internal API key mechanism.

Do not trust identity headers supplied directly by external clients.

### 17.5. External Integrations

Validate external provider responses and notifications.

Follow applicable provider security requirements.

Do not treat frontend redirects as proof of successful payment.

### 17.6. Dependency Security

Use approved dependencies.

Investigate relevant dependency security issues.

Do not perform uncontrolled dependency upgrades or replace existing libraries without evaluating their impact.

## 18. Testing and Verification

### 18.1. Testing Principles

Testing should be proportional to implementation complexity and risk.

Prioritize business correctness rather than arbitrary test-count or coverage targets.

### 18.2. Verification Types

Relevant verification may include:

- TypeScript type checking.
- Backend builds.
- Angular builds.
- Prisma schema validation.
- Unit tests.
- Integration tests.
- API tests.
- Manual functional testing.
- Regression testing.

The exact testing frameworks and test directory organization remain to be finalized.

### 18.3. Business-Critical Testing

Pay particular attention to:

- Authentication and authorization.
- OTP verification.
- Account ownership.
- Product availability.
- Inventory deduction and restoration.
- Order status transitions.
- Voucher usage limits.
- Payment processing.
- Refund operations.
- Cross-service compensation.

Test important failure cases in addition to successful operations.

### 18.4. Test Data

Use controlled development or testing data.

Do not use real customer information or production credentials for testing.

Do not perform destructive testing against databases containing important data without explicit authorization.

### 18.5. Test Integrity

Do not modify tests merely to conceal implementation failures.

Tests should reflect approved business behavior.

When requirements change through an approved decision, update affected tests accordingly.

Report actual verification results and remaining limitations.

## 19. Refactoring Conventions

### 19.1. Refactoring Purpose

Refactoring should improve:

- Readability.
- Maintainability.
- Responsibility separation.
- Appropriate code reuse.
- Technical consistency.
- Unnecessary complexity.

Refactoring should preserve approved business behavior unless a behavior change is explicitly approved.

### 19.2. Refactoring Scope

Understand the existing implementation before refactoring.

Identify relevant dependencies and affected behavior.

Keep refactoring within the assigned scope.

Do not perform unrelated architectural rewrites.

### 19.3. Simplification

Prefer removing unnecessary complexity over introducing additional abstractions.

Potential simplifications include:

- Removing redundant conditions.
- Consolidating genuinely duplicated logic.
- Improving naming.
- Removing unnecessary intermediate layers.
- Simplifying control flow.
- Removing verified unused code.

Do not remove code solely because it appears unused without checking relevant references and runtime behavior.

### 19.4. Verification

Verify relevant behavior after refactoring.

Distinguish between:

- Refactoring.
- Bug fixes.
- Business behavior changes.
- Performance optimization.
- Architecture changes.
- Database changes.

Changes to approved decisions must follow RULE-00.

## 20. Git and Collaboration

### 20.1. Branch Strategy

The repository uses:

- `main` for stable versions.
- `develop` for active development and integration.
- Separate working branches for assigned tasks.

Direct pushes to protected branches are prohibited according to the approved repository workflow.

### 20.2. Working Branches

Use descriptive branch names.

Illustrative examples:

```text
feature/auth-registration
feature/product-management
feature/order-checkout
fix/inventory-validation
refactor/shared-error-handling
docs/api-conventions
```

Branch naming examples are recommended conventions rather than mandatory prefixes until formally approved.

### 20.3. Commits

Commits should contain focused and related changes.

Use clear commit messages that describe the purpose of the change.

Illustrative examples:

```text
feat(auth): implement customer registration
fix(product): prevent negative inventory
refactor(order): simplify checkout validation
docs: update database design
```

Do not include unrelated modifications in the same commit.

Do not commit sensitive information or generated artifacts.

### 20.4. Pull Requests

Pull Requests should provide sufficient information for review.

Include relevant:

- Change summary.
- Affected services.
- Verification results.
- Known limitations.
- Database or API impact.
- Approved design changes where applicable.

Follow existing repository branch protection and review requirements.

Do not bypass mandatory review or approval.

### 20.5. AI Agent Git Operations

AI agents must follow the Git authorization requirements defined in `AGENTS.md`.

Preserve unrelated developer changes.

Do not perform unauthorized commits, pushes, merges, or destructive Git operations.

## 21. Repository Tracking

### 21.1. Files That Should Be Tracked

Track relevant project source and configuration files, including:

- Application source code.
- Prisma schemas.
- Prisma migrations.
- Package configuration files.
- Package lock files.
- `.env.example` files.
- Docker configuration.
- Database initialization scripts.
- Project documentation.
- Project-level Agent Skills.
- `skills-lock.json`.
- Shared VS Code workspace configuration.
- Shared development scripts.

### 21.2. Files That Must Not Be Tracked

Exclude:

- Actual `.env` files.
- Credentials and secrets.
- `node_modules/`.
- Generated Prisma Client files.
- Compiled application output.
- Temporary files.
- Application logs.
- Local database data.
- Unnecessary machine-specific configuration.

Review `.gitignore` when introducing new generated files or development tooling.

Do not ignore shared project configuration solely because it is stored in a hidden directory.

## 22. Development Workflow

Follow the AI development workflow defined in `AGENTS.md`.

A typical business implementation should involve:

1. Understanding the approved business requirements.
2. Inspecting relevant schemas and existing implementation.
3. Identifying affected services and contracts.
4. Selecting a straightforward implementation approach.
5. Resolving pending decisions when necessary.
6. Implementing the required functionality.
7. Verifying relevant behavior.
8. Reviewing code quality and business correctness.
9. Updating affected documentation.
10. Reporting implementation results.

Do not introduce unnecessary planning overhead for straightforward tasks.

Do not skip mandatory approval when changing approved decisions.

## 23. Documentation Conventions

Technical documentation is maintained in English.

Project documentation includes:

| Document | Responsibility |
|---|---|
| `README.MD` | Project overview and development setup |
| `AGENTS.md` | AI development rules and approval process |
| `architecture.md` | System architecture |
| `database-design.md` | Database design and constraints |
| `business-rules.md` | Business requirements |
| `api-conventions.md` | API standards and contracts |
| `project-conventions.md` | Development conventions |

Keep each document focused on its intended responsibility.

Avoid unnecessary duplication between documents.

Update affected documentation when approved decisions change.

Do not modify documentation to justify an unauthorized implementation.

Distinguish approved decisions, implementation examples, proposed conventions, and unresolved requirements.

## 24. Pending Technical Conventions

The following details remain to be finalized when required:

- Shared package name and dependency-linking strategy.
- Shared package build configuration.
- Exact application error structure.
- Reverse proxy library and configuration.
- Frontend directory organization.
- Angular authentication state implementation.
- Angular API client organization.
- Formatting and linting configuration.
- Testing frameworks and test organization.
- Environment validation implementation.
- Standard business identifier generation helpers.
- Decimal arithmetic and serialization implementation.
- Local transaction integration between services and repositories.
- Idempotency implementation.
- Database seeding workflow.

These pending items are not authorization to introduce unapproved technologies, change database schemas, or invent business requirements.

Resolve them according to actual implementation needs.

## Final Principle

Write code that is simple enough to understand, structured enough to maintain, and reliable enough to satisfy approved business requirements.

Do not confuse professional software development with unnecessary complexity.

Use conventions to improve consistency rather than restrict reasonable technical judgment.

Developers and AI agents are encouraged to propose improvements.

Every change to an approved project convention requires explicit human review and acceptance.