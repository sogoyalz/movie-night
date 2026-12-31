import { NextResponse, type NextRequest } from 'next/server'

const DEVELOPMENT = process.env.NODE_ENV === 'development'

/** Only scripts carrying this request's one-time value may run, so injected markup stays inert.
 *  Styles stay open to inline rules because colours are set per film. */
function contentPolicy(nonce: string) {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${DEVELOPMENT ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://image.tmdb.org https://images.unsplash.com https://upload.wikimedia.org https://thumb.wikimedia.org",
    "font-src 'self'",
    `connect-src 'self'${DEVELOPMENT ? ' ws:' : ''}`,
    'frame-src https://www.youtube-nocookie.com',
    "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'",
  ].join('; ')
}

export function proxy(request: NextRequest) {
  const policy = contentPolicy(Buffer.from(crypto.randomUUID()).toString('base64'))
  const headers = new Headers(request.headers)
  headers.set('Content-Security-Policy', policy)
  const response = NextResponse.next({ request: { headers } })
  response.headers.set('Content-Security-Policy', policy)
  return response
}

export const config = {
  matcher: [{
    source: '/((?!api/|cast-photos/|_next/static|_next/image|fonts/|\\.well-known/|favicon.ico).*)',
    missing: [{ type: 'header', key: 'next-router-prefetch' }, { type: 'header', key: 'purpose', value: 'prefetch' }],
  }],
}
