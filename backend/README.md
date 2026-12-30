# Election Check Post Management System — Backend API

A modular, security-hardened REST API backend built with **Node.js (ES Modules)**, **Express.js**, **Prisma ORM**, and **SQLite** for the Election Check Post Management System.

> **Backend-only deliverable.** No frontend, React components, HTML pages, or CSS are included. This API is ready to integrate directly with a separately developed React + Vite frontend.

---

## 1. Technology Stack

- **Runtime:** Node.js (`>= 20.x`, ES Modules)
- **Framework:** Express.js v5
- **Database:** SQLite (local development) with WAL mode and foreign key enforcement
- **ORM:** Prisma ORM v6
- **Authentication:** JWT (`jsonwebtoken`) with per-token `jti` revocation + `tokenVersion` invalidation
- **Password Hashing:** `bcrypt`
- **Validation:** `zod` (request body, query, and route params)
- **File Uploads:** `multer` (memory-buffered magic-byte verification, SHA-256 hashing, stored outside static directories)
- **Security:** `helmet`, configurable `cors`, `express-rate-limit`, strict request size limits, path-traversal protection, CSV formula-injection neutralization
- **Testing:** Jest + Supertest

---

## 2. Project Structure

```text
backend/
├── prisma/
│   ├── schema.prisma          # 18 relational models (17 domain + RevokedToken)
│   ├── migrations/            # Prisma SQL migrations
│   └── seed.js                # Idempotent fictional demo data seeder
├── src/
│   ├── config/
│   │   ├── database.js        # Prisma client + SQLite PRAGMAs
│   │   └── environment.js     # Typed env loader & production guards
│   ├── controllers/           # 15 modular controllers
│   ├── middleware/            # Auth, RBAC, Zod validation, rate limits, uploads, errors, correlation ID
│   ├── routes/                # Versioned REST routes mounted under /api/v1
│   ├── services/              # Auth, access scoping, audit trail, notifications, monitoring
│   ├── uploads/               # Non-public upload storage (gitignored)
│   │   ├── documents/
│   │   └── evidence/
│   ├── utils/                 # Constants, response helpers, ref generators, file security, CSV, pagination
│   ├── validators/            # Zod schemas per module
│   ├── app.js                 # Express app composition
│   └── server.js              # HTTP server startup & graceful shutdown
├── tests/
│   └── api.test.js            # End-to-end Jest + Supertest suite
├── .env.example
├── .gitignore
├── package.json
└── README.md
```

---

## 3. Quick Start

### Prerequisites
- Node.js `>= 20.0.0`
- npm `>= 10.0.0`

*(Note: On Windows PowerShell where script execution policy blocks `npm.ps1`, use `npm.cmd` and `npx.cmd`.)*

### Setup

```bash
cd backend
npm install
cp .env.example .env
```

Edit `.env` and set a strong `JWT_SECRET` (at least 32 random characters).

### Database Migration & Seed

```bash
npx prisma generate
npx prisma migrate dev --name init
npm run prisma:seed
```

To reset the local SQLite database and re-apply migrations:

```bash
npm run db:reset
npm run prisma:seed
```

### Run the Server

```bash
# Development (auto-reload with nodemon)
npm run dev

# Production
npm start
```

- Health check: `GET http://localhost:5000/health`
- API base URL: `http://localhost:5000/api/v1`

---

## 4. Demo Accounts (Local Development Only)

> **LOCAL DEVELOPMENT ONLY.** Do not use these accounts or simple passwords in production. Login accepts **either username or email**.

| Account | Role | Username | Email | Password |
|---------|------|----------|-------|----------|
| Senior Officer | `SENIOR_ADMIN` | `senior_officer` | `senior@checkpost.gov.in` | `password123` |
| Check Post Officer | `CHECK_POST_OFFICER` | `checkpost_officer` | `officer@checkpost.gov.in` | `password123` |
| Admin | `SENIOR_ADMIN` | `admin_demo` | `admin@checkpost.gov.in` | `admin123` |
| District Officer | `DISTRICT_OFFICER` | `district_demo` | `district.demo@local.invalid` | `password123` |
| Field Officer (backup) | `CHECK_POST_OFFICER` | `officer_demo` | `officer.demo@local.invalid` | `password123` |

