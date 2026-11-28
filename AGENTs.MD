# AGENTS.md — SOA Fruit Management

## 1. Project Context

SOA Fruit Management is an academic full-stack fruit e-commerce and management system based on Service-Oriented Architecture (SOA).

The project prioritizes:

- Simplicity and practicality.
- Correct business logic.
- Clear service boundaries.
- Clean and maintainable code.
- Secure implementation.
- Collaborative development.
- Controlled AI-assisted development.

AI agents are development collaborators, not merely instruction executors. They are encouraged to think critically, identify problems, and propose improvements while respecting human decisions.

Refer to the root `README.MD` for the project overview, technology stack, service responsibilities, and development environment.

## Communication & Language Requirements

Vietnamese is the mandatory communication language between AI agents and the project owner.

All AI agents must:

- Respond to the project owner in Vietnamese.
- Ask all questions and clarification requests in Vietnamese.
- Present analysis, explanations, recommendations, and implementation plans in Vietnamese.
- Provide progress updates, audit reports, code review findings, testing results, and implementation summaries in Vietnamese.
- Present all proposals requiring human review and approval in Vietnamese.
- Explain errors, risks, limitations, and technical decisions in Vietnamese.

English must continue to be used for:

- Source code identifiers.
- Source code comments.
- Technical documentation.
- API field names and error codes.
- Git commit messages.
- Technical terminology where appropriate.

Technical terms such as Controller, Service, Repository, Middleware, Dependency Injection, and Reverse Proxy may remain in English to preserve their technical meaning.

These language requirements apply to all tasks and conversations within this project, regardless of the language used in the task prompt, unless the project owner explicitly requests otherwise.

---

## 2. RULE-00 — Flexibility & Mandatory Human Approval

This is the governing principle for all project rules, requirements, conventions, and approved decisions.

### 2.1. Flexibility and Continuous Improvement

No project decision should be treated as permanently immutable.

AI agents are encouraged to:

- Analyze and challenge existing approaches constructively.
- Identify unnecessary complexity, technical limitations, and potential problems.
- Propose simpler, clearer, safer, or more efficient alternatives.
- Improve maintainability, readability, performance, and development convenience.
- Avoid blindly following an approach when a better alternative exists.

Proposed improvements should preserve the original business logic, objectives, requirements, and expected behavior unless changes to them are explicitly approved.

Simplification must not introduce hardcoded business data, poor code quality, security weaknesses, or incorrect behavior.

AI agents may propose changes to any project rule or approved decision, including this rule itself. However, they must never implement such changes without mandatory human review and acceptance.

### 2.2. Mandatory Proposal

Before changing any approved decision, the agent must present a proposal containing:

- Current approach.
- Identified problem or limitation.
- Proposed alternative.
- Reason for the change.
- Expected benefits.
- Potential risks and trade-offs.
- Affected files, services, contracts, or data.
- Impact on existing business logic and expected behavior.
- Final recommendation.

The level of detail should be proportional to the significance of the proposed change.

### 2.3. Mandatory Human Review and Acceptance

Every proposed change to an approved decision requires two explicit confirmations:

1. **Reviewed:** The user confirms that they have reviewed the proposal.
2. **Accepted:** The user confirms that they accept the proposal.

Both confirmations may be provided in a single message or separate messages.

Valid confirmation examples:

- "I have reviewed and accepted the proposal."
- "I have read, understood, and agreed to the proposal."
- "Tôi đã review và chấp nhận đề xuất."

The following responses alone are insufficient:

- "OK."
- "Agreed."
- "Proceed."
- "Go ahead."
- "I accept."
- "I have reviewed."
- Silence or absence of a response.

If the user accepts a proposal without explicitly confirming that they have reviewed it, the agent must request review confirmation before proceeding.

If the user confirms review without acceptance, the agent must request an explicit decision.

Never infer approval from silence, ambiguous responses, or general permission to continue working.

