// Ported from test/e2e/basepath/router-events.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

type RouterEvent = (string | boolean | null | { shallow: boolean })[]

test.describe('basePath', () => {
  const basePath = '/docs'

  const next = createNextApp({
    source: 'test/e2e/basepath/router-events.test.ts',
    setup: {
      nextConfig: {
        basePath,
        onDemandEntries: {
          // Make sure entries are not getting disposed.
          maxInactiveAge: 1000 * 60 * 60,
        },
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const waitForRouter = (browser: Browser) =>
    expect
      .poll(() => browser.evaluate('window.next.router.isReady'), { timeout: 3000 })
      .toBe(true)

  const getEventLog = (browser: Browser) =>
    browser.evaluate<RouterEvent[]>('window._getEventLog()')

  test('should use urls with basepath in router events', async ({ browser }) => {
    await openPage(browser, next, `${basePath}/hello`)
    await waitForRouter(browser)
    await browser.evaluate('window._clearEventLog()')
    await browser.locator('#other-page-link').click()
    await browser.locator('#other-page-title').waitFor()

    const eventLog = await getEventLog(browser)
    expect(
      eventLog.filter((item) => (item[1] as string | null)?.endsWith('/other-page'))
    ).toEqual([
      ['routeChangeStart', `${basePath}/other-page`, { shallow: false }],
      ['beforeHistoryChange', `${basePath}/other-page`, { shallow: false }],
      ['routeChangeComplete', `${basePath}/other-page`, { shallow: false }],
    ])
  })

  test('should use urls with basepath in router events for hash changes', async ({
    browser,
  }) => {
    await openPage(browser, next, `${basePath}/hello`)
    await waitForRouter(browser)
    await browser.evaluate('window._clearEventLog()')
    await browser.locator('#hash-change').click()

    await expect
      .poll(() => getEventLog(browser), { timeout: 3000 })
      .toEqual([
        ['hashChangeStart', `${basePath}/hello#some-hash`, { shallow: false }],
        ['hashChangeComplete', `${basePath}/hello#some-hash`, { shallow: false }],
      ])
  })

  test('should use urls with basepath in router events for cancelled routes', async ({
    browser,
  }) => {
    await openPage(browser, next, `${basePath}/hello`)
    await waitForRouter(browser)
    await browser.evaluate('window._clearEventLog()')

    await browser.locator('#slow-route').click()
    await browser.locator('#other-page-link').click()
    await browser.locator('#other-page-title').waitFor()

    const eventLog = await getEventLog(browser)
    expect(eventLog).toEqual([
      ['routeChangeStart', `${basePath}/slow-route`, { shallow: false }],
      [
        'routeChangeError',
        'Route Cancelled',
        true,
        `${basePath}/slow-route`,
        { shallow: false },
      ],
      ['routeChangeStart', `${basePath}/other-page`, { shallow: false }],
      ['beforeHistoryChange', `${basePath}/other-page`, { shallow: false }],
      ['routeChangeComplete', `${basePath}/other-page`, { shallow: false }],
    ])
  })

  test('should use urls with basepath in router events for failed route change', async ({
    browser,
  }) => {
    await openPage(browser, next, `${basePath}/hello`)
    await waitForRouter(browser)
    await browser.evaluate('window._clearEventLog()')
    await browser.locator('#error-route').click()

    await expect
      .poll(() => getEventLog(browser), { timeout: 10_000 })
      .toEqual([
        ['routeChangeStart', `${basePath}/error-route`, { shallow: false }],
        [
          'routeChangeError',
          'Failed to load static props',
          null,
          `${basePath}/error-route`,
          { shallow: false },
        ],
      ])
  })
})