Passwords are hashed via the application's existing `hashPassword()` helper (`bcrypt` with `BCRYPT_SALT_ROUNDS` from `.env`, default `12`). Override defaults via `SEED_ADMIN_PASSWORD`, `SEED_SENIOR_PASSWORD`, `SEED_DISTRICT_PASSWORD`, and `SEED_OFFICER_PASSWORD`. The seed script refuses to run when `NODE_ENV=production`.

---

## 5. Environment Variables (`.env.example`)

| Variable | Description | Default |
|----------|-------------|---------|
| `NODE_ENV` | `development`, `test`, or `production` | `development` |
| `PORT` | HTTP server port | `5000` |
| `DATABASE_URL` | SQLite connection URI | `file:./dev.db` |
| `JWT_SECRET` | Secret key for signing JWTs (min 32 chars in prod) | *(required in prod)* |
| `JWT_EXPIRES_IN` | Token lifetime | `8h` |
| `BCRYPT_SALT_ROUNDS` | Cost factor for bcrypt | `12` |
| `CORS_ALLOWED_ORIGINS` | Comma-separated frontend origins | `http://localhost:5173,http://127.0.0.1:5173` |
| `UPLOAD_ROOT` | Root directory for non-public uploads | `src/uploads` |
| `MAX_EVIDENCE_FILE_SIZE_MB` | Max evidence image size | `10` |
| `MAX_DOCUMENT_FILE_SIZE_MB` | Max document file size | `10` |
| `AUTH_RATE_LIMIT_WINDOW_MS` | Auth rate-limit window | `900000` (15m) |
| `AUTH_RATE_LIMIT_MAX_REQUESTS` | Max auth requests per window | `20` |
| `API_RATE_LIMIT_WINDOW_MS` | General API rate-limit window | `900000` (15m) |
| `API_RATE_LIMIT_MAX_REQUESTS` | Max API requests per window | `300` |
| `JSON_BODY_LIMIT` | Max JSON request body size | `1mb` |

---

## 6. Consistent Response Format

**Success:**
```json
{
  "success": true,
  "message": "Inspection created successfully",
  "data": {}
}
```

**Error:**
```json
{
  "success": false,
  "message": "Validation failed",
  "errors": [
    { "field": "checkPostId", "message": "Required" }
  ]
}
```

Every response includes an `X-Request-Id` correlation header used in audit logs.

---

## 7. REST API Endpoint Reference (`/api/v1`)

All routes except `GET /health` and `POST /api/v1/auth/login` require `Authorization: Bearer <accessToken>`.

### Auth (`/auth`)
| Method | Path | Roles | Description |
|--------|------|-------|-------------|
| `POST` | `/auth/login` | Public (rate-limited) | Login with `username` and `password` |
| `POST` | `/auth/logout` | Any authenticated | Revoke current JWT (`jti`) |
| `GET` | `/auth/me` | Any authenticated | Get current user and active check post assignments |
| `PATCH` | `/auth/change-password` | Any authenticated (rate-limited) | Change password and invalidate prior sessions |

### Users (`/users`)
| Method | Path | Roles | Description |
|--------|------|-------|-------------|
| `GET` | `/users` | `SENIOR_ADMIN`, `DISTRICT_OFFICER` | List/filter users (DO scoped to own district) |
| `GET` | `/users/:id` | `SENIOR_ADMIN`, `DISTRICT_OFFICER` | Get user details |
| `POST` | `/users` | `SENIOR_ADMIN` | Create user account |
| `PATCH` | `/users/:id` | `SENIOR_ADMIN` | Update user details/role/district |
| `PATCH` | `/users/:id/status` | `SENIOR_ADMIN` | Activate/deactivate user (revokes sessions on disable) |

