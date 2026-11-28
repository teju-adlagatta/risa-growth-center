import { NextResponse, type NextRequest } from 'next/server';

// Next.js middleware always runs on the Edge runtime, which has no `node:crypto`
// — so this verifies the session cookie with the standard Web Crypto API
// (globalThis.crypto.subtle) instead of lib/auth.ts's Node implementation.
// Both sides sign/verify the same way (HMAC-SHA256 over the same payload
// string with the same secret), so a cookie issued by the Node-runtime login
// route verifies correctly here — this file is intentionally a self-contained
// duplicate of just the verify half of lib/auth.ts's session scheme, not an
// import of it (lib/auth.ts pulls in `crypto`/`@libsql/client`, which don't
// run on the Edge runtime).
const SECRET = process.env.AUTH_SECRET || 'dev-only-insecure-secret-change-me';
const encoder = new TextEncoder();

async function hmacHex(data: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', encoder.encode(SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(data));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function isValidSession(token: string | undefined): Promise<boolean> {
  if (!token) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payloadB64, sig] = parts;
  const expected = await hmacHex(payloadB64);
  if (expected !== sig) return false;
  try {
    const payload = JSON.parse(atob(payloadB64));
    return typeof payload.exp === 'number' && Date.now() <= payload.exp;
  } catch {
    return false;
  }
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname === '/login' || pathname.startsWith('/api/auth/')) {
    return NextResponse.next();
  }

  const token = req.cookies.get('session')?.value;
  const ok = await isValidSession(token);
  if (ok) return NextResponse.next();

  if (pathname.startsWith('/api/')) {
    return NextResponse.json({ error: 'Not authenticated — please sign in.' }, { status: 401 });
  }
  const url = req.nextUrl.clone();
  url.pathname = '/login';
  url.searchParams.set('next', pathname);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)']
};