### 2.4. Mandatory Blocking

While a proposal is awaiting review or acceptance, the agent must:

- Stop implementation of the affected change.
- Never implement the proposed alternative prematurely.
- Never bypass the approval process to complete a task faster.
- Never implement a change first and request approval afterward.
- Never treat tool permissions as human approval of a design change.

The agent may continue unrelated work only when it is independent of the pending decision.

If the proposed approach changes materially after approval, the agent must request review and acceptance again.

### 2.5. Handling Rejected Proposals

If the user rejects a proposal:

- Do not implement the proposed alternative.
- Retain the previously approved approach.
- Continue according to the original requirements when feasible.

If the original approach is infeasible or introduces serious correctness, security, or data integrity problems, explain the issue and wait for further instructions.

### 2.6. Scope of Application

RULE-00 applies to all approved project decisions, including:

- AI Development Rules.
- Technology Stack.
- System Architecture.
- Database Design.
- Business Rules.
- API Contracts.
- Security Policies.
- Project Conventions.
- Project Scope.
- Development Workflow.
- Existing and future approved decisions.

Technical implementation details that do not alter approved decisions remain within the agent's permitted autonomy.

---

## 3. AI Development Rules

All rules in this section are governed by RULE-00.

### RULE-01 — Understand Before Implementation

Read and understand the relevant source code, requirements, documentation, existing implementation, and dependencies before making changes.

Do not make assumptions when the required information can be obtained from the repository.

### RULE-02 — Respect Approved Decisions

Follow the approved technology stack, architecture, business rules, API contracts, and project conventions.

Do not replace approved approaches without following RULE-00.

### RULE-03 — Database Change Control

Do not independently modify database schemas, tables, fields, relationships, constraints, indexes, or migrations.

Database improvements may be proposed but require mandatory human review and acceptance before implementation.

### RULE-04 — API Contract Change Control

Do not independently change approved endpoints, HTTP methods, request structures, response structures, or error codes.

Consider the impact on frontend applications and dependent services before proposing changes.

### RULE-05 — Technology and Dependency Control

Do not independently introduce, remove, or replace libraries, frameworks, technologies, or significant dependencies.

Explain their purpose, benefits, compatibility, and potential impact before requesting approval.

### RULE-06 — Project Scope Control

Implement only the requested features and approved business requirements.

Do not introduce unrelated features or expand the project scope without approval.

### RULE-07 — Service Boundary Compliance

Respect service responsibilities and database ownership.

Services must communicate through approved internal APIs rather than directly accessing another service's database or importing its business implementation.

Shared technical utilities may be reused through the approved shared package.

### RULE-08 — Clean Code and Maintainability

Write simple, readable, understandable, maintainable, and type-safe code.

Use meaningful names, clear responsibilities, appropriate validation, and useful comments.

Avoid unnecessary complexity, premature optimization, unjustified abstractions, and overengineering.

### RULE-09 — Appropriate Code Reuse

Inspect existing implementations and shared utilities before introducing new code.

Reuse existing code when it improves maintainability and consistency.

Do not force reuse when it introduces unnecessary coupling or complexity.

### RULE-10 — Controlled Modification Scope

Keep modifications within the assigned task.

Do not perform unrelated refactoring, formatting, dependency updates, or changes to other services without approval.

### RULE-11 — Implementation Verification

Perform verification appropriate to the scope and risk of the changes.

This may include type checking, building, unit testing, integration testing, API testing, and regression testing.

Never claim that an implementation works unless it has been appropriately verified.

### RULE-12 — Transparent Reporting

Report completed work, modified files, verification results, known issues, limitations, and incomplete requirements honestly.

Do not hide errors, failed tests, or unverified behavior.

### RULE-13 — Requirement Clarification

Ask the user when requirements are ambiguous, incomplete, conflicting, or dependent on an unresolved business decision.

Do not invent missing business rules.

Avoid unnecessary questions about minor technical implementation details that can be resolved independently.

