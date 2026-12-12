# API Conventions — SOA Fruit Management

## 1. Purpose

This document defines the common API conventions for SOA Fruit Management.

These conventions apply to:

- Angular frontend applications.
- API Gateway.
- Business services.
- Internal service-to-service communication.
- Shared API utilities.

The objectives are:

- Consistent API design.
- Predictable request and response structures.
- Clear API boundaries.
- Secure communication.
- Consistent error handling.
- Maintainable frontend and backend integration.

All approved API conventions are governed by `RULE-00 — Flexibility & Mandatory Human Approval` defined in `AGENTS.md`.

## 2. API Architecture

The system uses REST APIs over HTTP.

Frontend applications communicate with business services through the API Gateway.

Business services communicate directly with each other through internal REST APIs using Axios.

```mermaid
flowchart LR
    Client[Angular Client] --> Gateway[API Gateway]
    Management[Angular Management] --> Gateway
    Gateway --> ServiceA[Business Service A]
    Gateway --> ServiceB[Business Service B]
    ServiceA -->|Internal REST API / Axios| ServiceB
```

Frontend applications must not directly access business service endpoints.

The API Gateway must not implement domain-specific business logic.

## 3. API Namespaces

### 3.1. Namespace Structure

| Namespace | Consumer | Purpose |
|---|---|---|
| `/api/client/*` | Angular Client | Customer-facing APIs |
| `/api/management/*` | Angular Management | Management-facing APIs |
| `/internal/client/*` | API Gateway | Client operations within business services |
| `/internal/management/*` | API Gateway | Management operations within business services |
| `/internal/service/*` | Business services | Direct service-to-service operations |

### 3.2. Client API

The Client namespace supports:

- Public product browsing.
- Customer authentication.
- Customer registration.
- Personal account management.
- Shopping cart operations.
- Checkout.
- Order history.
- Payment operations.
- Promotion-related operations.

Public endpoints do not require user authentication.

Protected endpoints require valid authentication and applicable business authorization.

### 3.3. Management API

The Management namespace supports authorized STAFF and ADMIN operations.

Management APIs may expose business information that must not be available through Client APIs.

Examples include:

- Product cost prices.
- Inventory thresholds.
- Supplier contact information.
- Administrative account information.
- Internal business reports.

Management access must follow the approved role permission matrix.

Authentication endpoints may have explicitly permitted public access where required.

### 3.4. Service-to-Service API

The `/internal/service/*` namespace is reserved for direct communication between business services.

Examples of internal operations include:

- Retrieving required user information.
- Creating user profiles during registration.
- Validating product availability.
- Deducting and restoring inventory.
- Reserving and releasing voucher usage.
- Creating payment records.
- Communicating payment outcomes.

These endpoints must not be exposed through public Gateway routes.

## 4. API Gateway Routing

The API Gateway uses reverse proxy routing.

Example route mappings:

| Public Gateway Route | Internal Service Route |
|---|---|
| `/api/client/products` | `/internal/client/products` |
| `/api/management/products` | `/internal/management/products` |
| `/api/client/orders` | `/internal/client/orders` |
| `/api/management/orders` | `/internal/management/orders` |

The Gateway must:

- Route requests to the correct business service.
- Expose only explicitly permitted routes.
- Apply the required authentication and route-level authorization.
- Attach trusted internal authentication information.
- Propagate request IDs.
- Preserve applicable HTTP methods.
- Forward request parameters, query parameters, and request bodies correctly.
- Forward upstream response bodies and HTTP status codes.

The Gateway must not automatically expose every endpoint available within a business service.

The examples in this document illustrate conventions and do not establish finalized endpoint contracts.

## 5. REST API Design

### 5.1. Resource Naming

Prefer resource-oriented endpoint names.

Use:

- Lowercase URL paths.
- Kebab-case for multi-word path segments.
- Plural nouns for resource collections where appropriate.
- Meaningful resource identifiers.

Examples:

```text
/api/client/products
/api/client/orders
/api/management/suppliers
/api/management/product-discounts
/api/management/supplier-products
```

Avoid unnecessary action-oriented names for standard CRUD operations.

Explicit action endpoints are permitted when an operation represents a meaningful business action rather than ordinary resource modification.

### 5.2. HTTP Methods

| Method | Purpose |
|---|---|
| GET | Retrieve resources |
| POST | Create resources or execute business operations |
| PUT | Replace a complete resource representation |
| PATCH | Partially update a resource |
| DELETE | Remove or soft-delete a resource |

