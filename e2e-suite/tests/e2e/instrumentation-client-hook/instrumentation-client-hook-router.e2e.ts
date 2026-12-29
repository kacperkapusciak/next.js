// Ported from test/e2e/instrumentation-client-hook/instrumentation-client-hook-router.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../support/open.ts'
import { filterNavigationStartLogs } from './instrumentation-client-hook.util.ts'

test.describe('Instrumentation Client Hook', () => {
  test.describe('onRouterTransitionStart', () => {
    const next = createNextApp({
      source: 'test/e2e/instrumentation-client-hook/instrumentation-client-hook-router.test.ts',
      setup: {
        files: fileRef('app-router'),
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('onRouterTransitionStart fires at the start of a navigation', async ({ browser }) => {
      await openPage(browser, next, '/', { recordLogs: true })

      const linkToSomePage = browser.locator('a[href="/some-page"]').first()
      await linkToSomePage.click()
      await browser.locator('#some-page').waitFor({ timeout: 5_000 })

      const linkToHome = browser.locator('a[href="/"]').first()
      await linkToHome.click()
      await browser.locator('#home').waitFor({ timeout: 5_000 })

      expect(filterNavigationStartLogs(await browserLogs(browser))).toEqual([
        '[Router Transition Start] [push] /some-page',
        '[Router Transition Start] [push] /',
      ])
    })

    test('onRouterTransitionStart fires at the start of a back/forward navigation', async ({
      browser,
    }) => {
      await openPage(browser, next, '/', { recordLogs: true })

      const linkToSomePage = browser.locator('a[href="/some-page"]').first()
      await linkToSomePage.click()
      await browser.locator('#some-page').waitFor({ timeout: 5_000 })

      await browser.back()
      await browser.locator('#home').waitFor({ timeout: 5_000 })

      await browser.forward()
      await browser.locator('#some-page').waitFor({ timeout: 5_000 })

      expect(filterNavigationStartLogs(await browserLogs(browser))).toEqual([
        '[Router Transition Start] [push] /some-page',
        '[Router Transition Start] [traverse] /',
        '[Router Transition Start] [traverse] /some-page',
      ])
    })

    test('preserves the legacy two-argument start hook without the experimental flag', async ({
      browser,
    }) => {
      await openPage(browser, next, '/')

      await browser.locator('a[href="/some-page"]').first().click()
      await browser.locator('#some-page').waitFor({ timeout: 5_000 })

      expect(
        await browser.evaluate(`
          window.__ROUTER_TRANSITION_EVENTS.map((event) => ({
            phase: event.phase,
            hasEvent: event.event != null,
          }))
        `)
      ).toEqual([{ phase: 'start', hasEvent: false }])
    })
  })

  test.describe('router transition start context', () => {
    const next = createNextApp({
      source: 'test/e2e/instrumentation-client-hook/instrumentation-client-hook-router.test.ts',
      setup: {
        files: fileRef('app-router'),
        nextConfig: {
          experimental: {
            instrumentationClientRouterTransitionEvents: true,
          },
        },
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    async function getTransitionEvents(browser: Browser) {
      return browser.evaluate<any[]>(`window.__ROUTER_TRANSITION_EVENTS`)
    }

    test('reports transition metadata, source routes, and prefetch intent', async ({ browser }) => {
      await openPage(browser, next, '/')

      await browser.locator('a[href="/some-page"]').first().click()
      await browser.locator('#some-page').waitFor({ timeout: 5_000 })

      const [start] = await getTransitionEvents(browser)
      expect(start.phase).toBe('start')
      expect(start.url).toBe('/some-page')
      expect(start.navigateType).toBe('push')
      expect(typeof start.event.id).toBe('string')
      expect(start.event.timestamp).toBeGreaterThan(0)
      expect(start.event.fromRoutes).toEqual(['/'])
      expect(start.event.prefetchIntent).toBe('full')
    })

    test('reports a null prefetch intent for programmatic navigation', async ({ browser }) => {
      await openPage(browser, next, '/')

      await browser.locator('#push-some-page').click()
      await browser.locator('#some-page').waitFor({ timeout: 5_000 })

      const [start] = await getTransitionEvents(browser)
      expect(start.phase).toBe('start')
      expect(start.url).toBe('/some-page')
      expect(start.navigateType).toBe('push')
      expect(start.event.prefetchIntent).toBe(null)
    })

    test('uses route patterns and puts the primary source route first', async ({ browser }) => {
      await openPage(browser, next, '/')

      await browser.locator('a[href="/blog/hello"]').first().click()
      await browser.locator('#blog-post').waitFor({ timeout: 5_000 })
      await browser.locator('a[href="/"]').first().click()
      await browser.locator('#home').waitFor({ timeout: 5_000 })

      expect((await getTransitionEvents(browser)).at(-1).event.fromRoutes).toEqual(['/blog/[slug]'])

      await browser.locator('a[href="/dashboard"]').first().click()
      await browser.locator('#dashboard').waitFor({ timeout: 5_000 })
      await browser.locator('#analytics').waitFor({ timeout: 5_000 })
      await browser.locator('a[href="/"]').first().click()
      await browser.locator('#home').waitFor({ timeout: 5_000 })

      expect((await getTransitionEvents(browser)).at(-1).event.fromRoutes).toEqual([
        '/dashboard',
        '/dashboard/@analytics',
      ])
    })

    test('omits route groups from fromRoutes', async ({ browser }) => {
      await openPage(browser, next, '/about')

      await browser.locator('a[href="/"]').first().click()
      await browser.locator('#home').waitFor({ timeout: 5_000 })

      expect((await getTransitionEvents(browser)).at(-1).event.fromRoutes).toEqual(['/about'])
    })

    test('reports intercepted route patterns in fromRoutes', async ({ browser }) => {
      await openPage(browser, next, '/gallery')

      await browser.locator('a[href="/gallery/photos/1"]').first().click()
      await browser.locator('#photo-modal').waitFor({ timeout: 5_000 })

      await browser.locator('a[href="/"]').first().click()
      await browser.locator('#home').waitFor({ timeout: 5_000 })

      expect((await getTransitionEvents(browser)).at(-1).event.fromRoutes).toEqual([
        '/gallery',
        '/gallery/@modal/(.)photos/[id]',
      ])
    })
  })
})