### Districts & Check Posts (`/checkposts`)
| Method | Path | Roles | Description |
|--------|------|-------|-------------|
| `GET` | `/checkposts/districts` | Any authenticated | List districts (scoped for DO) |
| `POST` | `/checkposts/districts` | `SENIOR_ADMIN` | Register a district |
| `GET` | `/checkposts` | Any authenticated | List authorized check posts (filter: `districtId`, `status`, `search`) |
| `POST` | `/checkposts` | `SENIOR_ADMIN` | Register a check post |
| `GET` | `/checkposts/:id` | Authorized | Get check post details |
| `PATCH` | `/checkposts/:id` | `SENIOR_ADMIN` | Update check post info |
| `PATCH` | `/checkposts/:id/status` | `SENIOR_ADMIN` | Set status (`ACTIVE`, `INACTIVE`, `TEMPORARILY_CLOSED`) |
| `GET` | `/checkposts/:id/officers` | Authorized | List assigned officers (`?includeHistory=true`) |
| `POST` | `/checkposts/:id/officers` | `SENIOR_ADMIN` | Assign `CHECK_POST_OFFICER` to check post |
| `DELETE` | `/checkposts/:id/officers/:assignmentId` | `SENIOR_ADMIN` | Remove active officer assignment |

### Vehicles (`/vehicles`)
| Method | Path | Roles | Description |
|--------|------|-------|-------------|
| `GET` | `/vehicles` | Any authenticated | List/search vehicles |
| `POST` | `/vehicles` | Any authenticated | Register vehicle (normalized uppercase plate) |
| `GET` | `/vehicles/:id` | Any authenticated | Get vehicle details |
| `PATCH` | `/vehicles/:id` | Any authenticated | Update vehicle details |
| `GET` | `/vehicles/:id/inspections` | Authorized | Vehicle inspection history |

### Inspections (`/inspections`)
| Method | Path | Roles | Description |
|--------|------|-------|-------------|
| `GET` | `/inspections` | Authorized | Search/filter inspections (`referenceNumber`, `vehicleRegistration`, `checkPostId`, `districtId`, `date`, `startDate`, `endDate`, `inspectionStatus`, `violationStatus`) |
| `POST` | `/inspections` | `CHECK_POST_OFFICER`, `SENIOR_ADMIN` | Create inspection (auto-generates unique `INSP-*` ref) |
| `GET` | `/inspections/:id` | Authorized | Full inspection record with linked entities |
| `PATCH` | `/inspections/:id` | Authorized | Update remarks/status/passenger count |

### Drivers & Passengers (`/drivers`)
| Method | Path | Roles | Description |
|--------|------|-------|-------------|
| `GET` | `/drivers` | Authorized | List/search drivers |
| `POST` | `/drivers` | `CHECK_POST_OFFICER`, `SENIOR_ADMIN` | Add driver (optionally link to `inspectionId`) |
| `GET` | `/drivers/:id` | Authorized | Get driver details |
| `PATCH` | `/drivers/:id` | `CHECK_POST_OFFICER`, `SENIOR_ADMIN` | Update driver details |
| `GET` | `/drivers/passengers` | Authorized | List passengers (filter by `inspectionId`) |
| `POST` | `/drivers/passengers` | `CHECK_POST_OFFICER`, `SENIOR_ADMIN` | Add passenger linked to inspection |
| `GET` | `/drivers/passengers/:id` | Authorized | Get passenger details |

### Document Verification (`/documents`)
> Uploaded files are **not** automatically authenticated. All responses include `externalVerificationNote` indicating that verification status reflects officer review only.