Use HTTP methods according to their intended semantics.

GET requests must not perform business mutations.

The appropriate method for a specific operation must be defined in its API contract.

### 5.3. Resource Identifiers

Use path parameters to identify specific resources.

Illustrative examples:

```text
GET /api/client/products/:id
GET /api/client/orders/:id
PATCH /api/management/suppliers/:id
DELETE /api/management/categories/:id
```

Resource identifiers must be validated before use.

An identifier supplied by a client does not establish resource ownership or authorization.

### 5.4. Business Actions

Explicit action endpoints may be used for operations involving business rules or lifecycle transitions.

Illustrative examples:

```text
POST /api/management/orders/:id/confirm
POST /api/management/orders/:id/ship
POST /api/management/orders/:id/complete
POST /api/client/orders/:id/cancel
POST /api/management/products/:id/restore
```

Business action endpoints must enforce:

- Valid resource state.
- Caller authorization.
- Applicable business constraints.
- Required data consistency.
- Protection against duplicate execution where necessary.

Do not expose unrestricted status modification when an operation requires controlled lifecycle transitions.

### 5.5. Soft Deletion

DELETE operations must follow the lifecycle of the corresponding resource.

For models supporting soft deletion, DELETE does not imply physical database deletion.

Transactional resources such as orders and payments must follow their approved business lifecycle rather than generic deletion operations.

## 6. Request Conventions

### 6.1. Request Body

Standard API request bodies use JSON.

```http
Content-Type: application/json
```

Use camelCase for JSON field names.

Example:

```json
{
  "displayName": "Example Customer",
  "phone": "0900000000",
  "address": "Example address"
}
```

Do not expose raw database models as unrestricted request bodies.

Use explicit request DTOs to define accepted fields.

### 6.2. Path Parameters

Path parameters identify specific resources.

Examples:

```text
/products/:id
/orders/:id
/suppliers/:id
```

UUID parameters must be validated before database operations.

### 6.3. Query Parameters

Query parameters are used for:

- Pagination.
- Searching.
- Filtering.
- Sorting.

Illustrative example:

```text
GET /api/management/products?page=1&limit=20&search=orange&categoryId=example-uuid
```

Supported query parameters must be explicitly defined for each endpoint.

Do not pass arbitrary client-provided query objects directly to Prisma.

### 6.4. File Uploads

File-upload endpoints may use:

```http
Content-Type: multipart/form-data
```

Uploaded files must be validated before processing.

Validation should consider:

- Supported file types.
- File size.
- Actual file content.
- Applicable authorization.
- Resource ownership.

The exact upload limits and supported formats must be finalized during image-management implementation.

### 6.5. Request Validation

Zod is used for API input validation.

Validate applicable:

- Request bodies.
- Path parameters.
- Query parameters.
- Required headers.

Validation must cover:

- Required fields.
- Data types.
- String lengths.
- Allowed enum values.
- Numeric ranges.
- UUID formats.
- Date formats.
- Applicable input formats.

Input validation does not replace business validation.

For example, validating that `quantity` is a positive decimal does not establish that sufficient inventory exists.

## 7. API Response Standard

### 7.1. General Response Structure

Standard JSON API responses use a consistent response envelope.

Successful responses contain:

- `success`
- `message`
- `data`

Failed responses contain:

- `success`
- `message`
- `errorCode`
- `data`

Paginated responses additionally contain `pagination`.

The response envelope must remain consistent across the API Gateway and business services.

### 7.2. Successful Response

Example:

```json
{
  "success": true,
  "message": "Product retrieved successfully",
  "data": {
    "id": "example-uuid",
    "name": "Orange",
    "price": 45000
  }
}
```

Rules:

- `success` is true.
- `message` provides a human-readable description.
- `data` contains the operation result.
- The HTTP status code must reflect the actual result.

The fields inside `data` depend on the endpoint contract.

### 7.3. Successful Creation

HTTP status: `201 Created`

```json
{
  "success": true,
  "message": "Category created successfully",
  "data": {
    "id": "example-uuid",
    "name": "Citrus"
  }
}
```

### 7.4. Successful Operation Without Result Data

For operations that do not return a resource representation:

```json
{
  "success": true,
  "message": "Category deleted successfully",
  "data": null
}
```

When returning the standard JSON envelope, use an appropriate HTTP status that permits a response body.

