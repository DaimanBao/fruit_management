# AGENTS.md — SOA Fruit Management

## 1. Project & Language Rules
- **Project:** Full-stack Fruit E-commerce & Management system using Service-Oriented Architecture (SOA) — Node.js, Express 5, TypeScript, Prisma 7, PostgreSQL 17, Angular.
- **Language:** Always communicate, explain, ask questions, and report to the user in **Vietnamese**. Keep source code, comments, identifiers, API fields, error codes, and git commits in **English**.
- **Scope:** Demo-ready MVP. Prioritize KISS, readable code, clear service boundaries, and avoid overengineering.

## 2. RULE-00 — Approval Gate (Strict)
You have full technical autonomy within the assigned task (naming, helpers, internal functions, queries). However, you **MUST stop, propose in Vietnamese (problem, proposal, impact), and wait for explicit user review + acceptance** before:
1. Modifying any `prisma/schema.prisma` or creating new database migrations.
2. Changing approved API paths, HTTP methods, response envelopes, or error codes.
3. Adding, removing, or replacing packages/dependencies.
4. Changing core architecture, service ports, or approved business rules in `backend/docs/business-rules.md`.
5. Performing git commit, push, merge, or destructive commands.

## 3. Architecture & Service Map
- **Database per Service:** Each service accesses ONLY its own PostgreSQL DB via Prisma (`src/generated/prisma/`). Cross-service relations use logical UUIDs and internal REST calls (Axios). Never create cross-DB foreign keys.
- **Services & Ports:**
  - `3000`: `api-gateway` (Reverse proxy, JWT auth, strips untrusted headers, attaches `x-internal-api-key`, `x-user-id`, `x-user-role`, `x-request-id`)
  - `3001`: `auth-service` (`fruit_auth_db` — Accounts, JWT, Refresh tokens, OTP)
  - `3002`: `user-service` (`fruit_user_db` — User profiles, avatars)
  - `3003`: `product-service` (`fruit_product_db` — Categories, Units, Origins, Suppliers, Products, SupplierProducts, Images, Inventory)
  - `3004`: `order-service` (`fruit_order_db` — Carts, Orders, OrderItems)
  - `3005`: `payment-service` (`fruit_payment_db` — Payments, PaymentTransactions)
  - `3006`: `promotion-service` (`fruit_promotion_db` — ProductDiscounts, Vouchers, VoucherUsages)
- **Namespaces:**
  - Public Gateway: `/api/client/*`, `/api/management/*`
  - Service Gateway-forwarded: `/internal/client/*`, `/internal/management/*`
  - Service-to-Service only (never exposed on Gateway): `/internal/service/*`

## 4. Coding & API Standards
- **Layered Structure:** `routes` -> `middlewares` -> `controllers` -> `services` -> `repositories` -> `prisma`. Use `clients/` for internal HTTP calls and `validators/` (Zod) for input validation.
- **Shared Package (`backend/shared`):** Reuse `AppError`, `sendSuccess`, `requireInternalApiKey`, `requireUserContext`, request ID, Axios client, and Pino logger. Do not put domain logic or Prisma clients in `shared`.
- **Standard Response Envelope:**
  - Success: `{ "success": true, "message": "...", "data": ... }` (top-level `pagination: { page, limit, totalItems, totalPages }` when paginated).
  - Error: `{ "success": false, "message": "...", "errorCode": "UPPER_SNAKE_CASE", "data": null }`.
- **Security:** Never hardcode secrets/URLs, never log tokens/passwords/keys, never expose raw Prisma errors or stack traces, never trust frontend prices/totals.
- **Code Quality:** Strong TypeScript types (avoid `any`), guard clauses, clean linear control flow, English comments only for non-obvious business/concurrency logic.

## 5. Skills & Documentation Reference
- Relevant project skills in `.agents/skills/`: `nodejs-backend-patterns`, `api-design-principles`, `prisma-client-api`, `clean-code`, `refactoring-best-practices`, `angular-developer`, `frontend-design`.
- Source of truth docs: `backend/docs/architecture.md`, `database-design.md`, `business-rules.md`, `api-conventions.md`, `project-conventions.md`.

## 6. Verification & Reporting
- Before finishing any backend task, run `npm --prefix backend/services/<service-name> run build` (and relevant tests if present) to verify zero TypeScript errors.
- Report concisely in Vietnamese: (1) Summary of changes, (2) Modified files, (3) Verification results, (4) Any limitations or pending decisions.