import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

/**
 * بيولّد nonce جديد لكل طلب ويحطه في الـ CSP، فمفيش داعي لـ 'unsafe-inline' في السكريبتات.
 * وكمان بيمنع أي طلب على http:// — الموقع بيشتغل على HTTPS بس، والطلب العادي بيتحوّل قبل ما أي حاجة تتبعت.
 */
export function proxy(request: NextRequest) {
  // cf-visitor هو اللي Cloudflare بيحطه ويقول فيه scheme الحقيقي؛ x-forwarded-proto احتياطي
  const visitor = request.headers.get('cf-visitor') || ''
  const forwardedProto = (request.headers.get('x-forwarded-proto') || '').split(',')[0].trim()
  const scheme = /"scheme"\s*:\s*"http"/i.test(visitor) ? 'http' : forwardedProto || request.nextUrl.protocol.replace(':', '')
  if (scheme === 'http') {
    const secure = request.nextUrl.clone()
    secure.protocol = 'https:'
    secure.port = ''
    return NextResponse.redirect(secure, 308)
  }

  const nonce = Buffer.from(crypto.randomUUID()).toString('base64')
  const dev = process.env.NODE_ENV !== 'production'
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}'${dev ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "upgrade-insecure-requests",
  ].join('; ')

  const requestHeaders = new Headers(request.headers)
  requestHeaders.set('x-nonce', nonce)
  requestHeaders.set('Content-Security-Policy', csp)
  const response = NextResponse.next({ request: { headers: requestHeaders } })
  response.headers.set('Content-Security-Policy', csp)
  return response
}

export const config = {
  // كل المسارات — بما فيها /api — عشان تحويل http->https يغطيها كلها
  matcher: ['/((?!_next/static|_next/image|icon.svg).*)'],
}