Do not attach a JSON response body to HTTP 204 responses.

### 7.5. Failed Response

Example:

```json
{
  "success": false,
  "message": "Product not found",
  "errorCode": "PRODUCT_NOT_FOUND",
  "data": null
}
```

Rules:

- `success` is false.
- `message` describes the failure.
- `errorCode` provides a stable machine-readable identifier.
- `data` is null.
- The HTTP status code reflects the failure.

Do not return a successful HTTP status for a failed business operation.

### 7.6. Empty Collections

A successful collection request with no matching records returns an empty array.

```json
{
  "success": true,
  "message": "Products retrieved successfully",
  "data": []
}
```

An empty collection is not automatically a resource-not-found error.

### 7.7. Response Data Exposure

Responses must expose only information required by the consumer.

Do not expose:

- Password hashes.
- Refresh-token hashes.
- OTP hashes.
- Internal API keys.
- External provider credentials.
- Sensitive payment information.
- Database implementation details.
- Internal stack traces.

Client and Management endpoints may use different response DTOs for the same underlying entity.

## 8. Pagination

### 8.1. Pagination Strategy

The approved baseline uses page-based pagination.

Common query parameters:

- `page`
- `limit`

The page number starts at 1.

Default and maximum page sizes are defined by each endpoint. The
[User Service contract](user-service.md) defines a default of 20 and a maximum of 100.

### 8.2. Paginated Response

```json
{
  "success": true,
  "message": "Products retrieved successfully",
  "data": [
    {
      "id": "example-uuid-1",
      "name": "Orange"
    },
    {
      "id": "example-uuid-2",
      "name": "Apple"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 2,
    "totalItems": 10,
    "totalPages": 5
  }
}
```

The `pagination` object is located at the top level of the response.

The `data` field contains the returned collection.

### 8.3. Pagination Metadata

| Field | Meaning |
|---|---|
| page | Requested page number |
| limit | Number of records permitted per page |
| totalItems | Total records matching the applied filters |
| totalPages | Total number of available pages |

Total pages are calculated as:

```text
totalPages = ceil(totalItems / limit)
```

Pagination metadata must reflect the same filters used to retrieve the returned records.

### 8.4. Pagination Validation

- Page numbers must be positive integers.
- Page sizes must be positive integers.
- Page sizes must respect the configured maximum.
- Invalid pagination parameters must be handled consistently.
- Pagination queries must use deterministic ordering.

## 9. Searching, Filtering, and Sorting

### 9.1. Searching

Use meaningful query parameters for supported search operations.

Example:

```text
GET /api/client/products?search=orange
```

Searchable fields and matching behavior must be defined by the endpoint contract.

Do not introduce advanced search infrastructure unless justified and approved.

### 9.2. Filtering

Use descriptive camelCase query parameters.

Example:

```text
GET /api/management/products?categoryId=example-uuid&isActive=true
```

Filter parameters must be validated.

Only supported filters may affect database queries.

### 9.3. Sorting

Sorting must be restricted to explicitly supported fields and directions.

An illustrative convention is:

```text
GET /api/management/products?sortBy=createdAt&sortOrder=desc
```

The exact sorting parameter names, supported fields, and default ordering must be finalized in the applicable API contracts.

Never allow unrestricted client-controlled database field selection.

## 10. HTTP Status Codes

Use standard HTTP status codes consistently.

| Status | Meaning | Typical Usage |
|---|---|---|
| 200 | OK | Successful retrieval or operation |
| 201 | Created | Successful resource creation |
| 400 | Bad Request | Invalid request or input |
| 401 | Unauthorized | Missing, invalid, or expired authentication |
| 403 | Forbidden | Insufficient permission |
| 404 | Not Found | Requested resource does not exist |
| 409 | Conflict | Duplicate data or conflicting business state |
| 429 | Too Many Requests | Rate limit exceeded |
| 500 | Internal Server Error | Unexpected application failure |
| 502 | Bad Gateway | Invalid or failed upstream communication |
| 503 | Service Unavailable | Required service temporarily unavailable |
| 504 | Gateway Timeout | Upstream service did not respond in time |

Status codes must represent actual operation outcomes.

Do not return HTTP 200 for every request and rely solely on the `success` field.

### 10.1. Authentication and Authorization Errors

Use HTTP 401 when valid authentication is required but unavailable.

Use HTTP 403 when the caller is authenticated but lacks the required permission.

Resource ownership failures must follow the approved security policy and endpoint contract.

