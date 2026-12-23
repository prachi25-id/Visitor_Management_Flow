# Identiqa Visitor Management System

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Enterprise Office Visitor Management System for **Identiqa Technologies**.

---

## 1. Introduction & Product Overview

**Identiqa Visitor Management System** secures and streamlines visitor entry at **Identiqa Technologies** offices by replacing paper visitor logbooks with an auditable digital workflow:

1. **Public Self-Registration & Twilio Verify SMS OTP** (`/public/appointment`): Visitors enter their visit details and verify their Indian mobile number (`+91XXXXXXXXXX`) via Twilio Verify SMS OTP before submission.
2. **Mandatory Approval Gate** (`/receptionist`): Submitted registrations enter `PENDING_APPROVAL`. No visitor is auto-approved and no QR pass is issued before administrator approval.
3. **QR Visitor Pass** (`/public/status`, `/public/verify`): Upon approval, a unique single-use cryptographic token is generated (stored as a SHA-256 hash + AES-256-GCM ciphertext), rendered on a printable/downloadable Identiqa Technologies pass, and verifiable on scan.
4. **Gate Check-In / Check-Out Backend** (`/api/qr-pass/verify`, `/api/visit-records/checkout`, `/security/*`): Validates active passes, prevents expired/rejected/duplicate check-ins, and records check-out timestamps.
5. **Administrator Console** (`/admin`): Executive KPIs, analytics charts, Reception Desk approvals, Visitor History, User Management, Host Directory, Registration QR, Audit Logs, and Settings.

---

## 2. Features

- **Corporate Branding**: Identiqa Technologies branding across sign-in, visitor registration, visitor status, QR pass, printable/downloadable pass, and admin consoles.
- **Modular SMS OTP Verification**: Official Twilio Node.js SDK + Twilio Verify v2 API (`TWILIO_VERIFY_SERVICE_SID`), modularized under `src/lib/otp/` (`OTP_PROVIDER=twilio`) for future MSG91 or Fast2SMS adapters.
- **OTP & Session Security**:
  - 60-second resend cooldown, max send & verification attempts, and phone/IP rate limiting
  - Replay-protected single-use server-side verification proof token (client `verified=true` is never trusted)
  - Zero raw OTP storage or credential logging
  - HMAC-SHA256 signed HTTP-only cookies and bcrypt password hashing
- **Audit Logging & Privacy**: Tamper-evident `audit_logs` table with automatic redaction of OTPs, tokens, and secrets, stored in UTC and displayed cleanly in IST (`Asia/Kolkata`).

---

## 3. Architecture

```mermaid
flowchart TD
    V[Visitor /public/appointment] -->|1. Request OTP| OTP_S[POST /api/otp/send]
    OTP_S -->|Twilio Verify SMS| TW[Twilio Verify API]
    V -->|2. Enter SMS OTP| OTP_V[POST /api/otp/verify]
    OTP_V -->|VerificationCheck status=approved| TW
    OTP_V -->|Single-use verificationToken| V
    V -->|3. Submit Registration| REG[POST /api/visitors/register]
    REG -->|Consume OTP Proof & Insert| DB[(PostgreSQL)]
    REG -->|Status: PENDING_APPROVAL| R[Reception Desk /receptionist]
    R -->|Approve| APP[POST /api/appointments/approve]
    R -->|Reject + Reason| REJ[POST /api/appointments/reject]
    APP -->|Generate SHA-256 Token Hash| QR[QR Visitor Pass]
    QR -->|Visitor Status /public/status| V
    QR -->|Check-In Verify| CHK[POST /api/qr-pass/verify]
    CHK -->|Check-Out| OUT[POST /api/visit-records/checkout]
```

---

## 4. Technology Stack

- **Framework**: Next.js 16 (App Router, Webpack build) & React 19
- **Language**: TypeScript 5
- **Database & ORM**: PostgreSQL 16 + Drizzle ORM & `drizzle-kit`
- **Styling & UI**: Tailwind CSS v4 + shadcn/ui (Radix UI) + Recharts
- **SMS OTP**: Official `twilio` Node.js SDK (Twilio Verify v2)
- **QR Generation & Scanning**: `qrcode` + `jsqr`
- **Testing**: Vitest 4

---

## 5. Ubuntu VM Docker Deployment (Recommended)

Follow these steps to deploy cleanly on a fresh Ubuntu 22.04 / 24.04 VM:

### Step 1: Install Git, Docker & Docker Compose on Ubuntu
```bash
sudo apt-get update
sudo apt-get install -y git ca-certificates curl openssl

# Install Docker Engine & Docker Compose plugin
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER
newgrp docker

docker --version
docker compose version
```

### Step 2: Clone the Repository
```bash
git clone https://github.com/prachi25-id/Visitor_Management_Flow.git
cd Visitor_Management_Flow
```

### Step 3: Configure `.env`
```bash
cp .env.example .env
chmod 600 .env
nano .env
```

Generate a strong `TOKEN_SECRET` (`openssl rand -hex 32`) and update `.env`:
```env
DATABASE_URL=postgresql://postgres:STRONG_DB_PASSWORD@db:5432/visitor_management
TOKEN_SECRET=<paste-64-char-hex-from-openssl-rand>
NODE_ENV=production
APP_BASE_URL=http://<YOUR_UBUNTU_VM_IP_OR_DOMAIN>:4000

OTP_PROVIDER=twilio
TWILIO_ACCOUNT_SID=ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
TWILIO_AUTH_TOKEN=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
TWILIO_VERIFY_SERVICE_SID=VAxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx

QR_PASS_EXPIRY_HOURS=12
DB_PASSWORD=STRONG_DB_PASSWORD
```