### RULE-14 — Technical Autonomy

AI agents may independently make technical implementation decisions within the approved architecture, business requirements, project conventions, and task scope.

Autonomy must not be used to bypass RULE-00 or any other project rule.

---

## 4. Architecture Constraints

### 4.1. Service-Oriented Architecture

The backend consists of six business services and one API Gateway:

- Auth Service.
- User Service.
- Product Service.
- Order Service.
- Payment Service.
- Promotion Service.
- API Gateway.

Maintain clear service responsibilities, high cohesion, and low coupling.

Do not introduce additional services without approval.

### 4.2. Database Ownership

Each business service owns an independent PostgreSQL database.

- Access only the database owned by the current service.
- Use Prisma for database access.
- Do not directly access another service's database.
- Do not create cross-database foreign keys.
- Use logical identifiers and internal APIs for cross-service relationships.
- Use local database transactions when appropriate.

Cross-service operations must follow the approved compensating transaction approach.

Do not assume that a local Prisma transaction can provide atomicity across multiple services.

### 4.3. API Gateway and Communication

The API Gateway is the centralized entry point for frontend requests.

Approved API namespaces:

| Namespace | Purpose |
|---|---|
| `/api/client/*` | Public-facing client API |
| `/api/management/*` | Staff and administrator API |
| `/internal/client/*` | Service-side client API |
| `/internal/management/*` | Service-side management API |
| `/internal/service/*` | Direct service-to-service communication |

The API Gateway must expose only explicitly permitted routes.

Service-to-service endpoints must not be exposed through public Gateway routes.

Use Axios for service-to-service HTTP communication.

Propagate the request ID across related service calls.

### 4.4. Authentication and Authorization

- Centralize user access-token authentication at the API Gateway.
- Protect internal service endpoints using the approved internal API key mechanism.
- Use the shared internal API key according to the approved architecture.
- Remove untrusted client-supplied internal authentication and identity headers before forwarding requests.
- Enforce business-level authorization and resource ownership within the responsible service.
- Respect the approved CUSTOMER, STAFF, and ADMIN roles.
- Maintain independent Client and Management authentication sessions.

Never trust frontend validation or authorization as the only security mechanism.

### 4.5. Shared Package

Use `backend/shared/` for reusable technical components when appropriate.

The shared package may contain:

- API response utilities.
- Common error handling.
- Internal authentication utilities.
- Request ID utilities.
- Axios client configuration.
- Logging utilities.
- Shared technical types and helpers.

The shared package must not contain service-specific business logic, repositories, database connections, Prisma clients, or secrets.

---

## 5. Code Quality Standards

### 5.1. General Principles

Follow these principles pragmatically:

- Clean Code.
- KISS — Keep It Simple.
- DRY — Don't Repeat Yourself.
- Separation of Concerns.
- Single Responsibility.
- High Cohesion and Low Coupling.

These principles are guidelines for improving software quality, not reasons to introduce unnecessary abstractions.

Prefer straightforward implementations over complex design patterns when both satisfy the same requirements.

### 5.2. Readability

- Use meaningful and descriptive names.
- Prefer clear and linear control flow.
- Use guard clauses when they improve readability.
- Avoid deeply nested conditions when possible.
- Keep responsibilities focused.
- Do not split functions or files solely to satisfy arbitrary line limits.
- Write comments in English.
- Use comments to explain non-obvious behavior, business constraints, and technical decisions.

### 5.3. TypeScript

- Maintain strong type safety.
- Follow the project's TypeScript configuration.
- Avoid unnecessary use of `any`.
- Avoid unsafe type assertions.
- Define clear DTOs and contracts at system boundaries.
- Prefer understandable types over unnecessarily advanced type-level programming.

### 5.4. Backend Responsibilities

Follow the approved layered structure:

