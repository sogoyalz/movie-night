import { NextRequest, NextResponse } from 'next/server'
import { unstable_cache } from 'next/cache'
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto'
import { isIP } from 'node:net'
import { CATALOG_HEADERS, FRESH_SECONDS, isPublicCatalog, isStorable } from '@/lib/catalog-cache'
import { readRequestBody, UploadError } from '@/lib/proxy-body'

const BACKEND_BASE_URL =
  process.env.API_BASE_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  'http://127.0.0.1:8000'

async function proxy(request: NextRequest, params: { path: string[] }) {
  const search = request.nextUrl.searchParams.toString()
  if (params.path.some(part => part === '.' || part === '..' || part.includes('/') || part.includes(String.fromCharCode(92)) || Array.from(part).some(char => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127))) {
    return NextResponse.json({ detail: 'Invalid API path' }, { status: 400, headers: { 'Cache-Control': 'private, no-store' } })
  }
  const path = params.path.map(part => encodeURIComponent(part)).join('/')
  const url = `${BACKEND_BASE_URL}/api/${path}${search ? `?${search}` : ''}`

  const identity = browserIdentity(request)
  const peerHeader = process.env.TRUSTED_CLIENT_IP_HEADER
  const peer = peerHeader ? request.headers.get(peerHeader) || '' : ''
  const secret = process.env.PROXY_SHARED_SECRET
  const signedPeer = secret && isIP(peer) ? `${peer}.${createHmac('sha256', secret).update(`peer:${peer}`).digest('hex')}` : null
  const addressing = { ...(identity ? { 'x-movie-client': identity } : {}), ...(signedPeer ? { 'x-movie-peer': signedPeer } : {}) }
  if (request.method === 'GET' && !request.headers.has('authorization') && isPublicCatalog(params.path.join('/'))) {
    return catalog(url, addressing, isStorable(params.path.join('/'), request.nextUrl.searchParams))
  }
  const init: RequestInit = {
    method: request.method,
    headers: { ..._forwardHeaders(request), ...addressing },
  }

  init.cache = 'no-store'
  init.signal = AbortSignal.any([request.signal, AbortSignal.timeout(30_000)])

  try {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      init.body = await readRequestBody(request.body, request.signal)
    }
    const response = await fetch(url, init)
    const contentType = response.headers.get('content-type') || 'application/json'
    const body = await response.text()
    const outgoing = new NextResponse(body, {
      status: response.status,
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'private, no-store',
      },
    })
    for (const header of ['retry-after', 'x-request-id', 'content-disposition']) {
      const value = response.headers.get(header)
      if (value) outgoing.headers.set(header, value)
    }
    if (identity) outgoing.cookies.set('movie-client', identity, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/' })
    for (const cookie of response.headers.getSetCookie()) outgoing.headers.append('Set-Cookie', cookie)
    return outgoing
  } catch (error) {
    if (error instanceof UploadError) return NextResponse.json({ detail: error.message }, { status: error.status, headers: { 'Cache-Control': 'private, no-store' } })
    return NextResponse.json(
      { detail: 'Backend API is unavailable' },
      { status: 502 },
    )
  }
}

class CatalogError extends Error {
  constructor(readonly status: number, readonly body: string, readonly retryAfter: string | null) { super(`Film library answered ${status}`) }
}

/** Film-library answers are the same for everyone: no cookies go in, none come out, and only successes are kept. */
async function catalog(url: string, addressing: Record<string, string>, storable: boolean) {
  const load = async () => {
    const response = await fetch(url, { headers: { accept: 'application/json', ...addressing }, cache: 'no-store', signal: AbortSignal.timeout(30_000) })
    const body = await response.text()
    if (response.status !== 200) throw new CatalogError(response.status, body, response.headers.get('retry-after'))
    return body
  }
  try {
    // A development server should always show the current database.
    const stored = storable && process.env.NODE_ENV === 'production'
    const body = await (stored ? unstable_cache(load, ['catalog', url], { revalidate: FRESH_SECONDS })() : load())
    return new NextResponse(body, { headers: { 'Content-Type': 'application/json', ...CATALOG_HEADERS } })
  } catch (error) {
    const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store' }
    if (error instanceof CatalogError) return new NextResponse(error.body, { status: error.status, headers: { ...headers, ...(error.retryAfter ? { 'Retry-After': error.retryAfter } : {}) } })
    return NextResponse.json({ detail: 'Backend API is unavailable' }, { status: 502, headers })
  }
}

function _forwardHeaders(request: NextRequest): Record<string, string> {
  const headers: Record<string, string> = {}
  const contentType = request.headers.get('content-type')
  if (contentType) {
    headers['Content-Type'] = contentType
  }
  for (const key of ['accept', 'authorization', 'cookie', 'x-admin-key', 'x-request-id', 'origin', 'x-csrf-token', 'user-agent']) {
    const value = request.headers.get(key)
    if (value) {
      headers[key] = value
    }
  }
  return headers
}

export async function GET(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  return proxy(request, await context.params)
}

export async function POST(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  return proxy(request, await context.params)
}

export async function PUT(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  return proxy(request, await context.params)
}

export async function PATCH(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  return proxy(request, await context.params)
}

export async function DELETE(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  return proxy(request, await context.params)
}


function browserIdentity(request: NextRequest): string | null {
  const secret = process.env.PROXY_SHARED_SECRET
  if (!secret) return null
  const sign = (value: string) => createHmac('sha256', secret).update(value).digest('hex')
  const existing = request.cookies.get('movie-client')?.value || ''
  const match = /^([0-9a-fA-F-]{36})\.([0-9a-f]{64})$/.exec(existing)
  if (match) {
    const [, id, signature] = match
    if (timingSafeEqual(Buffer.from(signature, 'hex'), Buffer.from(sign(id), 'hex'))) return existing
  }
  const next = randomUUID()
  return `${next}.${sign(next)}`
}
