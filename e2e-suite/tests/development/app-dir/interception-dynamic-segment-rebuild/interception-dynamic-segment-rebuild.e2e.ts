// Ported from test/development/app-dir/interception-dynamic-segment-rebuild/interception-dynamic-segment-rebuild.test.ts
import { test, type Browser } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage, type LivePage } from '../../../../support/open.ts'

test.describe('interception-dynamic-segment-rebuild', () => {
  const next = createNextApp({
    source:
      'test/development/app-dir/interception-dynamic-segment-rebuild/interception-dynamic-segment-rebuild.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // The `x-nextjs-rewritten-path` header of every client router (RSC) response
  // the browser itself receives for `/list/1`.
  const rewrittenPaths: string[] = []
  // Only the page opened for the current assertion records. A page that is
  // still being closed can receive more `/list/1` responses, e.g. after a
  // rebuild.
  let recordingPage: LivePage | undefined

  function recordRewrittenPaths(page: LivePage) {
    recordingPage = page
    page.on('response', (response) => {
      if (page !== recordingPage) {
        return
      }
      const url = new URL(response.url())
      if (url.pathname === '/list/1' && response.request().headers()['rsc'] === '1') {
        rewrittenPaths.push(response.headers()['x-nextjs-rewritten-path'] ?? '')
      }
    })
  }

  const openBrowser = (browser: Browser) =>
    openPage(browser, next, '/list', { beforePageLoad: recordRewrittenPaths })

  async function clickFromList(browser: Browser, linkId: string) {
    // `openPage` opens a new page, so the response listener is attached again.
    await openPage(browser, next, '/list', {
      waitHydration: false,
      beforePageLoad: recordRewrittenPaths,
    })
    await browser.locator(`#${linkId}`).waitFor({ timeout: 10_000 })
    await browser.locator(`#${linkId}`).click()
  }

  async function expectInterceptedItem(browser: Browser) {
    rewrittenPaths.length = 0
    recordingPage = undefined
    await clickFromList(browser, 'link-1')
    await browser.locator('#modal').waitFor({ timeout: 5_000 })
    await expect(async () => {
      expect(await browser.locator('#modal').textContent()).toBe('Modal item: 1')
      expect(await browser.evaluate('document.title')).toBe('Modal metadata: 1')
    }).toPass({ timeout: 3_000 })
    expect(rewrittenPaths.length).toBeGreaterThan(0)
    for (const rewrittenPath of rewrittenPaths) {
      expect(rewrittenPath).toBe('/list/(.)1')
    }
  }

  const renderFullPage = async (pathname: string) =>
    cheerio
      .load(await (await fetch(next.url + pathname)).text())('#full-page')
      .text()

  async function expectUserRewrites(browser: Browser) {
    expect(await renderFullPage('/user-rewrite')).toBe('Full page item: 2')

    // The browser sends `Next-Url: /list` on this soft navigation, so the
    // user's `Next-Url` rewrite (to `/list/3`) applies, followed by the
    // generated interception rewrite.
    await clickFromList(browser, 'link-next-url-rewrite')
    await browser.locator('#modal').waitFor({ timeout: 5_000 })
    await expect(browser.locator('#modal')).toHaveText('Modal item: 3', { timeout: 3_000 })
  }

  test('should not prefix intercepted dynamic params with interception markers after rebuilds', async ({
    browser,
  }) => {
    await openBrowser(browser)
    await expectInterceptedItem(browser)
    await expectUserRewrites(browser)

    const listPage = await next.call<string>('readFile', 'app/list/page.tsx')

    // Every source change re-runs the dev server's route discovery. The
    // generated interception rewrites must be replaced, not appended, or each
    // extra copy adds another `(.)` marker to the intercepted param.
    for (let edit = 1; edit <= 3; edit++) {
      await next.patchFile('app/list/page.tsx', `${listPage}\n// edit ${edit}\n`)

      await expectInterceptedItem(browser)
      await expectUserRewrites(browser)
    }

    // A direct load still renders the full page.
    expect(await renderFullPage('/list/1')).toBe('Full page item: 1')
  })

  test('should stop intercepting after the intercepting route is removed', async ({ browser }) => {
    const interceptingPage = 'app/list/@modal/(.)[id]/page.tsx'
    const interceptingPageContent = await next.call<string>('readFile', interceptingPage)
    await openBrowser(browser)

    // The old `retry()` lets a try that starts within 3 s run to its end, and
    // `toPass` cuts it off. A try here can wait 10 s for the link and 5 s for
    // the item.
    const timeout = 3_000 + 15_000

    try {
      await next.call('deleteFile', interceptingPage)

      // Without the intercepting route, a stale interception rewrite would
      // still rewrite `/list/1` to `/list/(.)1`, which matches no page.
      await expect(async () => {
        await clickFromList(browser, 'link-1')
        await expect(browser.locator('#full-page')).toHaveText('Full page item: 1', {
          timeout: 5_000,
        })
      }).toPass({ timeout })
    } finally {
      await next.patchFile(interceptingPage, interceptingPageContent)
    }

    await expect(() => expectInterceptedItem(browser)).toPass({ timeout })
    await expectUserRewrites(browser)
  })
})