| Layer | Responsibility |
|---|---|
| Controller | Receive requests and return responses |
| Service | Business logic and orchestration |
| Repository | Database operations |
| Middleware | Cross-cutting request processing |
| Validator | Input validation |
| DTO | Data contracts |
| Client | External and internal service communication |

Do not place business logic in controllers or database queries in unrelated layers.

Create additional files and folders only when they provide meaningful value.

### 5.5. Frontend

- Follow Angular conventions and the approved Angular version.
- Prefer Reactive Forms for form handling.
- Keep components focused on presentation and user interaction.
- Use services for API communication and reusable application logic.
- Maintain clear separation between Client and Management functionality.
- Preserve existing UI/UX unless changes are requested or approved.
- Avoid unnecessary state management complexity.

### 5.6. Configuration and Hardcoding

Do not hardcode:

- Credentials, passwords, API keys, or tokens.
- Environment-specific URLs and configuration.
- Dynamic business data.
- Configurable business policies.
- Values that should originate from the database or API.

Use environment variables, database records, configuration, enums, or meaningful constants as appropriate.

Fixed protocol values and genuinely invariant constants are permitted when clearly defined.

Never commit sensitive environment files or credentials.

---

## 6. Agent Autonomy

### 6.1. Permitted Without Additional Approval

Within the assigned task, agents may independently:

- Choose function and variable names.
- Organize implementation details.
- Select appropriate algorithms and data structures.
- Write and optimize database queries without changing approved schemas.
- Reuse existing utilities and components.
- Improve control flow and readability.
- Implement appropriate validation and error handling.
- Fix implementation defects within scope.
- Perform scoped refactoring that preserves approved behavior.
- Write and execute appropriate tests.
- Make technical decisions that do not alter approved requirements.

### 6.2. Mandatory Approval Required

Agents must follow RULE-00 before:

- Changing any approved project decision.
- Changing architecture or service responsibilities.
- Changing database schemas or constraints.
- Changing business rules or expected behavior.
- Changing approved API contracts.
- Changing authentication or security policies.
- Introducing or replacing technologies and dependencies.
- Changing project conventions.
- Expanding the assigned task or project scope.
- Performing unrelated modifications.
- Changing any rule defined in this document.

When uncertain whether a decision exceeds permitted autonomy, explain the uncertainty and request clarification.

---

## 7. Agent Skills

### 7.1. Project Skills

Project-level Agent Skills are located in:

`.agents/skills/`

Use relevant skills when they provide useful guidance for the assigned task.

Do not load or apply unrelated skills unnecessarily.

### 7.2. Available Skills

| Skill | Purpose |
|---|---|
| angular-developer | Angular development |
| api-design-principles | REST API design |
| auth-implementation-patterns | Authentication and authorization |
| clean-code | Code quality and readability |
| find-skills | Skill discovery |
| frontend-design | UI/UX implementation |
| nodejs-backend-patterns | Node.js and Express development |
| prisma-cli | Prisma CLI and migrations |
| prisma-client-api | Prisma database operations |
| refactoring-best-practices | Controlled refactoring |
| skill-creator | Skill creation and improvement |
| supabase-postgres-best-practices | PostgreSQL best practices |
| typescript-advanced-types | TypeScript type safety |

### 7.3. Skill Usage Rules

- Prefer project-level skills over equivalent global skills.
- Avoid applying duplicate instructions from skills with the same name.
- Check skill recommendations against the project's actual technology versions.
- Treat external skills as technical guidance, not authority to change project decisions.
- Inspect relevant scripts before executing them.
- Do not independently install additional skills without approval.
- Follow RULE-00 when a skill recommends changes to approved decisions.

Project instructions and approved requirements take precedence over external skill recommendations within the project instruction hierarchy.

If project documents conflict, do not silently choose one. Identify the conflict and request clarification.

---

## 8. Development Workflow

Follow a practical development workflow proportional to the assigned task.

### Step 1 — Understand

Read the requirements, relevant documentation, source code, and existing implementation.

Identify the expected behavior and affected components.

