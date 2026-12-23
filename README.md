# Identiqa Visitor Management System

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Office Visitor Management System for **Identiqa Technologies** with Twilio Verify SMS OTP, approval-gated visitor passes, QR generation, and an executive Admin Console.

---

## Workflow Overview

1. **Visitor Registration (`/public/appointment`)**: Visitors enter their visit details and verify their Indian mobile number (`+91XXXXXXXXXX`) via Twilio Verify SMS OTP before submitting.
2. **Approval Gate (`/receptionist`)**: New registrations remain in `PENDING_APPROVAL` until approved or rejected (with reason) by the administrator in Reception Desk.
3. **QR Visitor Pass (`/public/status`, `/public/verify`)**: Approved visitors receive a unique QR visitor pass (SHA-256 token hash + AES-256-GCM ciphertext) that displays visit details and downloads as a branded pass card.
4. **Admin Console (`/login` → `/admin`)**: Analytics KPIs and charts, Reception Desk, Visitor History, User Management, Host Directory, Registration QR, Audit Logs (IST), and Settings.

---

## Tech Stack

- **Frontend / Backend**: Next.js 16 (App Router, Webpack) · React 19 · TypeScript 5
- **Database**: PostgreSQL 16 · Drizzle ORM · `drizzle-kit`
- **UI**: Tailwind CSS v4 · shadcn/ui · Recharts
- **OTP & QR**: Twilio Node.js SDK (Verify v2) · `qrcode` · `jsqr`
- **Testing**: Vitest · ESLint

---

## Ubuntu VM Docker Deployment

```bash
# 1. Install Git and Docker Engine + Compose plugin on Ubuntu
sudo apt-get update
sudo apt-get install -y git ca-certificates curl openssl
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER
newgrp docker

# 2. Clone repository
git clone https://github.com/prachi25-id/Visitor_Management_Flow.git
cd Visitor_Management_Flow

# 3. Create .env from template
cp .env.example .env
chmod 600 .env
```

Edit `.env` and set your secrets (`openssl rand -hex 32` for `TOKEN_SECRET`):

```env
DATABASE_URL=postgresql://postgres:STRONG_DB_PASSWORD@db:5432/visitor_management
TOKEN_SECRET=<64-char-random-hex>
NODE_ENV=production
APP_BASE_URL=https://your-domain.com

OTP_PROVIDER=twilio
TWILIO_ACCOUNT_SID=ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
TWILIO_AUTH_TOKEN=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
TWILIO_VERIFY_SERVICE_SID=VAxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx

QR_PASS_EXPIRY_HOURS=12
DB_PASSWORD=STRONG_DB_PASSWORD
```

Build and start containers:

```bash
docker compose up -d --build
curl http://localhost:4000/api/health
```

Expected health response: `{"status":"ok","timestamp":"...","db":"connected"}`.

- **Firewall**: `sudo ufw allow 4000/tcp` (or proxy `443` via Nginx/Certbot to `http://127.0.0.1:4000`).
- **Update safely**: `git pull origin main && docker compose up -d --build` (never run `docker compose down -v`, as `-v` deletes `postgres_data`).

---

## Local Development

```bash
corepack enable
pnpm install --frozen-lockfile
cp .env.example .env.local   # Configure local PostgreSQL & Twilio keys
pnpm db:push
pnpm dev                     # Starts on http://localhost:3001
```

---

## Environment Variables

| Variable | Purpose | Required |
|---|---|---|
| `DATABASE_URL` | PostgreSQL connection URI | Yes |
| `TOKEN_SECRET` | Random secret for HMAC sessions & token encryption | Yes |
| `NODE_ENV` | `development` or `production` | Yes |
| `APP_BASE_URL` | Public URL used for links and Registration QR | Recommended |
| `OTP_PROVIDER` | Active OTP provider (`twilio`) | Yes |
| `TWILIO_ACCOUNT_SID` | Twilio Account SID | Yes |
| `TWILIO_AUTH_TOKEN` | Twilio Auth Token (keep server-side only) | Yes |
| `TWILIO_VERIFY_SERVICE_SID` | Twilio Verify Service SID | Yes |
| `QR_PASS_EXPIRY_HOURS` | Default QR pass validity in hours (`12`) | Optional |
| `DB_PASSWORD` | PostgreSQL password used by Docker Compose | Docker only |

> Never commit `.env` or `.env.local` or expose Twilio credentials in frontend code, logs, or API responses. On a Twilio free trial, OTP SMS can only be sent to verified numbers in Twilio Console (`Verified Caller IDs`).

---

## Default Admin Login & Verification Commands

- **Admin Sign In (`/login`)**: `admin` / `Admin@Identiqa2026` (or `DEFAULT_ADMIN_PASSWORD`; change immediately after first login).

```bash
pnpm test       # Run Vitest unit & route tests
pnpm ts-check   # TypeScript typecheck
pnpm lint       # ESLint
pnpm build      # Production Next.js webpack build
```

---

## License

Licensed under the [MIT License](LICENSE).
