// Ported from test/development/app-dir/navigation-redirects.test.ts
// Inlines registerNavigationRedirects() from test/e2e/app-dir/navigation-redirects-utils.ts
import { setTimeout } from 'node:timers/promises'
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef, isNextDev } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

/** `waitForElementByCss(selector).text()`, compared. */
async function expectText(browser: Browser, selector: string, text: string, timeout = 10_000) {
  const element = browser.locator(selector).first()
  await element.waitFor({ timeout })
  await expect(element).toHaveText(text)
}

test.describe('app dir - navigation', () => {
  const next = createNextApp({
    source: 'test/development/app-dir/navigation-redirects.test.ts',
    setup: { files: fileRef('../../e2e/app-dir/navigation') },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.describe('redirect', () => {
    test.describe('components', () => {
      test('should redirect in a server component', async ({ browser }) => {
        await openPage(browser, next, '/redirect/servercomponent')
        await expectText(browser, '#result-page', 'Result Page')
      })

      test('should redirect in a client component', async ({ browser }) => {
        await openPage(browser, next, '/redirect/clientcomponent')
        await expectText(browser, '#result-page', 'Result Page')
      })

      test('should redirect client-side', async ({ browser }) => {
        await openPage(browser, next, '/redirect/client-side')
        await browser.locator('button').first().click({ timeout: 5_000 })
        await expectText(browser, '#result-page', 'Result Page')
      })

      test('should redirect to external url', async ({ browser }) => {
        await openPage(browser, next, '/redirect/external')
        await expectText(browser, 'h1', 'Example Domain')
      })

      test('should redirect to external url, initiating only once', async ({ browser }) => {
        const storageKey = Math.random()
        await openPage(browser, next, `/redirect/external-log/${storageKey}`)
        await expectText(browser, 'h1', 'Example Domain')

        // Now check the logs...
        // The same tab, which keeps the page's sessionStorage.
        await browser.goto(`${next.url}/redirect/external-log/${storageKey}?read=1`)
        await browser.locator('pre').waitFor({ timeout: 5_000 })
        const stored = JSON.parse((await browser.locator('pre').textContent())!)

        if (stored['navigation-supported'] === 'false') {
          // Old browser. Can't know how many times we navigated. Oh well.
          return
        }

        expect(stored['navigation-supported']).toEqual('true')

        // This one is a bit flaky during dev, original notes by @sophiebits:
        // > Not actually sure why this is '2' in dev. Possibly something
        // > related to an update triggered by <HotReload>?
        expect(isNextDev ? ['1', '2'] : ['1']).toContain(
          stored['navigate-https://example.vercel.sh/']
        )
      })

      test.each(['/redirect/servercomponent', 'redirect/redirect-with-loading'])(
        'should only trigger the redirect once (%s)',
        async (path, { browser }) => {
          const requestedPathnames: string[] = []

          await openPage(browser, next, new URL(path, next.url).pathname, {
            beforePageLoad(page) {
              page.on('request', (req) => {
                requestedPathnames.push(new URL(req.url()).pathname)
              })
            },
          })

          const timestamp = browser.locator('#timestamp')
          await timestamp.waitFor({ timeout: 10_000 })
          const initialTimestamp = await timestamp.textContent()

          // this ensures the timestamp remains "stable" (ie, we didn't trigger another redirect)
          for (let attempt = 1; attempt <= 5; attempt++) {
            if (attempt > 1) await setTimeout(500)
            expect(await timestamp.textContent()).toBe(initialTimestamp)
          }

          // Ensure the redirect target page was only requested once.
          expect(
            requestedPathnames.filter((pathname) => pathname === '/redirect/result')
          ).toHaveLength(1)
        }
      )
    })

    test.describe('next.config.js redirects', () => {
      test('should redirect from next.config.js', async ({ browser }) => {
        await openPage(browser, next, '/redirect/a')
        await expectText(browser, 'h1', 'redirect-dest', 5_000)
        await expect(browser).toHaveURL(next.url + '/redirect-dest')
      })

      test('should redirect from next.config.js with link navigation', async ({ browser }) => {
        await openPage(browser, next, '/redirect/next-config-redirect')
        await browser.locator('#redirect-a').click({ timeout: 5_000 })
        await expectText(browser, 'h1', 'redirect-dest')
        await expect(browser).toHaveURL(next.url + '/redirect-dest')
      })
    })

    test.describe('middleware redirects', () => {
      test('should redirect from middleware', async ({ browser }) => {
        await openPage(browser, next, '/redirect-middleware-to-dashboard')
        await expectText(browser, 'h1', 'redirect-dest', 5_000)
        await expect(browser).toHaveURL(next.url + '/redirect-dest')
      })

      test('should redirect from middleware with link navigation', async ({ browser }) => {
        await openPage(browser, next, '/redirect/next-middleware-redirect')
        await browser.locator('#redirect-middleware').click({ timeout: 5_000 })
        await expectText(browser, 'h1', 'redirect-dest')
        await expect(browser).toHaveURL(next.url + '/redirect-dest')
      })
    })
  })
})
