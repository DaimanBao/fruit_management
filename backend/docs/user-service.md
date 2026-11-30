# User Service

Phase 03.1.1 implements internal profile and avatar operations and profile
persistence for Auth-controlled workflows. User Service owns the profile and
reads only its own PostgreSQL database. Auth Service owns the account role,
account status, credentials, and verification workflows. Gateway token
verification and forwarding are scheduled for Phase 04.

## Authentication and authorization

All routes below require `x-internal-api-key`. A valid internal key allows the
service to accept a single valid `x-request-id` (UUIDv4) for correlation.
Otherwise it generates its own request ID. Identity-required routes also require
exactly one UUID in `x-user-id` and one of `CUSTOMER`, `STAFF`, or `ADMIN` in
`x-user-role`. Absent, malformed, repeated, or comma-joined identity values
return HTTP 401. The shared middleware stores the validated identity in
`response.locals` only after successful internal authentication. The
`/me` routes use that identity as the target and accept only `CUSTOMER`.

Management routes authenticate `STAFF` and `ADMIN` and validate input. Valid
requests currently receive `403 FORBIDDEN` until Phase 03.1.4 supplies
authoritative customer scope. The caller's role establishes who is requesting
access. The target account's role determines whether its profile is in scope.
The response is the same for an existing or missing target while scope is
unavailable. Scoped search and pagination are implemented in the service and
repository and are tested with known customer IDs. They are currently
unavailable via HTTP.

The service-to-service routes require the internal key and do not require user
identity headers. The calling Auth workflow is responsible for confirming
possession and verification of phone numbers and email addresses before writing.

## API

All successes use `{ success: true, message, data }`. Single-record `data` is
`UserResponse`. Timestamps are ISO 8601 strings.

```typescript
interface UserResponse {
    id: string;
    displayName: string;
    email: string | null;
    phone: string;
    address: string | null;
    image: string | null;
    createdAt: string;
    updatedAt: string;
}
```

| Method | Route | Required identity | Input | Success / current result |
| --- | --- | --- | --- | --- |
| GET | `/internal/client/users/me` | CUSTOMER | None | 200 UserResponse |
| PATCH | `/internal/client/users/me` | CUSTOMER | `{ displayName?, address? }` | 200 UserResponse |
| PUT | `/internal/client/users/me/avatar` | CUSTOMER | `multipart/form-data` with one `avatar` file | 200 UserResponse |
| DELETE | `/internal/client/users/me/avatar` | CUSTOMER | None | 200 UserResponse |
| GET | `/internal/management/users` | STAFF or ADMIN | `page?`, `limit?`, `search?` | 403 pending customer scope. The planned success uses 200 with `data: UserResponse[]` and top-level `pagination`. |
| GET | `/internal/management/users/:id` | STAFF or ADMIN | Target UUID | 403 pending customer scope. The planned success uses 200 UserResponse and a missing eligible target returns 404. |
| POST | `/internal/service/users` | Internal key only | `{ id, displayName, phone }` | 201 UserResponse with optional fields initialized to null |
| GET | `/internal/service/users/:id` | Internal key only | Target UUID | 200 UserResponse |
| GET | `/internal/service/users/by-email` | Internal key only | `email` query | 200 UserResponse |
| PATCH | `/internal/service/users/:id/phone` | Internal key only | `{ phone }` | 200 UserResponse |
| PATCH | `/internal/service/users/:id/email` | Internal key only | `{ email }` | 200 UserResponse |
| DELETE | `/internal/service/users/:id/email` | Internal key only | None | 200 UserResponse |

Display names are trimmed and must contain 1–100 characters. Addresses are
trimmed, accept null, and have a maximum length of 255. A profile PATCH must
provide at least one allowed field, preserves omitted fields, and clears the
address when explicitly set to null. Write requests reject unsupported fields.
Phone numbers must use canonical E.164 form with a leading plus and up to
15 digits and can be shared by multiple users. Emails are trimmed, lowercased,
validated, and capped at 150 characters. The database enforces non-null
uniqueness, including concurrent updates. Reusing a user's current email and
repeated email removal are supported.

