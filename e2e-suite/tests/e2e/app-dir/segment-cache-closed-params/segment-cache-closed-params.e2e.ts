// Ported from test/e2e/app-dir/segment-cache-closed-params/segment-cache-closed-params.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import type { PrerenderManifest } from 'next/dist/build/index.js'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { createRouterAct, type RouterAct } from '../../../../support/router-act.ts'
import { element } from '../element.util.ts'

test.describe(
  'segment cache closed params (paramMatching: not-found)',
  { skip: forceGate('prefetching') },
  () => {
    const next = createNextApp({
      source: 'test/e2e/app-dir/segment-cache-closed-params/segment-cache-closed-params.test.ts',
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('rejects unlisted params at the routing level', async () => {
      const allowedResponse = await fetch(next.url + '/products/allowed', {
        redirect: 'manual',
      })
      expect(allowedResponse.status).toBe(200)
      const allowed = cheerio.load(await allowedResponse.text())
      expect(allowed('#product-page').text()).toBe('Allowed product page')

      // The product page always returns successful UI; it never calls notFound().
      // An unlisted slug must be rejected by routing, without rendering either
      // the products layout or its nested not-found boundary.
      const rejectedResponse = await fetch(next.url + '/products/rejected', {
        redirect: 'manual',
      })
      expect(rejectedResponse.status).toBe(404)
      const rejected = cheerio.load(await rejectedResponse.text())
      expect(rejected('#root-not-found').text()).toBe('Route not found')
      expect(rejected('#products-layout, #product-page, #nested-not-found').length).toBe(0)

      // Verify that client route discovery is rejected too, rather than returning
      // a successful generic /products/[slug] tree for an invalid parameter.
      const headers = {
        RSC: '1',
        'Next-Router-Prefetch': '1',
        'Next-Router-Segment-Prefetch': '/_tree',
      }
      const allowedTree = await fetch(next.url + '/products/allowed', { headers })
      expect(allowedTree.status).toBe(200)
      const rejectedTree = await fetch(next.url + '/products/rejected', { headers })
      expect(rejectedTree.status).toBe(404)

      // Build artifacts are only available locally. The HTTP assertions above
      // also run against deployments and verify the externally visible contract.
      if (next.isNextStart) {
        const manifest: PrerenderManifest = await next.call(
          'readJSON',
          '.next/prerender-manifest.json'
        )
        expect(manifest.dynamicRoutes['/products/[slug]'].fallback).toBe(false)
        expect(
          Object.keys(manifest.routes).filter((path) => path.startsWith('/products/'))
        ).toEqual(['/products/allowed'])
      }
    })

    test('does not reuse a prefetched 404 for an allowed parameter value', async ({ browser }) => {
      const response = await fetch(next.url + '/products/allowed')
      expect(response.status).toBe(200)
      expect(await response.text()).toContain('id="product-page"')

      let act!: RouterAct
      const statuses: number[] = []
      await openPage(browser, next, '/', {
        beforePageLoad(page) {
          act = createRouterAct(page, {
            allowErrorStatusCodes: [404],
            includeAppShellRequests: true,
          })
          page.on('response', (response) => {
            if (
              response.request().headers().rsc &&
              new URL(response.url()).pathname === '/products/rejected'
            ) {
              statuses.push(response.status())
            }
          })
        },
      })

      await act(async () => {
        await (await element(browser, 'input[data-link-accordion="/products/rejected"]')).click()
      })
      expect(statuses).toContain(404)

      await act(
        async () => {
          await (await element(browser, 'input[data-link-accordion="/products/allowed"]')).click()
        },
        { includes: 'Allowed product page' }
      )
      await act(async () => {
        await (await element(browser, 'a[href="/products/allowed"]')).click()
      }, 'no-requests')

      await expect(await element(browser, '#product-page, #root-not-found')).toHaveText(
        'Allowed product page'
      )
      expect(await browser.locator('#root-not-found').first().isVisible()).toBe(false)
    })

    test('does not reuse an allowed route for a parameter value that must 404', async ({
      browser,
    }) => {
      const allowedResponse = await fetch(next.url + '/products/allowed')
      expect(allowedResponse.status).toBe(200)
      expect(await allowedResponse.text()).toContain('id="product-page"')

      // The document request establishes the expected route-level 404, rather
      // than the nested not-found boundary inside the products layout.
      const response = await fetch(next.url + '/products/rejected')
      expect(response.status).toBe(404)
      const html = await response.text()
      expect(html).toContain('id="root-not-found"')
      expect(html).not.toContain('id="products-layout"')

      let act!: RouterAct
      await openPage(browser, next, '/', {
        beforePageLoad(page) {
          act = createRouterAct(page, {
            allowErrorStatusCodes: [404],
            includeAppShellRequests: true,
          })
        },
      })

      await act(
        async () => {
          await (await element(browser, 'input[data-link-accordion="/products/allowed"]')).click()
        },
        { includes: 'Allowed product page' }
      )

      // Learning /products/[slug] must not imply that every slug can match it,
      // even when none of the cached segments read slug.
      // This link opts out of prefetching. Optimistic navigation must not reuse
      // the allowed page without checking whether the new parameter can match.
      // A 404 may fall back to a document navigation, which router-act does not
      // support, so wait for the rendered result outside act.
      await (await element(browser, '#navigate-rejected')).click()
      const navigationText = await (
        await element(browser, '#product-page, #root-not-found, #nested-not-found')
      ).textContent()

      await browser.reload()
      await expect(await element(browser, '#root-not-found')).toHaveText('Route not found')
      expect(await browser.locator('#products-layout').first().isVisible()).toBe(false)
      expect(navigationText).toBe('Route not found')
    })
  }
)
