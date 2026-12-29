// Ported from test/e2e/routing-server/router/docs-router-contract/docs-router-contract.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { expectGate } from '../../../../../support/gate.ts'
import { createNextApp } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'

// Public contracts: proxy.mdx#execution-order, rewrites.mdx#rewrites,
// headers.mdx#header-overriding-behavior, and redirects.mdx.
test.describe('documented routing phases', () => {
  const next = createNextApp({
    source: 'test/e2e/routing-server/router/docs-router-contract/docs-router-contract.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const render$ = async (path: string) => cheerio.load(await (await fetch(next.url + path)).text())

  test('terminates a config redirect before Proxy', async () => {
    const response = await fetch(next.url + '/order/redirect?original=preserved', {
      redirect: 'manual',
    })
    expect(response.status).toBe(307)
    // Phase ordering does not specify whether a terminal config redirect
    // retains configured response headers. Eligible page/public responses
    // assert those headers independently below.
    expect(response.headers.get('x-contract-proxy')).toBeNull()
    const location = new URL(response.headers.get('location')!, next.url)
    expect(location.pathname).toBe('/api/echo')
    expect(location.searchParams.get('stage')).toBe('config-redirect')
    expect(location.searchParams.get('original')).toBe('preserved')
  })

  test('terminates a direct Proxy response before beforeFiles and filesystem routes', async () => {
    const response = await fetch(next.url + '/order/proxy')
    expect(response.status).toBe(202)
    expect(response.headers.get('x-contract-phase')).toBe('config-headers')
    expect(response.headers.get('x-contract-proxy')).toBe('ran')
    expect(await response.json()).toEqual({ destination: 'proxy' })
  })

  test('continues all beforeFiles rules even when an intermediate page exists', async () => {
    const response = await fetch(next.url + '/order/before-files')
    expect(response.status).toBe(200)
    expect(response.headers.get('x-contract-proxy')).toBe('ran')
    expect(await response.json()).toMatchObject({
      destination: 'echo',
      proxy: 'ran',
      query: { stage: 'before-files-final' },
    })
  })

  test('selects an existing filesystem page before afterFiles rewrites', async () => {
    const $ = await render$('/order/filesystem')
    expect($('#destination').text()).toBe('filesystem')
    expect($('#proxy').text()).toBe('ran')
  })

  test('applies afterFiles before a matching dynamic page', async () => {
    const response = await fetch(next.url + '/order/after-files')
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({
      destination: 'echo',
      query: { stage: 'after-files' },
    })
  })

  test('stops afterFiles at the first rewrite that resolves to an existing page', async () => {
    const $ = await render$('/order/after-stop')
    expect($('#destination').text()).toBe('filesystem')
  })

  test('selects a dynamic page before fallback rewrites', async () => {
    const $ = await render$('/order/dynamic')
    expect($('#destination').text()).toBe('dynamic')
    expect(JSON.parse($('#params').text())).toEqual({ slug: 'dynamic' })
  })

  test('uses fallback only after filesystem and dynamic matches fail', async () => {
    const response = await fetch(next.url + '/order/unknown/deep')
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({
      destination: 'echo',
      query: { stage: 'fallback', path: ['unknown', 'deep'] },
    })
  })

  test('returns 404 when no route or fallback matches', async () => {
    const response = await fetch(next.url + '/unmatched/deep/route')
    expect(response.status).toBe(404)
    expect(response.headers.get('x-contract-phase')).toBe('config-headers')
    expect(response.headers.get('x-contract-proxy')).toBe('ran')
  })

  for (const path of ['/headers/page', '/headers/public.txt']) {
    test(`lets the last matching header rule win on ${path}`, async () => {
      const response = await fetch(next.url + path)
      expect(response.status).toBe(200)
      expect(response.headers.get('x-contract-overwrite')).toBe('last')
      expect(response.headers.get('x-contract-phase')).toBe('config-headers')
      expect(await response.text()).toContain('header destination')
    })
  }

  test('matches configured headers against the original URL before Proxy and rewrites', async () => {
    const rewritten = await fetch(next.url + '/header-order/source')
    expect(rewritten.status).toBe(200)
    expect(rewritten.headers.get('x-contract-header-source')).toBe('original')
    expect(rewritten.headers.get('x-contract-header-destination')).toBeNull()
    expect(rewritten.headers.get('x-contract-proxy')).toBe('ran')
    expect(await rewritten.json()).toMatchObject({
      destination: 'echo',
      proxy: 'ran',
      query: { stage: 'header-order' },
    })

    const direct = await fetch(next.url + '/api/echo')
    expect(direct.status).toBe(200)
    expect(direct.headers.get('x-contract-header-destination')).toBe('destination')
    expect(direct.headers.get('x-contract-header-source')).toBeNull()
  })

  for (const [kind, status] of [
    ['temporary', 307],
    ['permanent', 308],
  ] as const) {
    for (const method of ['POST', 'PUT', 'PATCH']) {
      test(`preserves ${method} and its body through the ${status} redirect`, async () => {
        const path = `/preserve/${kind}/captured?original=preserved`
        const body = `${method}: literal payload & unicode \u2713`
        const init = {
          method,
          body,
          headers: { 'content-type': 'text/plain' },
        }
        const redirect = await fetch(next.url + path, { ...init, redirect: 'manual' })
        expect(redirect.status).toBe(status)
        const location = new URL(redirect.headers.get('location')!, next.url)
        expect(location.pathname).toBe('/api/echo')
        expect(location.searchParams.get('slug')).toBe('captured')
        expect(location.searchParams.get('original')).toBe('preserved')
        // Send the follow-up request a client makes for this status, rather
        // than relying on fetch's redirect handling: Node.js 20's fetch fails
        // to resend this body when following a deployment's redirect.
        const response = await fetch(next.url + location.pathname + location.search, init)
        expect(response.status).toBe(200)
        expect(await response.json()).toMatchObject({
          destination: 'echo',
          method,
          body,
          query: { slug: 'captured', original: 'preserved' },
        })
      })
    }
  }

  for (const mode of ['true', 'blocking']) {
    test(`does not run fallback rewrites for getStaticPaths fallback:${mode}`, async () => {
      // Bots wait for fallback:true generation, so the response contains final HTML.
      const response = await fetch(next.url + `/generated-${mode}/unlisted`, {
        headers: { 'user-agent': 'Googlebot' },
      })
      expect(response.status).toBe(200)
      expect(await response.text()).toContain(`generated-${mode}:`)
      const data = await fetch(
        next.url + `/_next/data/${await next.get('buildId')}/generated-${mode}/unlisted.json`
      )
      expect(data.status).toBe(200)
      expect(await data.json()).toMatchObject({
        pageProps: { slug: 'unlisted' },
      })
    })
  }

  test('protects a page and its data route despite excluding _next/data in a negative matcher', async () => {
    const paths = ['/protected', `/_next/data/${await next.get('buildId')}/protected.json`]
    for (const path of paths) {
      const response = await fetch(next.url + path)
      expect(response.status).toBe(401)
      expect(response.headers.get('x-contract-proxy')).toBe('denied')
      expect(await response.json()).toEqual({ destination: 'proxy-denied' })
    }
    const page = await fetch(next.url + '/protected', {
      headers: { 'x-contract-authorized': 'yes' },
    })
    expect(page.status).toBe(200)
    expect(await page.text()).toContain('protected destination')
    const data = await fetch(next.url + paths[1], {
      headers: { 'x-contract-authorized': 'yes' },
    })
    expect(data.status).toBe(200)
    expect(data.headers.get('content-type')).toContain('application/json')
    expect(await data.json()).toMatchObject({
      pageProps: { marker: 'protected destination', proxy: 'ran' },
    })
  })

  // TODO: with a matching Proxy, the server answers the Pages data request with
  // a plain 307 to the destination, and client navigation keeps the source URL
  // in the address bar (Turbopack dev also renders the source page). The docs
  // say config redirects apply to Pages client-side routing when Proxy is
  // present and matches the path. That sentence has no section anchor:
  // docs/01-app/03-api-reference/05-config/01-next-config-js/redirects.mdx
  test(
    'applies Pages config redirects on client navigation only with a matching Proxy',
    { fail: expectGate('FIXME') },
    async ({ browser }) => {
      // Both sources redirect for a document request, proving the rules exist.
      for (const path of ['/without-proxy', '/with-proxy']) {
        const response = await fetch(next.url + path, { redirect: 'manual' })
        expect(response.status).toBe(307)
        expect(new URL(response.headers.get('location')!, next.url).pathname).toBe(
          '/redirect-destination'
        )
      }

      await openPage(browser, next, '/navigation')
      await browser.locator('#without-proxy-link').click()
      await browser.locator('#destination').waitFor({ timeout: 5_000 })
      await expect(async () => {
        await expect(browser.locator('#destination')).toHaveText('source without Proxy')
        expect(new URL(await browser.url()).pathname).toBe('/without-proxy')
      }).toPass({ timeout: 3_000 })

      await openPage(browser, next, '/navigation')
      await browser.locator('#with-proxy-link').click()
      await browser.locator('#destination').waitFor({ timeout: 5_000 })
      await expect(async () => {
        await expect(browser.locator('#destination')).toHaveText('redirect destination')
        expect(new URL(await browser.url()).pathname).toBe('/redirect-destination')
      }).toPass({ timeout: 3_000 })
    }
  )
})
