import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';

export const dynamic = 'force-dynamic';

function isLocalhostUrl(urlStr: string): boolean {
  try {
    const u = new URL(urlStr);
    return u.hostname === 'localhost' || u.hostname === '127.0.0.1' || u.hostname === '::1';
  } catch {
    return false;
  }
}

async function fetchCloudflareTunnelUrl(): Promise<string | null> {
  const metricsEndpoints = ['http://tunnel:2000/quicktunnel', 'http://127.0.0.1:2000/quicktunnel'];
  for (const endpoint of metricsEndpoints) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 1500);
      const res = await fetch(endpoint, { signal: controller.signal, cache: 'no-store' });
      clearTimeout(timer);
      if (res.ok) {
        const data = (await res.json()) as { hostname?: string };
        if (typeof data?.hostname === 'string' && data.hostname.trim()) {
          return `https://${data.hostname.trim()}/public/appointment`;
        }
      }
    } catch {
      // Try next endpoint / fallback
    }
  }
  return null;
}

export async function GET(request: NextRequest) {
  const authResult = requireAuth(request, ['admin']);
  if (authResult instanceof NextResponse) return authResult;

  const configuredBase = process.env.APP_BASE_URL?.trim()?.replace(/\/+$/, '');
  const configuredUrl =
    configuredBase && !isLocalhostUrl(configuredBase)
      ? `${configuredBase}/public/appointment`
      : null;

  const tunnelUrl = await fetchCloudflareTunnelUrl();

  const reqHost = request.headers.get('x-forwarded-host') || request.headers.get('host');
  const reqProto =
    request.headers.get('x-forwarded-proto') ||
    (reqHost &&
    (reqHost.startsWith('localhost') || reqHost.startsWith('127.') || /^\d+\.\d+\.\d+\.\d+/.test(reqHost))
      ? 'http'
      : 'https');
  const originUrl = reqHost ? `${reqProto}://${reqHost}/public/appointment` : 'http://localhost:4000/public/appointment';

  const registrationUrl = configuredUrl || tunnelUrl || originUrl;
  const source = configuredUrl ? 'configured' : tunnelUrl ? 'tunnel' : 'origin';

  return NextResponse.json({
    registrationUrl,
    configuredUrl,
    tunnelUrl,
    source,
    isLocalhost: isLocalhostUrl(registrationUrl),
  });
}