### 10.2. Business Conflicts

HTTP 409 may be used when a valid request conflicts with the current business state.

Examples:

- Duplicate unique identifiers.
- Invalid order lifecycle transitions.
- Insufficient inventory during checkout.
- Conflicting promotion campaigns.

The exact status and error code for each business failure must be defined consistently in its API contract.

### 10.3. Upstream Failures

The Gateway must distinguish upstream communication failures from normal business errors returned by a service.

A valid upstream business error must not automatically become HTTP 500.

## 11. Error Handling

### 11.1. Error Code Convention

Error codes use UPPER_SNAKE_CASE.

Prefer descriptive and stable identifiers.

Illustrative examples:

| Error Code | Meaning |
|---|---|
| VALIDATION_ERROR | Request validation failed |
| UNAUTHORIZED | Valid authentication is required |
| FORBIDDEN | Required permission is missing |
| ACCOUNT_NOT_FOUND | Account does not exist |
| USERNAME_ALREADY_EXISTS | Username is already registered |
| PRODUCT_NOT_FOUND | Product does not exist |
| INSUFFICIENT_STOCK | Requested quantity exceeds available stock |
| ORDER_NOT_FOUND | Order does not exist |
| INVALID_ORDER_STATUS | Order state does not permit the operation |
| VOUCHER_EXPIRED | Voucher validity period has ended |
| VOUCHER_USAGE_LIMIT_REACHED | Voucher usage limit has been reached |
| PAYMENT_FAILED | Payment operation failed |
| INTERNAL_SERVER_ERROR | Unexpected application failure |
| SERVICE_UNAVAILABLE | Required service is unavailable |

These examples are not a finalized error-code registry.

Exact error codes must be established as part of the corresponding API contracts.

### 11.2. Error Messages

Error messages must be:

- Clear.
- Concise.
- Appropriate for the consumer.
- Free of sensitive implementation information.

Frontend business behavior must depend on stable error codes rather than matching human-readable message strings.

### 11.3. Validation Errors

Validation failures must use the standard error response envelope.

Example:

```json
{
  "success": false,
  "message": "Invalid request data",
  "errorCode": "VALIDATION_ERROR",
  "data": null
}
```

A structured field-level validation error format has not yet been approved.

Do not introduce additional response fields independently.

### 11.4. Global Error Handling

Each backend application must provide centralized error handling.

Global error handling should:

- Convert expected application errors into standard API responses.
- Handle validation failures consistently.
- Handle unexpected exceptions safely.
- Log relevant technical information.
- Prevent internal implementation details from being exposed.

Controllers and services must not introduce inconsistent error response structures.

### 11.5. Database Errors

Raw Prisma and PostgreSQL errors must not be returned directly to frontend clients.

Expected database conflicts should be translated into appropriate application errors.

Unexpected database failures must be logged and handled safely.

## 12. Authentication and Authorization

### 12.1. User Access Tokens

User access-token authentication is centralized at the API Gateway.

The Gateway must validate access tokens for protected frontend-facing endpoints.

After successful authentication, the Gateway forwards trusted user identity and role information to the responsible service.

The exact access-token transport and storage mechanisms must follow the approved authentication implementation.

### 12.2. Public Endpoints

Public endpoints do not require user access-token authentication.

Examples may include:

- Product browsing.
- Customer registration.
- Login.
- Applicable OTP operations.
- Password recovery.

Public endpoints must still apply appropriate input validation, abuse prevention, and internal Gateway-to-service authentication.

### 12.3. Protected Endpoints

Protected endpoints must enforce the applicable authentication and authorization requirements.

Business services remain responsible for:

- Resource ownership.
- Business permissions.
- Valid state transitions.
- Role-sensitive business operations.

A valid access token does not automatically authorize every business operation.

### 12.4. Internal API Authentication

Internal service requests use the shared `INTERNAL_API_KEY`.

The API Gateway attaches internal authentication credentials when forwarding requests.

Direct service-to-service requests use an Axios Request Interceptor to attach the internal API key.

Business services must validate internal authentication before processing applicable requests.

The internal authentication header is `x-internal-api-key`. A missing, duplicate,
malformed, or invalid key returns HTTP 401 with `INVALID_INTERNAL_API_KEY` in the
standard error envelope.

### 12.5. Trusted Headers

The API Gateway must remove untrusted client-supplied internal authentication and identity headers.

Trusted user context must be derived from successfully authenticated credentials.

