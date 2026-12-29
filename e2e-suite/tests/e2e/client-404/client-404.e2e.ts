// Ported from test/e2e/client-404/client-404.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../support/gate.ts'
import { createNextApp, isNextDev } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { loadRepoHelper } from '../../../support/overlay.ts'

const { getClientBuildManifestLoaderChunkUrlPath, retry } = await loadRepoHelper<
  typeof import('../../../../test/lib/next-test-utils.ts')
>('test/lib/next-test-utils.ts')

// TODO(deploy-test-completion): Re-enable this suite in deploy mode.
// Assertions don't apply to deploy mode (output differs vs. local Next.js server).
test.describe('Client 404', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({ source: 'test/e2e/client-404/client-404.test.ts' })
  test.beforeAll(async () => {
    await next.start()
    // pre-build the home page so that navigating to it from the
    // error page doesn't time out while webpack compiles on demand
    await (await fetch(next.url + '/')).text()
  })
  test.afterAll(() => next.stop())

  test.describe('should show 404 upon client replacestate', () => {
    test('should navigate the page', async ({ browser }) => {
      const home = browser.locator('#hellom8')
      const statusCode = browser.locator('#errorStatusCode')

      await openPage(browser, next, '/asd')
      await expect(statusCode).toHaveText('404', { timeout: 10_000 })
      // In webpack dev mode, compiling the home page (via the
      // pre-build in beforeAll) can race with the
      // `/asd` page's hydration and trigger a Fast Refresh-driven full
      // reload, which in turn swallows the click on `#errorGoHome` and
      // leaves the browser back on `/asd`. Retry the click until the
      // home page actually becomes visible.
      // The repo's `retry` lets a try outlast its 3 s, which `toPass` would cut.
      await retry(async () => {
        if (!(await browser.evaluate(`!!document.querySelector('#hellom8')`))) {
          await browser.locator('#errorGoHome').click()
          await home.waitFor({ timeout: 5_000 })
        }
      })
      await home.waitFor({ timeout: 10_000 })
      await browser.back()
      await expect(statusCode).toHaveText('404', { timeout: 10_000 })
    })
  })

  test('should hard navigate to URL on failing to load bundle', async ({ browser }) => {
    await openPage(browser, next, '/invalid-link')
    await browser.evaluate(`window.beforeNav = 'hi'`)
    await browser.locator('#to-nonexistent').click()
    const statusCode = browser.locator('#errorStatusCode')
    await statusCode.waitFor({ timeout: 5_000 })
    await expect(statusCode).toHaveText(/404/, { timeout: 3_000 })
    expect(await browser.evaluate('window.beforeNav ?? null')).not.toBe('hi')
  })

  if (!isNextDev) {
    test('should hard navigate to URL on failing to load missing bundle', async ({ browser }) => {
      const chunk = getClientBuildManifestLoaderChunkUrlPath(next.testDir, '/missing')
      await openPage(browser, next, '/to-missing-link', {
        async beforePageLoad(page) {
          await page.route(`**/${chunk}*`, (route) => route.abort('internetdisconnected'))
        },
      })
      await browser.evaluate(`window.beforeNav = 'hi'`)
      await browser.locator('#to-missing').click()

      await expect.poll(() => browser.url(), { timeout: 3_000 }).toContain('/missing')
      await expect(browser.locator('#missing')).toHaveText('poof')
      expect(await browser.evaluate('window.beforeNav ?? null')).not.toBe('hi')
    })
  }
})
