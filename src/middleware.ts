import { NextResponse, type NextRequest } from 'next/server';

const ACCESS_TOKEN_COOKIE = 'gh_access_token';

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname === '/ops/login' || pathname.startsWith('/ops/login/')) {
    return NextResponse.next();
  }

  if (pathname === '/ops' || pathname.startsWith('/ops/')) {
    const token = request.cookies.get(ACCESS_TOKEN_COOKIE)?.value;
    if (!token) {
      const loginUrl = new URL('/ops/login', request.url);
      loginUrl.searchParams.set('next', pathname);
      return NextResponse.redirect(loginUrl);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/ops', '/ops/:path*'],
};
