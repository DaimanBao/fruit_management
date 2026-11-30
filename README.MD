# SOA Fruit Management

## 1. Project Overview

SOA Fruit Management is a fruit e-commerce and management system developed using Service-Oriented Architecture (SOA).

The project is designed for academic purposes, combining Service-Oriented Architecture and Web Technology coursework into a single application.

The system consists of two main application areas:

- **Client:** Allows customers to browse products, manage shopping carts, place orders, make payments, and manage their accounts.
- **Management:** Allows authorized staff and administrators to manage products, suppliers, inventory, orders, customers, promotions, and business reports.

## 2. Project Objectives

- Apply Service-Oriented Architecture to a practical e-commerce system.
- Separate business responsibilities into independent services.
- Establish clear service boundaries and database ownership.
- Implement secure communication between services.
- Build a maintainable and extensible full-stack application.
- Support collaborative and AI-assisted software development.
- Integrate external web services where appropriate.

## 3. Technology Stack

### Frontend

- Angular 21
- TypeScript
- Angular Reactive Forms
- RxJS

### Backend

- Node.js
- Express.js 5
- TypeScript
- REST API
- Axios
- Zod
- Pino

### Database

- PostgreSQL 17
- Prisma ORM 7
- Prisma PostgreSQL Adapter

### Authentication and Security

- JSON Web Token (JWT)
- Access Token and Refresh Token
- Role-Based Access Control (RBAC)
- Internal API Key
- OTP Verification
- Google OAuth

### Planned External Integrations

- Stripe — Online payment processing.
- Twilio — SMS OTP verification.
- SendGrid — Email OTP verification.
- Cloudinary — Image storage and management.

### Development Tools

- Docker and Docker Compose
- Git and GitHub
- Visual Studio Code
- Agent Skills
- AI Coding Agents

## 4. System Architecture

The backend follows Service-Oriented Architecture and consists of six business services and a centralized API Gateway.

```text
                  Angular Frontend
                  Client / Management
                          |
                          v
                     API Gateway
                          |
        +-----------------+-----------------+
        |        |        |        |        |
       Auth     User   Product   Order   Payment
        |        |        |        |        |
        DB       DB       DB       DB       DB

                     Promotion
                          |
                          DB
```

Each business service owns an independent PostgreSQL database.

During local development, all six databases are hosted within a single PostgreSQL Docker container. Backend services run as independent Node.js processes.

### Architecture Principles

- The frontend communicates with backend services through the API Gateway.
- Each service is responsible for its own business logic and database.
- Services communicate through internal REST APIs.
- Axios is used for service-to-service HTTP communication.
- Internal API Keys protect internal endpoints.
- The API Gateway handles centralized access-token authentication.
- Business services enforce business-level authorization.
- Cross-service data consistency is managed through compensating transactions.
- Shared technical utilities are maintained in a lightweight shared package.

## 5. Services Overview

| Service | Port | Responsibility |
|---|---:|---|
| API Gateway | 3000 | Request routing, authentication and access control |
| Auth Service | 3001 | Accounts, authentication, tokens, OTP and OAuth |
| User Service | 3002 | User profiles and personal information |
| Product Service | 3003 | Products, categories, suppliers and inventory |
| Order Service | 3004 | Shopping carts and order management |
| Payment Service | 3005 | Payment processing and refunds |
| Promotion Service | 3006 | Product discounts and vouchers |

### Database Ownership

| Service | Database |
|---|---|
| Auth Service | fruit_auth_db |
| User Service | fruit_user_db |
| Product Service | fruit_product_db |
| Order Service | fruit_order_db |
| Payment Service | fruit_payment_db |
| Promotion Service | fruit_promotion_db |

Cross-service database access is not permitted. Data owned by another service must be accessed through its internal API.

