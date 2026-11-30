# Core Authentication

Phase 03.1.2 adds the internal Auth Service endpoints for registration, SMS OTP,
login, refresh and logout. The Gateway public routes and JWT verification belong
to Phase 04. Auth Service calls User Service over authenticated internal HTTP.

## Configuration

Use the Auth Service `.env.example`. Generate independent, cryptographically
random values of at least 32 bytes for `JWT_ACCESS_SECRET` and `OTP_HASH_SECRET`.
For example, generate each with Node's `randomBytes(32).toString("base64url")`.
The application validates length and independence and reports invalid field
names without including their values.

`JWT_ACCESS_EXPIRES_IN` is `15m`, `JWT_ISSUER` is `fruit-management-auth`,
`JWT_AUDIENCE` is `fruit-management-api`, and `REFRESH_TOKEN_EXPIRES_IN_DAYS`
is `7`. Set `USER_SERVICE_URL` to the User Service HTTP(S) origin and use the
same `INTERNAL_API_KEY` for both services. The shared Axios client preserves
request IDs, pins the upstream, and disallows redirects and automatic retries.

Set `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` and `TWILIO_PHONE_NUMBER` for
Twilio Programmable Messaging. Set all three or leave all empty. With all
three missing, SMS requests return `502 OTP_DELIVERY_FAILED`. The sender must
be provisioned for the destination. A successful API response confirms provider
acceptance, not handset delivery.

Set `CORS_ORIGIN` to the same exact browser origin as the API Gateway, including
its scheme and port. Refresh and logout reject absent, repeated, null, or
mismatched `Origin` headers. An unset setting disables those endpoints with
`403 FORBIDDEN`. Future Gateway forwarding must preserve the single validated
origin and relay credentials and Set-Cookie. Production requires HTTPS.

## Endpoints

All methods are POST and require `x-internal-api-key`. Successful responses
use `{ success: true, message, data }`. Auth responses use `Cache-Control: no-store`.

| Route | Input | Success data |
| --- | --- | --- |
| `/internal/client/auth/register/otp` | `{ username, phone }` | 200 challenge |
| `/internal/client/auth/register` | `{ challengeId, otp, username, password, displayName, phone }` | 201 `{ userId, username }` |
| `/internal/client/auth/login` | `{ username, password }` | 200 challenge |
| `/internal/management/auth/login` | `{ username, password }` | 200 challenge |
| `/internal/client/auth/login/verify` | `{ challengeId, otp }` | 200 access response with `account`, sets Client refresh cookie |
| `/internal/management/auth/login/verify` | `{ challengeId, otp }` | 200 access response with `account`, sets Management refresh cookie |
| `/internal/client/auth/refresh` | Client refresh cookie and `Origin` | 200 access response, rotates Client refresh cookie |
| `/internal/management/auth/refresh` | Management refresh cookie and `Origin` | 200 access response, rotates Management refresh cookie |
| `/internal/client/auth/logout` | Client refresh cookie if present and `Origin` | 200 `null`, clears Client refresh cookie |
| `/internal/management/auth/logout` | Management refresh cookie if present and `Origin` | 200 `null`, clears Management refresh cookie |

A challenge is `{ challengeId, expiresIn: 300, resendAfter: 60 }`. An access
response is `{ accessToken, tokenType: "Bearer", expiresIn: 900 }`. Login OTP
verification also returns `account: { id, userId, username, role }`. The
planned `DELETE /internal/service/users/:id/registration-compensation` is
blocked and currently returns the standard 404 for authenticated callers.

### Validation and password storage

Usernames are trimmed and lowercased, then must contain 3–30 ASCII letters
`a–z`, digits or underscores. Uniqueness covers soft-deleted accounts.
Passwords contain 8–128 Unicode code points and are passed to Argon2id
unchanged. The library generates the salt with memory 19,456 KiB, time cost 2,
and parallelism 1. Unknown usernames receive a dummy Argon2id comparison
and the same credential error as incorrect passwords. Status and role are checked
after successful password verification. Registration reuses the User Service
display-name and E.164 schemas. Write inputs reject extra fields.

## OTP

Codes have six digits including leading zeroes and use `crypto.randomInt`.
Auth stores a HMAC-SHA256 over an unambiguously encoded tuple containing challenge
ID, target, purpose, optional account ID, optional login namespace, and code.
Verification uses a timing-safe comparison.

An advisory lock serializes SMS reservations by target. The transaction commits
the reservation and its pending hash before Twilio is called. All reservations,
including delivery failures and ambiguous responses, count toward the cooldown
and hourly quota. After Twilio accepts delivery, a second short transaction
activates the reservation and invalidates earlier applicable challenges. The
previous challenge remains valid if delivery fails or activation rolls back.
If delivery or commit acknowledgement is lost, the caller may not receive a
challenge ID for an accepted SMS. There is no automatic SMS retry.

Registration binds `REGISTER` to the phone without an account. Login binds
`LOGIN` to the account, namespace, and verified phone from User Service. Login
verification fetches the current phone again. An Auth transaction locks the
account and challenge, verifies their current state, and consumes the challenge
and inserts the refresh token atomically. Incorrect attempts commit before an
error is returned. A fifth incorrect attempt locks the challenge. Future
phone-change workflows must account for the gap between the cross-service
phone read and the Auth commit.

