// Ported from test/e2e/app-dir/param-matching-ensure-static/param-matching-ensure-static.partial-prefetching.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { overlay } from '../../../../support/overlay.ts'

test.describe('param-matching-ensure-static', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/param-matching-ensure-static/param-matching-ensure-static.partial-prefetching.test.ts',
    hostEnv: { __NEXT_PARTIAL_PREFETCHING: 'true' },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.each([
    ['/inferred/t1/b1', 't1/b1'],
    ['/inferred/t2/b2', 't2/b2'],
    ['/blocking/t1/b1', 't1/b1'],
    ['/blocking/t2/b2', 't2/b2'],
    ['/closed-prefix/t1/b1', 't1/b1'],
    ['/closed-prefix/t1/b2', 't1/b2'],
    ['/closed-prefix-inferred/t1/b2', 't1/b2'],
    ['/closed/t1/b1', 't1/b1'],
    ['/override/t2', 't2'],
  ])('serves a complete navigation for %s', async (pathname, params) => {
    for (const headers of [{}, { rsc: '1' }] as Array<{ rsc?: string }>) {
      const response = await fetch(next.url + pathname, { headers })
      expect(response.status).toBe(200)
      const body = await response.text()
      expect(body).toContain(params)
      if (!isNextDev) {
        // Navigation mode must never send a generic shell and resume it,
        // even for params that were not in generateStaticParams.
        if (!headers.rsc) {
          const $ = cheerio.load(body)
          expect($('#params').text()).toBe(params)
          expect($('#pending')).toHaveLength(0)
          // The changing marker makes response equality below distinguish a
          // cached prerender from repeated renders of otherwise identical UI.
          expect($('#generation')).toHaveLength(1)
        }
        expect(await fetch(next.url + pathname, { headers }).then((r) => r.text())).toBe(body)
      }
    }
  })

  test.each([
    '/closed-prefix/t2/b1',
    '/closed-prefix-inferred/t2/b1',
    '/closed/t1/b2',
    '/closed/t2/b1',
  ])('does not open a not-found parameter in %s', async (pathname) => {
    expect((await fetch(next.url + pathname)).status).toBe(404)
  })

  test.each([
    ['/blocking/t2/navigation', 't2/navigation'],
    ['/closed-prefix/t1/navigation', 't1/navigation'],
  ])('supports a client navigation to %s', async (pathname, params, { browser }) => {
    await openPage(browser, next, '/')
    await browser.locator(`a[href="${pathname}"]`).first().click({ timeout: 5_000 })
    await browser.locator('#params').waitFor({ timeout: 5_000 })
    await expect(browser.locator('#params')).toHaveText(params)
    await overlay(browser).waitForNoRedbox()
  })

  test('still allows fallback matching with ensureStatic = "prefetch"', async ({ browser }) => {
    expect((await fetch(next.url + '/prefetch/novel')).status).toBe(200)
    await openPage(browser, next, '/prefetch/novel')
    await browser.locator('#params').waitFor({ timeout: 5_000 })
    await expect(browser.locator('#params')).toHaveText('novel')
    await overlay(browser).waitForNoRedbox()
  })

  // The deployment behavior is covered above; these assertions inspect local
  // build artifacts to protect the adapter contract as well.
  test(
    'keeps matchers and generic prefetch data without servable navigation fallbacks',
    { skip: forceGate('start') },
    async () => {
      const manifest = await next.call<any>('readJSON', '.next/prerender-manifest.json')
      const hints = await next.call<any>('readJSON', '.next/server/prefetch-hints.json')
      for (const route of [
        'inferred',
        'blocking',
        'closed-prefix',
        'closed-prefix-inferred',
        'closed',
      ]) {
        const pattern = `/${route}/[top]/[bottom]`
        const matcher = manifest.dynamicRoutes[pattern]
        expect(matcher._isEnsureStaticPage).toBe(true)
        expect(matcher.fallback).toBe(route.startsWith('closed') ? false : null)
        expect(manifest.routes[pattern]).toBeUndefined()
        // ensureStatic needs the generic render's segment data even when
        // paramMatching would normally omit that blocking/not-found candidate.
        expect(hints[pattern]).toBeDefined()
        expect(await next.call<boolean>('hasFile', `.next/server/app${pattern}.meta`)).toBe(true)
      }
      for (const route of ['closed-prefix', 'closed-prefix-inferred']) {
        expect(manifest.dynamicRoutes[`/${route}/t1/[bottom]`]).toMatchObject({
          fallback: null,
          _isEnsureStaticPage: true,
        })
        expect(manifest.routes[`/${route}/t1/b1`]).toBeDefined()
        expect(
          await next.call<boolean>('hasFile', `.next/server/app/${route}/t1/[bottom].meta`)
        ).toBe(false)
      }
    }
  )
})