## 6. Project Structure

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
└── README.md
```

This structure represents the intended project organization. Some directories and files may still be under development.

## 7. Prerequisites

Before running the project, ensure that the following tools are installed:

- Node.js 24
- npm
- Angular CLI 21
- Docker Desktop or Docker Engine with Docker Compose
- Git
- Visual Studio Code (recommended)

## 8. Getting Started

### 8.1. Clone the Repository

```bash
git clone https://github.com/DaimanBao/fruit_management.git
cd fruit_management
git switch develop
```

### 8.2. Configure PostgreSQL

Create a root `.env` file using `.env.example`.

```powershell
Copy-Item .env.example .env
```

Configure the PostgreSQL environment variables:

```env
POSTGRES_USER=fruit_admin
POSTGRES_PASSWORD=change_me
POSTGRES_DB=postgres
POSTGRES_PORT=5432
```

Replace the example password with an appropriate local development password.

Never commit actual `.env` files or sensitive credentials to the repository.

### 8.3. Start PostgreSQL

```bash
docker compose up -d
```

Check the container status:

```bash
docker compose ps
```

Database initialization scripts are located in `docker/init-db/`.

PostgreSQL initialization scripts run when the database volume is initialized for the first time.

### 8.4. Configure Backend Services

Each backend service maintains its own environment configuration.

Configure the service port, database connection string, and other required environment variables according to the service configuration.

Install dependencies using the shared package workflow below.

For database-backed services, generate the Prisma Client:

```bash
npm run db:generate
```

Apply committed database migrations to the local database:

```bash
npx prisma migrate deploy --config prisma7.config.ts
```

To create a new migration during development, use:

```bash
npm run db:migrate
```

Database schema changes must follow the project approval process.

#### Shared Backend Package

All seven backend applications consume `@fruit-management/shared` through local
`file:` dependencies. Run these commands from the repository root with Node.js 24
and npm's default `install-links=false` behavior:

```powershell
npm --prefix backend/shared ci
npm --prefix backend/api-gateway ci
foreach ($service in 'auth', 'user', 'product', 'order', 'payment', 'promotion') {
    npm --prefix "backend/services/$service-service" ci
}
```

Set `CORS_ORIGIN` in the Gateway's local `.env` to the frontend's HTTP(S)
origin, for example `http://localhost:4200`, and configure the six upstream
service base URLs. Each application's `.env.example` lists its settings.
Business services require their own PostgreSQL `DATABASE_URL`. Ports default to
`3000` through `3006` as listed below. `NODE_ENV` defaults to `development`.
Set it to `production` in deployments. `LOG_LEVEL` optionally overrides the
defaults (`debug` in development, `warn` in test, and `info` in production).

From an application directory, run `npm run dev` to load the shared
TypeScript source and restart on shared source changes. Run `npm run build`
to compile the shared package before compiling the application, then
`npm start` to run the compiled application. To build the shared package by
itself, run `npm --prefix backend/shared run build` from the repository root.
This emits CommonJS and TypeScript declarations in `backend/shared/dist/`.
Generate the Prisma Client for each business service before its first build or
development startup on a fresh checkout.

Use the package entry point for shared utilities:

```typescript
import { sendSuccess } from "@fruit-management/shared";
```

Validate each request input explicitly at its endpoint with the corresponding Zod
schema (for example, `bodySchema.parse(request.body)`,
`paramsSchema.parse(request.params)`, or `querySchema.parse(request.query)`).
Use the parsed value and let the shared Express error middleware handle validation
failures. For a successful operation without result data, pass `null` to
`sendSuccess`. Keep secrets and raw request data out of log fields and messages.

#### Internal Communication

Set the same non-empty `INTERNAL_API_KEY` in all seven local `.env` files. Keep
the value private and use an opaque token without spaces or commas.
`INTERNAL_HTTP_TIMEOUT_MS` is optional and defaults to `5000`. Applications
validate these settings at startup. Gateway's aggregate health probes use their
own 2000 ms deadline.

Create one internal Axios client per configured upstream. Pass the current
request ID in each call's headers. The following example assumes `env`,
`response`, and the internal endpoint path are provided by the application:

```typescript
import { createInternalClient, REQUEST_ID_HEADER } from "@fruit-management/shared";

const client = createInternalClient({
    baseURL: env.AUTH_SERVICE_URL,
    internalApiKey: env.INTERNAL_API_KEY,
    timeout: env.INTERNAL_HTTP_TIMEOUT_MS,
});

await client.get(internalEndpointPath, {
    headers: { [REQUEST_ID_HEADER]: response.locals.requestId },
});
```

