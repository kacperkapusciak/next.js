import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { expectGateLazy } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

async function readTrack(browser: Browser) {
  await browser
    .locator('[data-react-server-requests-done]')
    .first()
    .waitFor({ state: 'attached', timeout: 5_000 })
  return browser.evaluate('window.reactServerRequests.getSnapshot()')
}

interface Options {
  source: string
  hostEnv: Record<string, string>
}

export function registerReactPerformanceTrack({ source, hostEnv }: Options) {
  test.describe('react-performance-track', () => {
    // false is the default when visiting pages as an ordinary user.
    // true is the default when having Chrome DevTools open.
    // Hardcoded for now since most of the actual behavior is not intended.
    const disableCache = false
    const extraHTTPHeaders = disableCache ? { 'Cache-Control': 'no-cache' } : undefined

    const next = createNextApp({ source, hostEnv })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should show setTimeout', async ({ browser }) => {
      await openPage(browser, next, '/set-timeout', { extraHTTPHeaders })
      const track = await readTrack(browser)
      expect(track).toEqual(
        expect.arrayContaining([
          { name: '\u200bsetTimeout', properties: [] },
          { name: '\u200bsetTimeout', properties: [] },
        ])
      )
    })

    test('should show fetch', async ({ browser }) => {
      await openPage(browser, next, '/fetch', { extraHTTPHeaders })
      const track = await readTrack(browser)
      expect(track).toEqual(
        expect.arrayContaining([
          {
            // React might decide to display the shorthand in round brackets differently.
            // Double check with React changes if a shorthand change is intended.
            name: '\u200bfetch (…/random)',
            properties: expect.arrayContaining([
              ['status', '200'],
              ['url', '"https://next-data-api-endpoint.vercel.app/api/random"'],
            ]),
          },
        ])
      )
    })

    // React's IO tracking does not consider setImmediate callbacks to be IO.
    test('should show params', async ({ browser }) => {
      await expectGateLazy(next, "sequentialTaskScheduling !== 'unstable_immediate'")
      await openPage(browser, next, '/params/next', { extraHTTPHeaders })
      const track = await readTrack(browser)
      expect(track).toEqual(
        expect.arrayContaining([
          {
            name: '\u200bparams [Prefetch]',
            properties: [],
          },
        ])
      )
    })

    // React's IO tracking does not consider setImmediate callbacks to be IO.
    test('should show searchParams', async ({ browser }) => {
      await expectGateLazy(next, "sequentialTaskScheduling !== 'unstable_immediate'")
      await openPage(browser, next, '/searchparams?slug=next', {
        extraHTTPHeaders,
      })
      const track = await readTrack(browser)
      expect(track).toEqual(
        expect.arrayContaining([
          {
            name: '\u200bsearchParams [Prefetch]',
            properties: [],
          },
        ])
      )
    })

    // React's IO tracking does not consider setImmediate callbacks to be IO.
    test('should show cookies', async ({ browser }) => {
      await expectGateLazy(next, "sequentialTaskScheduling !== 'unstable_immediate'")
      await openPage(browser, next, '/cookies', { extraHTTPHeaders })
      const track = await readTrack(browser)
      expect(track).toEqual(
        expect.arrayContaining([
          {
            name: '\u200bcookies [Prefetch]',
            properties: [],
          },
        ])
      )
    })

    test('should show draftMode', async ({ browser }) => {
      await openPage(browser, next, '/draftMode', { extraHTTPHeaders })
      const track = await readTrack(browser)
      expect(track).toEqual([])
    })

    // React's IO tracking does not consider setImmediate callbacks to be IO.
    test('should show headers', async ({ browser }) => {
      await expectGateLazy(next, "sequentialTaskScheduling !== 'unstable_immediate'")
      await openPage(browser, next, '/headers', { extraHTTPHeaders })
      const track = await readTrack(browser)
      expect(track).toEqual(
        expect.arrayContaining([
          {
            name: '\u200bheaders [Prefetch]',
            properties: [],
          },
        ])
      )
    })
  })
}
