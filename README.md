# ParcelPro

Simple courier management system (pnpm monorepo).

## Structure

- `apps/web` - Next.js frontend (auth pages + session display)
- `apps/api` - Express API + Better Auth
- `packages/shared-types` - shared TypeScript types
- `packages/shared-validation` - shared validation schemas (placeholder)
- `docs/` - project documentation

## Prerequisites

- Node.js 20+
- pnpm 10 (`packageManager` is pinned to `pnpm@10.32.1`)
- MongoDB running locally (or a MongoDB Atlas connection string)

If pnpm is not installed globally, either install it or run the commands with
`npx -y pnpm@10.32.1`.

## Install

```bash
pnpm install
```

## Environment

### API (`apps/api/.env`)

Copy `apps/api/.env.example` to `apps/api/.env` and fill in the values.

Required:

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | Local MongoDB (`mongodb://localhost:27017/parcel-pro`) or Atlas |
| `BETTER_AUTH_SECRET` | Random secret, **at least 32 characters** |
| `BETTER_AUTH_URL` | API base URL (`http://localhost:8080` in development) |
| `CLIENT_ORIGIN` | Frontend origin(s), comma-separated (`http://localhost:3000`) |

Generate a secret:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Optional (password reset email):

| Variable | Purpose |
|---|---|
| `RESEND_API_KEY` | Resend API key |
| `EMAIL_FROM` | Verified sender, e.g. `ParcelPro <no-reply@example.com>` |

Until these two are set, password reset requests still succeed but the reset
link is only printed to the API console in development. Password reset is not
fully operational until an email provider is configured and tested.

The seed variables are only needed when creating the first admin:

| Variable | Purpose |
|---|---|
| `SEED_ADMIN_NAME` | Admin display name |
| `SEED_ADMIN_EMAIL` | Admin email (login) |
| `SEED_ADMIN_PASSWORD` | Admin password (8+ characters) |
| `SEED_ADMIN_PHONE` | Optional phone |
| `SEED_ADMIN_EMPLOYEE_ID` | Optional employee ID |

### Web (`apps/web/.env.local`)

```env
NEXT_PUBLIC_API_URL=http://localhost:8080
```

See `apps/web/.env.example`.

## Database

Development uses a local MongoDB server by default. To use Atlas, replace
`DATABASE_URL` with your Atlas connection string. Better Auth reuses the Mongoose
connection, so no second database connection is opened.

## Development

```bash
pnpm dev
```

Or run separately:

```bash
pnpm dev:web   # http://localhost:3000
pnpm dev:api   # http://localhost:8080
```

Frontend auth pages:

- `/register` - public customer registration (always creates `CUSTOMER`)
- `/login` - email/password login
- `/forgot-password` - request a reset link
- `/reset-password?token=...` - set a new password
- `/` - current session display and logout

## Create the first ADMIN

1. Set the `SEED_ADMIN_*` variables in `apps/api/.env`.
2. Run:

```bash
pnpm --filter api seed:admin
```

The script is idempotent and not exposed through the API. It refuses to modify
an existing non-admin account and does nothing if an admin already exists.

Staff accounts (OPERATOR/ADMIN) are created by an authenticated ADMIN through
`POST /api/v1/users/staff`.

## Manual Auth Checks

Start MongoDB, then run the API and web app (`pnpm dev`). With the default
configuration the API is on `http://localhost:8080` and the web app on
`http://localhost:3000`.

Use the web pages for the simplest check:

1. Open `/register`, create an account, and confirm the home page shows
   `Role: CUSTOMER` and `Status: ACTIVE`.
2. Log out, open `/login`, and sign back in.
3. Log in as the seeded admin and confirm `Role: ADMIN`.
4. Run `pnpm --filter api seed:admin` again and confirm it reports that an
   admin already exists.

HTTP checks (a cookie jar keeps the session between requests):

```bash
curl -i -c cookies.txt -b cookies.txt \
  -H "Origin: http://localhost:3000" \
  -H "Content-Type: application/json" \
  -d '{"name":"Test Customer","email":"test@example.com","password":"Customer12345"}' \
  http://localhost:8080/api/auth/sign-up/email

curl -i -c cookies.txt -b cookies.txt \
  -H "Origin: http://localhost:3000" \
  http://localhost:8080/api/auth/get-session

curl -i -c cookies.txt -b cookies.txt \
  -H "Origin: http://localhost:3000" \
  http://localhost:8080/api/v1/users/me

curl -i -c cookies.txt -b cookies.txt \
  -H "Origin: http://localhost:3000" \
  -H "Content-Type: application/json" \
  -d '{}' \
  http://localhost:8080/api/auth/sign-out
```

Expected: registration and login succeed, `/api/v1/users/me` returns the
profile only with a valid cookie, privileged signup fields are rejected, and
protected routes return `401` without a session. Suspended accounts receive
`403` on login and on protected routes.

## API Auth Summary

- Better Auth handler: `/api/auth/*`
- Protected current-user endpoint: `GET /api/v1/users/me`
- Admin staff creation: `POST /api/v1/users/staff`
- Admin suspend/activate: `PATCH /api/v1/users/:id/status`
- Branch creation is ADMIN-only; branch reads remain public.

Roles are server-owned (`CUSTOMER`, `OPERATOR`, `ADMIN`). Public signup cannot
set `role`, `status`, `employeeId`, or `branchId`. Suspended users are blocked
from protected endpoints and cannot create new sessions.

## Build / Checks

```bash
pnpm build
pnpm lint
pnpm type-check
```
