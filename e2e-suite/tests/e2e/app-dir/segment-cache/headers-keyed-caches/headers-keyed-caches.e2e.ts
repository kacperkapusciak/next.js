// Ported from test/e2e/app-dir/segment-cache/headers-keyed-caches/headers-keyed-caches.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createRouterAct } from '../../../../../support/router-act.ts'
import { createNextApp, isNextDev } from '../../../../../support/next-app.ts'
import { openPage, type LivePage } from '../../../../../support/open.ts'
import { element } from '../segment-cache.util.ts'

test.describe('module-level caches keyed on the headers object', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/segment-cache/headers-keyed-caches/headers-keyed-caches.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (isNextDev) {
    // Runtime prefetching only happens in production builds.
    test('is skipped in dev', () => {})
    return
  }

  test('renders dynamic content on navigation even when the spawned runtime prerender populated the cache first', async ({
    browser,
  }) => {
    const cliOutputStart = (await next.get<string>('cliOutput')).length

    let page!: LivePage
    await openPage(browser, next, '/', {
      beforePageLoad(p) {
        page = p
      },
    })
    const act = createRouterAct(page)

    // Reveal the link, triggering the runtime prefetch.
    await act(
      async () => {
        const linkToggle = await element(browser, 'input[data-link-accordion="/dynamic"]')
        await linkToggle.click()
      },
      { includes: 'Header:' }
    )

    // Navigate. The navigation request also spawns a runtime prerender to
    // refresh the client's prefetch cache, which reaches the module-level
    // cache before the stage-gated dynamic render of the navigation does.
    // Because each render pass resolves `headers()` to a distinct object, the
    // hanging connection() promise it memoizes is keyed to the prerender pass
    // only: the navigation's dynamic render misses the cache, creates its own
    // promise, and connection() resolves, so the dynamic content renders.
    await (await element(browser, 'a[href="/dynamic"]')).click()

    await expect(async () => {
      await expect(await element(browser, '#dynamic-content')).toHaveText(
        'Dynamic content: request data'
      )
    }).toPass({ timeout: 3_000 })
    expect(await browser.evaluate(() => !!document.querySelector('#dynamic-error'))).toBe(false)

    // The rejection of the prerender pass's hanging promise stays within the
    // pass that created it, so nothing is reported to onRequestError either.
    const cliOutput = (await next.get<string>('cliOutput')).slice(cliOutputStart)
    expect(cliOutput).not.toContain('[instrumentation] onRequestError:')
  })
})