| Method | Path | Roles | Description |
|--------|------|-------|-------------|
| `GET` | `/documents` | Authorized | List/filter document verification history |
| `POST` | `/documents` | `CHECK_POST_OFFICER`, `SENIOR_ADMIN` | Submit document metadata & optional `file` (PDF/JPG/PNG/WebP) |
| `GET` | `/documents/:id` | Authorized | Get document verification details |
| `GET` | `/documents/:id/file` | Authorized | Download attached document file safely |
| `PATCH` | `/documents/:id/verify` | Authorized | Update status (`PENDING`, `VERIFIED`, `REJECTED`, `EXPIRED`) |

### Cash & Goods Inspections (`/cash-goods`)
| Method | Path | Roles | Description |
|--------|------|-------|-------------|
| `GET` | `/cash-goods/cash` | Authorized | List/filter cash inspections |
| `POST` | `/cash-goods/cash` | `CHECK_POST_OFFICER`, `SENIOR_ADMIN` | Record cash inspection (server computes discrepancy) |
| `GET` | `/cash-goods/cash/:id` | Authorized | Get cash inspection record |
| `PATCH` | `/cash-goods/cash/:id` | Authorized | Update cash inspection/review status |
| `GET` | `/cash-goods/goods` | Authorized | List/filter goods inspections |
| `POST` | `/cash-goods/goods` | `CHECK_POST_OFFICER`, `SENIOR_ADMIN` | Record goods inspection |
| `GET` | `/cash-goods/goods/:id` | Authorized | Get goods inspection record |
| `PATCH` | `/cash-goods/goods/:id` | Authorized | Update goods inspection/review status |

### Geo-Tagged Photographic Evidence (`/evidence`)
> Coordinates and capture timestamps are stored and returned with `metadataTrustLabel: "CLIENT_SUBMITTED_UNVERIFIED"`. Files are validated by magic bytes (JPG/PNG/WebP) and stored outside publicly accessible directories.

| Method | Path | Roles | Description |
|--------|------|-------|-------------|
| `GET` | `/evidence` | Authorized | List evidence metadata |
| `POST` | `/evidence` | Authorized | Upload multipart `file` linked to `inspectionId`, `violationId`, or `incidentId` |
| `GET` | `/evidence/:id` | Authorized | Get evidence metadata |
| `GET` | `/evidence/:id/file` | Authorized | Stream evidence file (audited, `nosniff`, `no-store`) |
| `DELETE` | `/evidence/:id` | `SENIOR_ADMIN` | Authorized retention deletion (requires `deletionReason`, preserves audit trail) |

### Violations (`/violations`)
| Method | Path | Roles | Description |
|--------|------|-------|-------------|
| `GET` | `/violations` | Authorized | List/search/filter violations |
| `POST` | `/violations` | `CHECK_POST_OFFICER`, `SENIOR_ADMIN` | Report violation (auto `VIO-*` ref, alerts oversight) |
| `GET` | `/violations/:id` | Authorized | Get violation details |
| `PATCH` | `/violations/:id` | `DISTRICT_OFFICER`, `SENIOR_ADMIN` | Update violation status/severity/evidence |

### Incidents (`/incidents`)
| Method | Path | Roles | Description |
|--------|------|-------|-------------|
| `GET` | `/incidents` | Authorized | List/filter incidents |
| `POST` | `/incidents` | Authorized | Register incident (auto `INC-*` ref) |
| `GET` | `/incidents/:id` | Authorized | Get incident details |
| `PATCH` | `/incidents/:id/status` | `DISTRICT_OFFICER`, `SENIOR_ADMIN` | Update status (`REPORTED`, `UNDER_REVIEW`, `RESOLVED`, `CLOSED`) |
| `PATCH` | `/incidents/:id/assign` | `DISTRICT_OFFICER`, `SENIOR_ADMIN` | Assign incident for review |
| `POST` | `/incidents/:id/evidence` | Authorized | Link existing evidence records |

### Dashboard & Monitoring (`/dashboard`)
| Method | Path | Roles | Description |
|--------|------|-------|-------------|
| `GET` | `/dashboard/summary` | Authorized | Live DB-calculated totals, district stats, check post activity, 12-month trend |
| `GET` | `/dashboard/monitoring` | Authorized | HTTP polling snapshot (structured for future WebSocket reuse) |

