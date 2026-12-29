// Ported from test/e2e/routing-server/http/docs-http-contract/docs-http-contract.test.ts
import { createHash, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { createServer, request as httpRequest, type Server, type ServerResponse } from 'node:http'
import { request as httpsRequest } from 'node:https'
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { expectGate, forceGate } from '../../../../../support/gate.ts'
import { createNextApp } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'

const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'

// Public contracts: route.mdx (request bodies/streams), loading.mdx (streamed
// statuses), API Routes (bodyParser), headers.mdx (immutable assets) and
// public-folder.mdx (default public-file caching).
test.describe('documented HTTP contracts', () => {
  const env: Record<string, string> = {}
  const next = createNextApp({
    source: 'test/e2e/routing-server/http/docs-http-contract/docs-http-contract.test.ts',
    setup: { env, skipStart: true },
  })
  const render$ = async (path: string) => cheerio.load(await (await fetch(next.url + path)).text())

  let control: Server | undefined
  const waiting = new Map<string, ServerResponse>()
  const released = new Set<string>()
  const completed = new Set<string>()

  function release(id: string) {
    released.add(id)
    waiting.get(id)?.end('released')
    waiting.delete(id)
  }

  test.beforeAll(async () => {
    if (!isNextDeploy) {
      control = createServer((request, response) => {
        if (request.url!.startsWith('/completed/')) {
          completed.add(decodeURIComponent(request.url!.slice('/completed/'.length)))
          response.end('completed')
          return
        }
        const id = decodeURIComponent(request.url!.slice(1))
        if (released.has(id)) response.end('released')
        else waiting.set(id, response)
      })
      control.listen(0, '127.0.0.1')
      await once(control, 'listening')
      const address = control.address()
      if (!address || typeof address === 'string') throw new Error('No control port')
      env.ROUTING_TEST_CONTROL_ORIGIN = 'http://127.0.0.1:' + address.port
    }
    await next.start()
    await next.call('start')
  })

  test.afterAll(async () => {
    await next.stop()
    for (const id of waiting.keys()) release(id)
    if (control) {
      const closed = once(control, 'close')
      control.close()
      control.closeAllConnections()
      await closed
    }
  })

  test('preserves binary response bytes, status and headers', async () => {
    const bytes = new Uint8Array([0, 255, 128, 13, 10, 0, 42])
    const response = await fetch(next.url + '/echo', {
      method: 'POST',
      headers: { 'content-type': 'application/octet-stream' },
      body: bytes,
    })
    expect(response.status).toBe(201)
    expect(response.headers.get('content-type')).toBe('application/octet-stream')
    expect(response.headers.get('x-received-bytes')).toBe(String(bytes.length))
    expect(Array.from(new Uint8Array(await response.arrayBuffer()))).toEqual(Array.from(bytes))
  })

  test('reads multipart repeated fields and uploaded bytes', async () => {
    const form = new FormData()
    form.append('value', 'first')
    form.append('value', 'second')
    form.append(
      'file',
      new Blob([new Uint8Array([0, 255, 65])], {
        type: 'application/octet-stream',
      }),
      'contract.bin'
    )
    const response = await fetch(next.url + '/echo', { method: 'POST', body: form })
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      values: ['first', 'second'],
      file: {
        name: 'contract.bin',
        type: 'application/octet-stream',
        bytes: [0, 255, 65],
      },
    })
  })

  test('sends independent cookies that a browser returns to the destination', async ({
    browser,
  }) => {
    const response = await fetch(next.url + '/cookies/set')
    expect(response.headers.getSetCookie()).toEqual([
      'first=one; Path=/; HttpOnly',
      'second=two; Path=/; HttpOnly',
    ])
    await openPage(browser, next, '/')
    await browser.locator('button').first().click()
    await browser.locator('output').first().waitFor({ timeout: 5_000 })
    await expect(async () => {
      expect(JSON.parse((await browser.locator('output').first().textContent())!)).toEqual({
        first: 'one',
        second: 'two',
      })
    }).toPass({ timeout: 3_000 })
  })

  test('honors poweredByHeader:false', async () => {
    expect((await fetch(next.url + '/')).headers.get('x-powered-by')).toBeNull()
  })

  // The default parser limit is documented in bytes. Avoid JSON envelope
  // overhead so the below/at/above cases target the exact request-body limit.
  for (const [path, limit] of [
    ['/api/body', 1024 * 1024],
    ['/api/body-configured', 2 * 1024],
  ] as const) {
    test.each([limit - 1, limit])('accepts %i bytes at ' + path, async (bytes) => {
      const response = await fetch(next.url + path, {
        method: 'POST',
        headers: { 'content-type': 'text/plain' },
        body: 'x'.repeat(bytes),
      })
      expect(response.status).toBe(200)
      expect(await response.json()).toEqual({ bytes })
    })

    test('rejects a body over the parser limit at ' + path, async () => {
      let status: number
      if (isNextDeploy) {
        // A hosting proxy can buffer requests before forwarding them.
        status = (
          await fetch(next.url + path, {
            method: 'POST',
            headers: { 'content-type': 'text/plain' },
            body: 'x'.repeat(limit + 1),
          })
        ).status
      } else {
        // Chunked framing makes the parser observe the actual over-limit
        // bytes before rejecting. Sending a known Content-Length can reject
        // before upload and race the client's remaining writes with EPIPE.
        status = await new Promise<number>((resolve, reject) => {
          const url = new URL(path, next.url)
          const request = (url.protocol === 'https:' ? httpsRequest : httpRequest)(
            url,
            {
              method: 'POST',
              headers: {
                'content-type': 'text/plain',
                'transfer-encoding': 'chunked',
              },
            },
            (response) => {
              response.resume()
              response.once('end', () => {
                resolve(response.statusCode!)
                request.destroy()
              })
              response.once('error', reject)
            }
          )
          request.on('error', reject)
          request.setTimeout(10000, () =>
            request.destroy(new Error('Body-limit response timed out'))
          )
          request.end('x'.repeat(limit + 1))
        })
      }
      // The configured limit is documented; 413 also preserves the existing
      // Pages API compatibility expectation from api-support's skipped case.
      expect(status).toBe(413)
    })
  }

  test('bodyParser:false preserves a stream larger than the default limit', async () => {
    const body = 'raw-λ'.repeat(250000)
    const response = await fetch(next.url + '/api/body-raw', {
      method: 'POST',
      headers: { 'content-type': 'text/plain' },
      body,
    })
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      bytes: Buffer.byteLength(body),
      hash: createHash('sha256').update(body).digest('hex'),
    })
  })

  test('gives public files the documented default cache policy', async () => {
    const response = await fetch(next.url + '/contract.txt')
    expect(response.status).toBe(200)
    expect(await response.text()).toBe('Public routing contract asset.\n')
    // A deployment may additionally require caches to revalidate stale assets.
    const directives = response.headers
      .get('cache-control')!
      .split(/\s*,\s*/)
      .filter((directive) => directive !== 'must-revalidate')
      .sort()
    expect(directives).toEqual(['max-age=0', 'public'])
  })

  // TODO: `next start` serves hashed `_next/static` assets with the
  // Cache-Control that next.config headers() sets (`private, max-age=17`
  // here). The docs say these assets always get `public, max-age=31536000,
  // immutable`, which can't be overridden or set in next.config.js:
  // https://nextjs.org/docs/app/api-reference/config/next-config-js/headers#cache-control
  // Development bundles are intentionally mutable.
  test(
    'immutable hashed assets override configured cache headers',
    { skip: forceGate('!dev'), fail: expectGate('!start') },
    async () => {
      const $ = await render$('/')
      const assets = $('script[src]')
        .toArray()
        .map((element) => $(element).attr('src')!)
        .filter((src) => src.includes('/_next/static/'))
      expect(assets.length).toBeGreaterThan(0)
      for (const asset of assets) {
        const response = await fetch(next.url + asset)
        expect(response.status).toBe(200)
        // Deployments may omit the spaces between directives.
        const cacheControl = response.headers
          .get('cache-control')
          ?.split(',')
          .map((directive) => directive.trim())
          .join(', ')
        expect({ asset, cacheControl }).toEqual({
          asset,
          cacheControl: 'public, max-age=31536000, immutable',
        })
      }
    }
  )

  for (const [name, status] of [
    ['not-found', 404],
    ['redirect', 307],
    ['permanent-redirect', 308],
    ['unauthorized', 401],
    ['forbidden', 403],
  ] as const) {
    test('returns ' + status + ' before the shell for ' + name, async ({ browser }) => {
      const response = await fetch(next.url + '/status/' + name, {
        redirect: 'manual',
      })
      expect(response.status).toBe(status)
      if (name.includes('redirect')) {
        expect(new URL(response.headers.get('location')!, next.url).pathname).toBe('/destination')
      } else {
        const html = await response.text()
        expect(html).toContain('Contract ' + name.replace('-', ' '))
        expect(cheerio.load(html)('meta[name="robots"]').attr('content')).toContain('noindex')
        await openPage(browser, next, '/status/' + name)
        await expect(browser.locator('#' + name)).toHaveText('Contract ' + name.replace('-', ' '))
      }
    })
  }

  // Controlled release requires an upstream on the test process's loopback
  // interface; a deployment cannot reach it. Non-controlled payload/status
  // assertions above still run in deploy mode.
  test.describe(
    'responses held at an explicit release barrier',
    { skip: forceGate('!deploy') },
    () => {
      test('Proxy waitUntil finishes controlled background work after the response', async () => {
        const id = randomUUID()
        try {
          const response = await fetch(next.url + '/background-work?id=' + id, {
            signal: AbortSignal.timeout(15000),
          })
          expect(response.status).toBe(200)
          expect(await response.text()).toBe('response finished\n')
          await expect.poll(() => waiting.has(id), { timeout: 3_000 }).toBe(true)
          expect(released.has(id)).toBe(false)
          expect(completed.has(id)).toBe(false)
          release(id)
          await expect.poll(() => completed.has(id), { timeout: 3_000 }).toBe(true)
        } finally {
          release(id)
        }
      })

      async function readThrough(reader: ReadableStreamDefaultReader<Uint8Array>, marker: string) {
        let text = ''
        const decoder = new TextDecoder()
        while (!text.includes(marker)) {
          const chunk = await reader.read()
          expect(chunk.done).toBe(false)
          text += decoder.decode(chunk.value, { stream: true })
        }
        return text
      }

      async function finish(reader: ReadableStreamDefaultReader<Uint8Array>) {
        let text = ''
        const decoder = new TextDecoder()
        for (;;) {
          const chunk = await reader.read()
          if (chunk.done) return text + decoder.decode()
          text += decoder.decode(chunk.value, { stream: true })
        }
      }

      for (const path of ['/stream', '/api/stream']) {
        test('delivers early bytes before release at ' + path, async () => {
          const id = randomUUID()
          let reader: ReadableStreamDefaultReader<Uint8Array> | undefined
          try {
            const response = await fetch(next.url + path + '?id=' + id, {
              signal: AbortSignal.timeout(15000),
            })
            expect(response.status).toBe(200)
            reader = response.body!.getReader()
            const first = await readThrough(reader, 'first\n')
            expect(first).toBe('first\n')
            expect(released.has(id)).toBe(false)
            await expect.poll(() => waiting.has(id), { timeout: 3_000 }).toBe(true)
            release(id)
            expect(first + (await finish(reader))).toBe('first\nlast\n')
          } finally {
            release(id)
            await reader?.cancel()
          }
        })
      }

      for (const name of [
        'not-found',
        'redirect',
        'permanent-redirect',
        'unauthorized',
        'forbidden',
      ]) {
        test('preserves 200 after the shell for ' + name, async ({ browser }) => {
          const id = randomUUID()
          let reader: ReadableStreamDefaultReader<Uint8Array> | undefined
          try {
            const response = await fetch(next.url + '/streamed-status/' + name + '?id=' + id, {
              redirect: 'manual',
              signal: AbortSignal.timeout(15000),
            })
            expect(response.status).toBe(200)
            expect(response.headers.get('location')).toBeNull()
            reader = response.body!.getReader()
            const first = await readThrough(reader, 'id="pending-shell"')
            await expect.poll(() => waiting.has(id), { timeout: 3_000 }).toBe(true)
            expect(released.has(id)).toBe(false)
            release(id)
            const html = first + (await finish(reader))
            const $ = cheerio.load(html)
            if (name.includes('redirect')) {
              expect($('meta[http-equiv="refresh"]').attr('content')).toContain('/destination')
            } else {
              // React can deliver a fallback through its streamed instructions,
              // so check the public browser result rather than parsing an inert
              // response as if all of its UI were ordinary HTML elements.
              expect(html).toContain('Contract ' + name.replace('-', ' '))
              const browserId = randomUUID()
              release(browserId)
              await openPage(browser, next, '/streamed-status/' + name + '?id=' + browserId)
              await expect(browser.locator('#' + name)).toHaveText(
                'Contract ' + name.replace('-', ' ')
              )
              expect($('meta[name="robots"]').attr('content')).toContain('noindex')
            }
          } finally {
            release(id)
            await reader?.cancel()
          }
        })
      }
    }
  )
})