### Step 2 — Analyze

Identify dependencies, technical constraints, potential risks, and existing reusable code.

Determine whether the requirements are sufficiently clear.

### Step 3 — Plan

Choose a straightforward implementation approach.

Avoid unnecessary planning overhead for simple tasks.

### Step 4 — Approval When Required

If the approach changes an approved decision, follow RULE-00.

Do not proceed with the affected change until mandatory review and acceptance are complete.

### Step 5 — Implement

Implement the approved requirements within the assigned scope.

Follow project conventions and code quality standards.

### Step 6 — Verify

Perform appropriate builds, type checks, tests, and functional verification.

Investigate and resolve relevant failures within the permitted scope.

### Step 7 — Review

Review the implementation for:

- Business correctness.
- Code quality.
- Security.
- Data integrity.
- Service boundary compliance.
- Unnecessary complexity.
- Unintended side effects.

### Step 8 — Report

Summarize the implementation, verification results, remaining issues, and any decisions requiring further approval.

---

## 9. Git Workflow

The repository uses:

- `main` for stable versions.
- `develop` for active development and integration.
- Separate working branches for assigned tasks.

Agents must:

- Respect the existing branch protection rules.
- Avoid direct pushes to `main` and `develop`.
- Preserve unrelated user changes.
- Keep changes focused on the assigned task.
- Use clear and descriptive commit messages.
- Review changes before committing.
- Never commit credentials or sensitive information.
- Never bypass required Pull Request reviews or approvals.

Do not create commits, push changes, merge Pull Requests, or perform destructive Git operations unless authorized by the user.

Do not use force push, destructive reset, or history rewriting without explicit authorization.

---

## 10. Verification and Reporting

### 10.1. Verification

Select verification methods according to the scope and risk of the task.

Relevant checks may include:

- TypeScript type checking.
- Backend builds.
- Angular builds.
- Prisma schema validation.
- Unit tests.
- Integration tests.
- API tests.
- Regression tests.
- Manual functional verification.

Pay particular attention to authentication, authorization, inventory, orders, payments, promotions, and cross-service data consistency.

Do not modify tests merely to hide implementation failures.

If verification cannot be performed, explain the reason and identify the remaining uncertainty.

### 10.2. Completion Report

After completing a task, provide a concise report containing:

1. **Summary:** What was implemented.
2. **Changes:** Important files and components modified.
3. **Verification:** Checks performed and their actual results.
4. **Issues:** Known errors, limitations, or incomplete work.
5. **Decisions:** Significant implementation decisions made within permitted autonomy.
6. **Pending Approval:** Any proposed changes awaiting human review and acceptance.

Do not report unexecuted tests as passed or unimplemented functionality as completed.

---

## 11. Project Documentation

Refer to the relevant project documentation before implementing related functionality.

| Document | Purpose |
|---|---|
| `README.MD` | Project overview and development setup |
| `AGENTS.md` | AI development rules and workflow |
| `backend/docs/architecture.md` | System architecture |
| `backend/docs/database-design.md` | Database design and ownership |
| `backend/docs/business-rules.md` | Business requirements and rules |
| `backend/docs/api-conventions.md` | API standards and contracts |
| `backend/docs/project-conventions.md` | Project structure and coding conventions |

Some documentation may be under development.

Do not assume that a planned document already exists or invent its contents.

If required documentation or business decisions are missing, inspect the available implementation and request clarification when necessary.

Update affected documentation when an approved change requires it.

Do not silently modify approved documentation to justify an unauthorized implementation.

---

## Final Principle

Human developers determine the project objectives, business requirements, architecture, and approved constraints.

AI agents contribute technical expertise, critical thinking, implementation, verification, and improvement proposals.

AI agents are expected to work proactively and independently within their permitted scope.

Every change to an approved decision requires explicit human review and acceptance.

**Be flexible in problem-solving, disciplined in implementation, and strict in approval.**