Use relative paths. The interceptor attaches `x-internal-api-key` and generates
a request ID for an independent operation. Proxying and redirects are disabled.
Rejected upstream 4xx responses retain their status and use a generic error
message. The client maps connection failures to 503, timeouts to 504, and
unexpected upstream responses to 502. Upstream response bodies and Axios
configurations must stay out of logs. The client makes one attempt. A timeout or
connection failure can leave the outcome of a write unknown.

Gateway creates an ID for each request. All six business services apply the key
guard to the three internal namespaces and adopt a valid incoming ID only after authentication.
Handlers can read `response.locals.requestId`. Pino includes it on request
completion at debug level and on unexpected request errors.

After building Gateway (which also builds shared), run the focused internal
communication and health regression tests from the repository root with Node.js 24:

```powershell
node --test backend/services/auth-service/test/*.test.cjs backend/api-gateway/test/*.test.cjs
```

### 8.5. Start Backend Services

Run the following command inside each service directory and the API Gateway:

```bash
npm run dev
```

Each backend application runs independently on its configured port.
On Windows, use `backend/scripts/start-all.ps1` and
`backend/scripts/stop-all.ps1` to manage the development processes. The VS Code
task **Start All Backend** runs the same development commands.

### 8.6. Start Frontend

Once the Angular application has been initialized:

```bash
cd frontend
npm install
npm start
```

Default frontend URL:

```text
http://localhost:4200
```

### 8.7. Verify Service Health

Example health endpoints:

```text
http://localhost:3000/health
http://localhost:3001/health
http://localhost:3002/health
http://localhost:3003/health
http://localhost:3004/health
http://localhost:3005/health
http://localhost:3006/health
```

Gateway's individual check is independent of upstream availability. The six
business services run a read-only `SELECT 1` through their existing Prisma
clients. The adapter waits up to 1000 ms for a PostgreSQL connection or pool
checkout. Each service allows one readiness query in flight and answers after
at most 1500 ms under normal event-loop scheduling. A timed-out HTTP check
cannot cancel a Prisma query already sent. Other probes report unavailable
until that query settles, then the next request runs a fresh check. TCP
keepalive helps detect broken connections.

With `NODE_ENV=development` explicitly set, `GET http://localhost:3000/health/services` probes all six
business services concurrently with a 2000 ms deadline for each request.
See [Health Check APIs](backend/docs/api-conventions.md#17-health-check-apis)
for the response contracts.

## 9. AI-Assisted Development

This project supports AI-assisted development through shared Agent Skills and project-specific development instructions.

Project-level skills are stored in:

```text
.agents/skills/
```

AI coding agents must follow the development rules defined in `AGENTS.md` once the document is finalized.

External Agent Skills provide technical guidance but must not override approved project architecture, business rules, or development conventions.

AI agents are encouraged to identify problems and propose improvements. Changes to approved decisions require explicit human review and acceptance before implementation.

## 10. Git Workflow

The repository uses two primary branches:

- `main`: Stable project versions.
- `develop`: Active development and integration.

Developers must create separate working branches for their assigned tasks.

Example:

```bash
git switch develop
git pull origin develop
git switch -c feature/product-service
```

After completing a task:

```bash
git add .
git commit -m "feat: implement product management"
git push -u origin feature/product-service
```

Create a Pull Request targeting the appropriate integration branch.

Direct pushes to protected branches are not permitted under the project workflow.

All changes must be reviewed and approved before merging.

## 11. Project Status

The project is currently under active development.

### Foundation

- Technology stack defined.
- Service-oriented architecture defined.
- Backend foundation integrated across all seven applications.
- Individual database readiness checks and development aggregate health verified.
- PostgreSQL environment configured.
- Database schemas designed.
- Shared Agent Skills prepared.

### User Service

- Internal profile, avatar, and service-to-service APIs implemented.
- Management profile reads require customer-scope integration with Auth Service.
- See the [User Service contract and test instructions](backend/docs/user-service.md).

### Auth Service

- Core registration, SMS OTP, login and refresh-token flows are implemented for
  the internal Auth API.
- See the [Auth Service contract, setup, testing and recovery notes](backend/docs/auth-service.md).

### Upcoming Development

- Finalize AI development rules and technical documentation.
- Implement business services.
- Implement API Gateway routing and security.
- Develop client and management interfaces.
- Integrate external web services.
- Perform system integration and testing.