### Step 4: Build & Start Containers
```bash
docker compose up -d --build
```
*(Optional: if you want a temporary HTTPS Cloudflare Quick Tunnel for testing without a domain, run `docker compose --profile tunnel up -d`.)*

### Step 5: Verify Database Schema & Health
The app runs `bootstrapDatabase()` on startup to sync schema and seed the initial `admin` user. You can also sync Drizzle manually and verify health:
```bash
docker compose ps
curl http://localhost:4000/api/health
```
Expected response: `{"status":"ok","timestamp":"...","db":"connected"}`.

### Step 6: Open Firewall Port or Configure HTTPS Reverse Proxy
- **Direct access on port 4000**:
  ```bash
  sudo ufw allow 4000/tcp
  ```
- **Production HTTPS (Recommended with Nginx + Certbot)**: Proxy `https://your-domain.com` to `http://127.0.0.1:4000` and set `APP_BASE_URL=https://your-domain.com` in `.env`.

### Safe Updates on Ubuntu VM (Without Deleting Data)
```bash
git pull origin main
docker compose up -d --build
```
> **Never** run `docker compose down -v` in production, as `-v` deletes the `postgres_data` volume.

---

## 6. Local Development (Node.js + pnpm)

```bash
corepack enable
pnpm install --frozen-lockfile
cp .env.example .env.local
# Edit .env.local with local PostgreSQL DATABASE_URL, TOKEN_SECRET, and Twilio credentials

pnpm db:push
pnpm dev
```
Local development runs at `http://localhost:3001`.

---

## 7. Database Schema & Migrations

The schema lives in `src/storage/database/shared/schema.ts` and SQL migrations live in `drizzle/`.

Key tables:
- `users`, `password_history`, `password_policy`
- `visitors`, `appointments`, `visitor_code_sequences`
- `otp_verifications` (tracks send/verify attempts, cooldowns, hashed proof tokens — never raw OTPs)
- `qr_passes` (`pass_code`, SHA-256 `token_hash`, AES-256-GCM `encrypted_token`, expiry, single-use state)
- `visit_records`, `vehicles`, `long_term_vehicles`, `blacklist`, `host_contacts`, `system_settings`, `audit_logs`

Run schema updates safely:
```bash
pnpm db:push
# or:
npx drizzle-kit generate
npx drizzle-kit migrate
```

---

## 8. Twilio Verify Setup & Trial Restrictions

| Variable | Description | Required |
|---|---|---|
| `DATABASE_URL` | PostgreSQL connection URI | Yes |
| `TOKEN_SECRET` | 32+ char random secret for HMAC sessions & token encryption | Yes |
| `NODE_ENV` | `development` or `production` | Yes |
| `APP_BASE_URL` | Public URL of the app (`https://your-domain.com`) | Recommended |
| `OTP_PROVIDER` | `twilio` | Yes |
| `TWILIO_ACCOUNT_SID` | Twilio Account SID (`AC...`) | Yes |
| `TWILIO_AUTH_TOKEN` | Twilio Auth Token (server-side only in `.env`) | Yes |
| `TWILIO_VERIFY_SERVICE_SID` | Existing Twilio Verify Service SID (`VA...`) | Yes |
| `QR_PASS_EXPIRY_HOURS` | Default QR pass validity hours (default `12`) | Optional |
| `DB_PASSWORD` | PostgreSQL password for Docker Compose | Docker only |

> Never commit `.env` or `.env.local` or expose Twilio credentials in client bundles, logs, or screenshots.

### Twilio Free Trial Restrictions
- **Verified Recipients Only**: On a Twilio Free Trial account, OTP SMS messages can only be sent to numbers verified in Twilio Console (**Verified Caller IDs**, max 5).
- **Graceful Handling**: Unverified recipient errors (`21608` / `21219`) return HTTP `403` (`UNVERIFIED_TRIAL_NUMBER`) without faking OTP delivery or marking the visitor verified.

---

## 9. Operational Workflows & Default Admin Login

- **Visitor Registration (`/public/appointment`)**: Fill visitor details → verify `+91` mobile via Twilio OTP → submit (`PENDING_APPROVAL`).
- **Admin Console (`/login` → `/admin` & `/receptionist`)**:
  - Default bootstrap administrator: `admin` / `Admin@Identiqa2026` (or `DEFAULT_ADMIN_PASSWORD`; change immediately in production).
  - Review pending visitor requests in **Reception Desk**, approve to issue a QR visitor pass, or reject with a mandatory reason.
  - Manage admin accounts, host directory, audit logs, registration QR, and system settings.
- **Visitor Status & Pass Verification (`/public/status`, `/public/verify`)**: Visitors track status with their reference code & lookup token and download/print their Identiqa Visitor Pass.

---

## 10. Testing & Verification

```bash
pnpm test       # Vitest unit & route tests
pnpm ts-check   # TypeScript verification
pnpm lint       # ESLint checks
pnpm build      # Production Next.js webpack build
```

---

## 11. Troubleshooting

- **`Unverified trial number` error on OTP**: Add the visitor's `+91` number under Twilio Console → Phone Numbers → Verified Caller IDs, or upgrade the Twilio account.
- **Database connection refused**: Ensure PostgreSQL container is healthy (`docker compose ps`) and `DATABASE_URL` matches `DB_PASSWORD`.
- **Build errors on Turbopack**: Always use `pnpm build` (`next build --webpack`) since `bcryptjs` requires Webpack mode.

---

## License

This project is licensed under the [MIT License](LICENSE).
