import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { hasPagePermission, parseTokenBasic } from '@/lib/rbac';

const globalRateLimit = new Map<string, { count: number; resetAt: number }>();
const GLOBAL_RATE_LIMIT = 300;
const GLOBAL_WINDOW_MS = 60 * 1000;

function checkGlobalRateLimit(ip: string): boolean {
  const now = Date.now();
  const record = globalRateLimit.get(ip);
  if (!record || now > record.resetAt) {
    globalRateLimit.set(ip, { count: 1, resetAt: now + GLOBAL_WINDOW_MS });
    return true;
  }
  if (record.count >= GLOBAL_RATE_LIMIT) return false;
  record.count++;
  return true;
}

function verifySameOriginForMutation(request: NextRequest): boolean {
  const method = request.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;
  const origin = request.headers.get('origin');
  const host = request.headers.get('x-forwarded-host') || request.headers.get('host');
  if (!origin || !host) return true; // Non-browser clients / same-host curl without Origin
  try {
    const originHost = new URL(origin).host;
    return originHost === host;
  } catch {
    return false;
  }
}

const protectedPaths = [
  '/',
  '/receptionist',
  '/appointment',
  '/my-appointments',
  '/management',
  '/management/visitor-query',
  '/security',
  '/security/scanner',
  '/security/appointments',
  '/security/check-in',
  '/security/check-out',
  '/security/long-term-vehicles',
  '/admin',
  '/admin/users',
  '/admin/visitors',
  '/admin/appointments',
  '/admin/long-term-vehicles',
  '/admin/logs',
  '/admin/audit-logs',
  '/admin/password-policy',
  '/admin/blacklist',
  '/admin/host-contacts',
  '/admin/security',
  '/admin/settings',
  '/admin/qrcode',
];

const publicPaths = [
  '/login',
  '/change-password',
  '/visitor-board',
  '/public',
];

const publicApiPaths = [
  '/api/auth/login',
  '/api/auth/logout',
  '/api/auth/me',
  '/api/auth/password-policy',
  '/api/otp/send',
  '/api/otp/verify',
  '/api/visitors/register',
  '/api/visitors/status',
  '/api/qr-pass/public',
  '/api/qr-pass/public-verify',
  '/api/scan-appointment',
  '/api/settings/public',
  '/api/visitor-board',
  '/api/health',
  '/api/host-contacts',
];

function getDefaultDashboard(role: string): string {
  return role === 'admin' ? '/admin' : '/public/appointment';
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const isStaticAsset =
    pathname.startsWith('/_next/static') ||
    pathname.startsWith('/_next/image') ||
    pathname.includes('/favicon') ||
    /\.(js|css|png|jpg|jpeg|gif|svg|ico|woff|woff2|ttf|eot)$/.test(pathname);

  if (isStaticAsset) {
    return NextResponse.next();
  }

  const clientIp =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip') ||
    'unknown';

  if (!checkGlobalRateLimit(clientIp)) {
    return NextResponse.json({ error: 'Too many requests. Please slow down.' }, { status: 429 });
  }

  if (pathname.startsWith('/api')) {
    if (!verifySameOriginForMutation(request)) {
      return NextResponse.json({ error: 'Invalid request origin (CSRF check failed)' }, { status: 403 });
    }

    const isPublicApi = publicApiPaths.some(
      (path) => pathname === path || pathname.startsWith(`${path}/`)
    );

    if (!isPublicApi) {
      const token = request.cookies.get('auth-token')?.value;
      if (!token) {
        return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
      }
      const userData = parseTokenBasic(token);
      if (!userData) {
        return NextResponse.json({ error: 'Session expired' }, { status: 401 });
      }
    }

    return NextResponse.next();
  }

  if (pathname.startsWith('/_next') || pathname.startsWith('/static') || pathname.includes('.')) {
    return NextResponse.next();
  }

  if (publicPaths.some((path) => pathname === path || pathname.startsWith(`${path}/`))) {
    const token = request.cookies.get('auth-token')?.value;
    if (pathname === '/login' && token) {
      const userData = parseTokenBasic(token);
      if (userData) {
        return NextResponse.redirect(new URL(getDefaultDashboard(userData.role), request.url));
      }
    }
    return NextResponse.next();
  }

  if (protectedPaths.some((path) => pathname === path || pathname.startsWith(`${path}/`))) {
    const token = request.cookies.get('auth-token')?.value;
    if (!token) {
      // Unauthenticated root visitors land on the public visitor portal / login
      if (pathname === '/') {
        return NextResponse.redirect(new URL('/public/appointment', request.url));
      }
      return NextResponse.redirect(new URL('/login', request.url));
    }

    const userData = parseTokenBasic(token);
    if (!userData) {
      return NextResponse.redirect(new URL('/login', request.url));
    }

    if (userData.mustChangePassword && pathname !== '/change-password') {
      return NextResponse.redirect(new URL('/change-password?force=true', request.url));
    }

    if (!hasPagePermission(userData.role, pathname)) {
      return NextResponse.redirect(new URL(getDefaultDashboard(userData.role), request.url));
    }

    return NextResponse.next();
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
