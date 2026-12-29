// Ported from test/e2e/app-dir/segment-cache/prefetch-auto/prefetch-auto.test.ts
import { test } from '@e2e-dev/web'
import { createRouterAct } from '../../../../../support/router-act.ts'
import { createNextApp, isNextDev } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'

test.describe('<Link prefetch="auto">', { skip: isNextDev && 'disabled in development' }, () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/segment-cache/prefetch-auto/prefetch-auto.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // NOTE: Since "auto" is just an alias for the default, I'm not bothering to
  // write tests for every default prefetching behavior; that's covered by a
  // bunch of other test suites. This is just a quick test to confirm that the
  // alias exists.

  test('<Link prefetch="auto"> works the same as if prefetch were undefined or null', async ({
    browser,
  }) => {
    // Test that the link only prefetches the static part of the target page
    let act!: ReturnType<typeof createRouterAct>
    await openPage(browser, next, '/', {
      beforePageLoad(page) {
        act = createRouterAct(page)
      },
    })

    // Reveal the link to trigger a prefetch
    await act(async () => {
      await browser.locator('input[data-link-accordion="/dynamic"]').click()
    }, [
      // Should prefetch the loading boundary
      {
        includes: 'Loading...',
      },
      // Should not prefetch the dynamic content
      {
        includes: 'Dynamic content',
        block: 'reject',
      },
    ])

    // Navigate to the page
    await act(
      async () => {
        await browser.locator('a[href="/dynamic"]').click()
      },
      {
        // Now the dynamic content should be fetched
        includes: 'Dynamic content',
      }
    )
  })
})
