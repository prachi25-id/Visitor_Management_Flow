/**
 * Edge-safe RBAC & lightweight token payload helpers (no Node crypto/pg/bcryptjs).
 */

const TOKEN_EXPIRY_MS = 24 * 60 * 60 * 1000;

export function parseTokenBasic(token: string): {
  userId: number;
  username: string;
  name: string;
  role: string;
  mustChangePassword: boolean;
} | null {
  try {
    const lastDotIndex = token.lastIndexOf('.');
    if (lastDotIndex === -1) return null;
    const base64Payload = token.substring(0, lastDotIndex);
    const data = JSON.parse(Buffer.from(base64Payload, 'base64').toString('utf-8'));
    if (Date.now() - data.timestamp > TOKEN_EXPIRY_MS) return null;
    return {
      userId: data.userId,
      username: data.username,
      name: data.name || data.username,
      role: data.role,
      mustChangePassword: data.mustChangePassword || false,
    };
  } catch {
    return null;
  }
}

export function hasPagePermission(role: string, _pagePath: string): boolean {
  return role === 'admin';
}