Search matches a literal case-insensitive substring of the display name, phone,
or email. Whitespace-only and omitted search values leave the authorized result
set unfiltered. Page and limit are positive integers. Defaults are page 1 and
limit 20, with limit capped at 100. The sort is `createdAt DESC, id ASC`.
The offset page and count use the same scope, filters, and database snapshot.
Pagination contains `page`, `limit`, `totalItems`, and `totalPages`.

### Errors

The shared error envelope contains `success: false`, `message`, `errorCode`,
and `data: null`. Input errors use `400 VALIDATION_ERROR`.

| Status | Error code | Meaning |
| --- | --- | --- |
| 400 | `INVALID_IMAGE_FORMAT` | Unsupported content or an invalid image |
| 401 | `INVALID_INTERNAL_API_KEY` | Failed internal authentication |
| 401 | `INVALID_USER_CONTEXT` | Invalid or missing trusted identity |
| 403 | `FORBIDDEN` | Caller role or target scope prohibits access |
| 404 | `USER_NOT_FOUND` | Profile is absent |
| 409 | `USER_ALREADY_EXISTS` | Supplied UUID already exists |
| 409 | `EMAIL_ALREADY_EXISTS` | The normalized email is already assigned |
| 413 | `IMAGE_TOO_LARGE` | Avatar exceeds 5 MiB |
| 502 | `IMAGE_UPLOAD_FAILED` | Avatar provider is unavailable, unconfigured, or returned an invalid asset |

## Avatars

Set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and
`CLOUDINARY_API_SECRET` in the User Service environment. Set all three or leave
them all empty. The service can start with all three absent. Avatar uploads in
this configuration return `502 IMAGE_UPLOAD_FAILED`.

Authorization precedes multipart parsing. Multer accepts one `avatar` file
part, no additional fields, and at most 5 MiB in memory. The application checks
the actual byte structure for JPEG, PNG, or WebP. Cloudinary validates the
image at upload with the detected format as the only allowed format. Client
MIME type and filename are ignored. Each upload explicitly assigns a unique
public ID `fruit-management/users/avatars/<user-id>/<asset-uuid>` with overwrites
disabled. The full ID is set directly in fixed or dynamic folder mode without
relying on asset-folder placement. The database stores only the verified HTTPS
delivery URL (up to 500 characters).

Replacement uploads a new asset before persisting its URL. A short PostgreSQL
row lock serializes replacement and removal and returns the exact previous
image. Cloudinary calls occur outside the database transaction. After commit,
cleanup uses only canonical, versioned URLs for the configured Cloudinary
account and the intended user's namespace. Repeated removal returns a profile
with `image: null`. External, modified, and other users' asset URLs are
ineligible for deletion.

If a write fails, the service checks the committed image under a row lock
before cleaning up the new asset. If the committed state cannot be confirmed,
the asset is retained to avoid removing an image that may be in use. Cleanup
failures after commit are logged by request ID and preserve the profile update.
Provider timeouts and cleanup failures can leave orphaned assets. There is no
durable cleanup queue or automatic retry.

## Verification

With installed dependencies and a generated Prisma Client, run from the
repository root:

```powershell
npm --prefix backend/services/user-service run build
node --test 'backend/services/user-service/test/*.test.cjs'
node --test 'backend/services/auth-service/test/*.test.cjs' 'backend/api-gateway/test/*.test.cjs'
```

The default run includes isolated identity and image-format tests. To enable
PostgreSQL integration, start a separate disposable PostgreSQL 17 instance bound
to `127.0.0.1` on a non-default port, create `fruit_user_phase0311_test` there,
and apply the existing User init migration SQL to that empty test database.
Set `USER_TEST_DATABASE_URL` to that database before rerunning the User tests.
The suite does real writes and intentionally skips without this variable.
The PostgreSQL suite uses mocked Cloudinary SDK responses.

For the opt-in live Cloudinary test, also set `USER_TEST_CLOUDINARY=1` and
provide the three Cloudinary configuration values through the environment
or the User Service's local `.env`. Run only with an authorized Cloudinary
account and the disposable database. The test creates a temporary profile,
uploads two uniquely scoped assets, and checks Cloudinary's deletion
confirmation. It attempts cleanup of the assets it issued even on failure.