### Reports (`/reports`)
Add `?format=csv` for RFC-4180 CSV export (formula-injection protected). Supports `startDate`, `endDate`, `districtId`, `checkPostId`, `status`.

| Method | Path | Roles | Description |
|--------|------|-------|-------------|
| `GET` | `/reports/districts` | `DISTRICT_OFFICER`, `SENIOR_ADMIN` | District-wise inspection summary |
| `GET` | `/reports/checkposts` | `DISTRICT_OFFICER`, `SENIOR_ADMIN` | Check post-wise inspection summary |
| `GET` | `/reports/inspections` | `DISTRICT_OFFICER`, `SENIOR_ADMIN` | Vehicle inspection report |
| `GET` | `/reports/violations` | `DISTRICT_OFFICER`, `SENIOR_ADMIN` | Violation report |
| `GET` | `/reports/incidents` | `DISTRICT_OFFICER`, `SENIOR_ADMIN` | Incident report |
| `GET` | `/reports/cash-inspections` | `DISTRICT_OFFICER`, `SENIOR_ADMIN` | Cash inspection report |
| `GET` | `/reports/goods-inspections` | `DISTRICT_OFFICER`, `SENIOR_ADMIN` | Goods inspection report |
| `GET` | `/reports/officer-activity` | `DISTRICT_OFFICER`, `SENIOR_ADMIN` | Officer activity summary |

### Notifications (`/notifications`)
> In-app database notifications only (`deliveryChannel: "IN_APP_DB"`). No SMS, email, or push provider is configured.

| Method | Path | Roles | Description |
|--------|------|-------|-------------|
| `GET` | `/notifications` | Any authenticated | List own notifications (filter by `category`, `isRead`) |
| `GET` | `/notifications/unread` | Any authenticated | List own unread notifications |
| `PATCH` | `/notifications/:id/read` | Any authenticated | Mark single notification read |
| `PATCH` | `/notifications/read-all` | Any authenticated | Mark all unread notifications read |
| `POST` | `/notifications` | `DISTRICT_OFFICER`, `SENIOR_ADMIN` | Create notification for a user |

### Audit Logs (`/audit-logs`)
> Append-only through application services. No `POST`, `PATCH`, `PUT`, or `DELETE` endpoints are exposed.

| Method | Path | Roles | Description |
|--------|------|-------|-------------|
| `GET` | `/audit-logs` | `SENIOR_ADMIN` | Query/filter audit trail |
| `GET` | `/audit-logs/:id` | `SENIOR_ADMIN` | Get single audit entry |

---

## 8. Running Tests

Ensure migrations and seed data have been applied, then run:

```bash
npm test
```

The Jest + Supertest suite covers authentication, RBAC enforcement, cross-district isolation, check post management, officer assignments, inspections, drivers/passengers, documents, cash/goods discrepancy math, evidence magic-byte validation, authorized downloads, admin retention deletion, violations, incidents, dashboard calculations, CSV/JSON reports, notifications, read-only audit logs, and JWT logout invalidation.

---

## 9. Security Controls Summary

- Strict backend RBAC and check-post/district ownership scoping on every protected endpoint (BOLA protection).
- No plaintext passwords or `passwordHash` returned in API responses; sensitive keys redacted from audit logs.
- Dual JWT revocation: single-session logout via `RevokedToken.jti` + global session invalidation via `User.tokenVersion`.
- Rate limiting on `/api/v1/auth/login`, `/api/v1/auth/change-password`, and general `/api/*` traffic.
- Uploads validated by magic bytes (not solely MIME headers or extensions), assigned UUID filenames, SHA-256 hashed, and served strictly through authorized endpoints with `X-Content-Type-Options: nosniff`.
- CSV exports neutralize formula-injection prefixes (`=`, `+`, `-`, `@`, `\t`, `\r`).