Identity is carried by one `x-user-id` (UUID) and one `x-user-role`
(`CUSTOMER`, `STAFF`, or `ADMIN`). The receiver must validate the internal key
before accepting either header. Missing, invalid, repeated, or comma-joined
identity values on identity-required routes return `401 INVALID_USER_CONTEXT`.
A valid identity with an unauthorized role returns `403 FORBIDDEN`.
`x-request-id` is used for request correlation. See the
[User Service contract](user-service.md) for its route-specific rules.

Frontend clients must not be allowed to impersonate another user or assign their own authorization role through request headers.

### 12.6. Independent Sessions

Client and Management API authentication must support independent sessions.

Frontend authentication logic must not unintentionally overwrite or terminate the other application area's session.

## 13. Internal Service Communication

### 13.1. Axios Usage

Axios is used for direct service-to-service HTTP communication.

Internal API calls should use reusable client configuration where appropriate.

Configuration must support:

- Service base URLs.
- Internal API authentication.
- Request ID propagation.
- Request timeouts.
- Consistent error handling.

Service URLs and credentials must originate from environment configuration rather than hardcoded values.

### 13.2. Internal API Contracts

Internal API contracts must define:

- HTTP method.
- Endpoint path.
- Request parameters.
- Request body.
- Response structure.
- Error codes.
- Authentication requirements.
- Idempotency requirements where applicable.

Internal APIs must expose only the information required by the consuming service.

### 13.3. Communication Failures

Service communication must account for:

- Connection failures.
- Timeouts.
- Unavailable services.
- Invalid upstream responses.
- Business errors.
- Unknown operation outcomes.

Do not assume that a timed-out request was never executed.

### 13.4. Retry Safety

Automatic retries must not be applied indiscriminately to business mutations.

Operations involving inventory, orders, payments, refunds, or voucher usage must account for duplicate execution.

Retry and recovery behavior must follow the approved business workflow.

## 14. Request ID

The API Gateway generates a new UUIDv4 for each incoming request and sends it in
the response header. Incoming client IDs are ignored. Business services accept a
single valid UUIDv4 from an authenticated internal request. Otherwise, the service
uses a locally generated UUIDv4.

The approved request ID header is:

```http
x-request-id: <request-id>
```

Related service-to-service requests must propagate the same request ID.

Request IDs should be included in relevant Pino logs.

Request IDs are used for request correlation and debugging.

They are not authentication credentials and must not be treated as proof of authorization.

The request ID must not be confused with a business-operation idempotency key.

## 15. Data Serialization

### 15.1. JSON Field Names

Use camelCase for JSON fields.

Example:

```json
{
  "supplierProductId": "example-uuid",
  "createdAt": "2026-01-01T08:00:00.000Z",
  "isActive": true
}
```

### 15.2. Identifiers

UUID identifiers are represented as strings.

Do not convert UUIDs into numeric identifiers.

### 15.3. Dates and Times

Use a consistent ISO 8601 representation for serialized date and time values.

Time-zone handling must remain consistent across services.

Business time boundaries, including promotion periods and reporting dates, must follow the corresponding approved business rules.

### 15.4. Monetary Values and Quantities

Monetary and quantity values originate from the approved decimal database fields.

API serialization must preserve the precision required by business operations.

The exact JSON representation of Prisma Decimal values must be finalized before defining financial API contracts.

Do not assume that converting every Decimal value into a JavaScript number is always safe.

Numeric values in this document are illustrative and do not establish the final Decimal serialization contract.

### 15.5. Enum Values

Enum values must use their approved identifiers.

Examples:

```text
CUSTOMER
STAFF
ADMIN
PENDING
CONFIRMED
COMPLETED
CANCELLED
REFUND_PENDING
```

Frontend display labels may be localized independently of API enum values.

## 16. External Provider Endpoints

External integrations may require provider-specific API behavior.

Examples include:

- Google OAuth callbacks.
- Stripe webhooks.
- External image upload operations.

Provider-specific endpoints must follow the corresponding provider protocol and security requirements.

Stripe webhook processing must preserve the request data required for signature verification.

Do not apply generic JSON parsing, user authentication, or response-envelope requirements in a way that breaks provider protocols.

Any required exceptions to the standard API conventions must be explicitly documented and approved.

## 17. Health Check APIs

Health endpoints use dedicated JSON payloads and return `x-request-id`.

