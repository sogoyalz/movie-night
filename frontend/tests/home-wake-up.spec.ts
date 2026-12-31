import { createServer, type RequestListener } from 'node:http'
import type { AddressInfo } from 'node:net'
import { test, expect } from '@playwright/test'
import { fetchHomePagePayload, HOME_WAIT_MS } from '../lib/home-payload'

async function withApi(answer: RequestListener, run: (url: string) => Promise<void>) {
  const server = createServer(answer)
  await new Promise<void>(ready => server.listen(0, '127.0.0.1', ready))
  try { await run(`http://127.0.0.1:${(server.address() as AddressInfo).port}`) }
  finally { server.closeAllConnections(); server.close() }
}

test('a sleeping, stalled or failing API cannot hold up the homepage', async () => {
  expect(HOME_WAIT_MS).toBeLessThanOrEqual(5_000)
  const answers: RequestListener[] = [
    () => { /* Accepts the request and never answers. */ },
    (_request, response) => { response.writeHead(200, { 'Content-Type': 'application/json' }); response.write('{"trending":[') },
    (_request, response) => { response.writeHead(503); response.end('{}') },
  ]
  for (const answer of answers) await withApi(answer, async url => {
    const started = Date.now()
    expect(await fetchHomePagePayload(url, 200)).toBeNull()
    expect(Date.now() - started).toBeLessThan(2_000)
  })
})

test('an awake API still supplies the homepage', async () => {
  await withApi((_request, response) => { response.writeHead(200, { 'Content-Type': 'application/json' }); response.end('{"trending":[]}') }, async url => {
    expect(await fetchHomePagePayload(url)).toEqual({ trending: [] })
  })
})