## Registration and compensation

Auth checks username availability and consumes a phone OTP, hashes the password,
generates Account and User IDs, creates the User over HTTP, then persists a
`CUSTOMER` Account. Registration creates no session. The OTP stays consumed
if a later step fails. Username uniqueness is enforced by PostgreSQL even for
concurrent requests.

After an ambiguous User creation response, Auth looks up the generated User ID
and verifies the expected profile fields before proceeding. It preserves a
meaningful upstream error if the lookup cannot confirm the original operation.
After an ambiguous Account write, Auth verifies the operation using the
generated Account ID, User ID and expected account fields. An operation that
cannot be confirmed is logged using request ID and generated identifiers for
manual reconciliation. The shared key and the existing profile do not prove
registration ownership or exclude a delayed Account commit. Automatic profile
deletion remains blocked pending a RULE-00 decision. Manual recovery must
establish settled outcomes in both owning services before any repair.

## Tokens and sessions

Access JWTs use HS256 and contain `sub` (Account ID), `userId`, `role`,
`sessionType`, `iss`, `aud`, `iat` and `exp`. A refresh token contains 32
random bytes encoded as base64url. The database stores its SHA-256 hash.
Refresh checks revocation, expiry, active account state and namespace role,
then conditionally revokes and replaces the token in one local transaction.
One concurrent request can win. A rejected stale request sends no Set-Cookie.
There is no token-family tracking or family-wide replay revocation. Future
role changes must revoke affected refresh tokens.

| Session | Roles | Host-only cookie | Public cookie path |
| --- | --- | --- | --- |
| CLIENT | CUSTOMER | `client_refresh_token` | `/api/client/auth` |
| MANAGEMENT | STAFF, ADMIN | `management_refresh_token` | `/api/management/auth` |

Cookies are HttpOnly, SameSite=Lax, Secure in production and have a seven-day
Max-Age. Logout clears the matching path only after the applicable revocation
succeeds or the token is already absent. The frontend must keep Access Tokens
in memory and serialize refresh and logout per namespace, including across tabs
that share cookies. Without token families, logout with a previous token
cannot identify a replacement already issued by a winning refresh.

## Rate limiting and errors

| Action | Limit |
| --- | --- |
| Password login | 5 incorrect passwords per 15 min per normalized username |
| Registration | 5 requests per 15 min per direct connection IP across both registration endpoints |
| OTP verification | 5 attempts per challenge |
| OTP sends | 1 per min and 5 per hour per SMS target, across purposes |
| Refresh | 30 requests per min per active session, carried across rotation |
| Invalid refresh | 30 per min per direct connection IP |

OTP state persists in PostgreSQL. Other limits use bounded in-memory state
for one process and reset on restart. Requests in progress occupy rate-limit
capacity until their outcome is known. IP limits use the direct TCP peer and
do not trust forwarding headers. End-user IP limits require Phase 04.
`Retry-After` is sent for window-based 429 responses where applicable.

Errors use the shared envelope with `success: false` and `data: null`.

| Status | Codes |
| --- | --- |
| 400 | `VALIDATION_ERROR`, `INVALID_OTP`, `OTP_EXPIRED` |
| 401 | `INVALID_INTERNAL_API_KEY`, `INVALID_CREDENTIALS`, `INVALID_REFRESH_TOKEN` |
| 403 | `ACCOUNT_INACTIVE`, `FORBIDDEN` |
| 409 | `USERNAME_ALREADY_EXISTS` |
| 429 | `OTP_ATTEMPTS_EXCEEDED`, `OTP_RESEND_TOO_SOON`, `OTP_RATE_LIMIT_EXCEEDED`, `RATE_LIMIT_EXCEEDED` |
| 500 | `REGISTRATION_FAILED`, `INTERNAL_SERVER_ERROR` |
| 502 | `OTP_DELIVERY_FAILED`, `BAD_GATEWAY` |
| 503 / 504 | `SERVICE_UNAVAILABLE` / `GATEWAY_TIMEOUT` |

## Migration and testing

The new Auth migration adds `LOGIN` to `OtpPurpose`. It preserves all prior
values and uses the existing migration history.

```powershell
npm --prefix backend/services/auth-service run db:generate
npm --prefix backend/services/auth-service run build
npm --prefix backend/services/user-service run build
node --test 'backend/services/auth-service/test/*.test.cjs' 'backend/services/user-service/test/*.test.cjs' 'backend/api-gateway/test/*.test.cjs'
```

For the integration suites, deploy the existing Prisma migrations to disposable
PostgreSQL databases named `fruit_auth_phase0312_test` and
`fruit_user_phase0311_test`. Bind PostgreSQL to `127.0.0.1` on a non-default
port, and set `AUTH_TEST_DATABASE_URL` and `USER_TEST_DATABASE_URL` before running
the tests. Auth integration exercises real HTTP between Auth and User, writes
to the isolated databases, and mocks the Twilio provider boundary. Real SMS
testing requires valid provider settings and a separately authorized recipient.