| Endpoint | HTTP status | Payload |
| --- | --- | --- |
| Gateway `GET /health` | 200 | `{"status":"ok","service":"api-gateway"}` |
| Business service `GET /health` | 200 or 503 | `{"status":"ok","service":"Auth Service"}` or `{"status":"unavailable","service":"Auth Service"}` |
| Gateway `GET /health/services` | 200 or 503 | `{"status":"ok","services":{...}}` or `{"status":"degraded","services":{...}}` |

A business service reports its display name and uses its own database readiness
result. Its individual endpoint is accessible without the internal API key.
Gateway's individual response is independent of the business services.

The aggregate is registered only with `NODE_ENV=development` explicitly set. Its `services` object always
contains `auth`, `user`, `product`, `order`, `payment`, and `promotion`, each
with the value `"ok"` or `"unavailable"`. It returns 200 when all six are
available, otherwise 503. Gateway forwards its current request ID to all six
concurrent probes and allows 2000 ms per probe. Failed, timed-out, unsuccessful,
or invalid upstream responses count as unavailable. Gateway makes one request
per upstream and evaluates every aggregate request afresh. In test, in
production, or when `NODE_ENV` is unset, the route returns the standard JSON
404 response.

Health responses omit sensitive configuration and diagnostic details.

## 18. API Security Requirements

All APIs must enforce applicable security requirements.

- Validate incoming data.
- Authenticate protected requests.
- Authorize business operations.
- Validate resource ownership.
- Prevent unauthorized data exposure.
- Prevent mass assignment.
- Restrict supported query parameters.
- Protect authentication and OTP endpoints against abuse.
- Avoid exposing internal error details.
- Protect sensitive credentials.
- Handle duplicate business requests safely.

Frontend applications must not be trusted as the sole enforcement mechanism for business rules or security.

## 19. API Contract Documentation

Each implemented endpoint should have a clear API contract.

A contract should define:

| Item | Description |
|---|---|
| Purpose | Business operation |
| Method | HTTP method |
| Path | Endpoint URL |
| Authentication | Required authentication |
| Authorization | Required role or permission |
| Parameters | Path and query parameters |
| Request Body | Accepted input structure |
| Response | Successful response structure |
| Errors | Expected HTTP statuses and error codes |
| Business Rules | Applicable business constraints |
| Idempotency | Duplicate-request behavior when relevant |

Endpoint documentation should be proportional to the operation's complexity.

Detailed contracts must be defined when implementing the corresponding business functionality.

Swagger, OpenAPI, and dedicated API documentation frameworks are not currently part of the approved baseline.

They may be proposed when justified by actual project requirements.

## 20. API Contract Change Control

Approved API contracts must not be changed independently.

Changes requiring approval include:

- Endpoint paths.
- HTTP methods.
- Authentication requirements.
- Authorization requirements.
- Required request fields.
- Response field structures.
- Response data types.
- HTTP status behavior.
- Error codes.
- Pagination structures.
- Business operation semantics.

Before proposing a change, identify its impact on:

- Angular Client.
- Angular Management.
- API Gateway.
- Dependent business services.
- Existing tests.
- Project documentation.

Follow RULE-00 before implementing approved-contract changes.

## 21. Pending API Decisions

The following details remain to be finalized during implementation:

- Exact endpoint contracts for each business module.
- Trusted user identity header names.
- Access-token transport.
- Refresh-token transport.
- Client and Management session storage.
- Default and maximum pagination limits.
- Search and sorting conventions.
- Decimal serialization format.
- Structured field-level validation errors.
- File-upload restrictions.
- Rate-limit configuration.
- Idempotency request conventions.
- External provider callback and webhook contracts.
- API versioning strategy, if required.

Pending decisions must not be treated as approved API contracts.

Resolve them when their corresponding functionality requires implementation.

## 22. Related Documentation

- `README.MD` — Project overview and development setup.
- `AGENTS.md` — AI development rules and approval process.
- `architecture.md` — System architecture and service communication.
- `database-design.md` — Database structures and constraints.
- `business-rules.md` — Business requirements and workflows.
- `project-conventions.md` — Project structure and development conventions.

## Final Principle

Design APIs that are consistent, predictable, secure, and appropriate to actual business requirements.

Prefer straightforward REST conventions over unnecessary architectural complexity.

Maintain clear contracts between frontend applications, the API Gateway, and business services.

API improvements are encouraged, but every change to an approved API contract requires explicit human review and acceptance.
