import type { NextRequest } from 'next/server';
import { auth0 } from './lib/auth0';

export async function proxy(request: NextRequest) {
  return await auth0.middleware(request);
}

export default proxy;

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico, icon.png, apple-icon.png, logo images
     */
    '/((?!_next/static|_next/image|static-transcriber/|favicon.ico|icon.*\\.png|apple-icon.*\\.png|logo.*\\.(?:jpg|png)).*)',
  ],
};
