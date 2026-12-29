// Ported from test/development/app-dir/cache-components-dev-fallback-validation/cache-components-dev-fallback-validation-complete.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { loadRepoHelper, overlay } from '../../../../support/overlay.ts'

const { getDevCliValidationOutput } = await loadRepoHelper<
  typeof import('../../../../../test/lib/e2e-utils/instant-validation.ts')
>('test/lib/e2e-utils/instant-validation.ts')

test.describe('Cache Components Fallback Validation', () => {
  const next = createNextApp({
    source:
      'test/development/app-dir/cache-components-dev-fallback-validation/cache-components-dev-fallback-validation-complete.test.ts',
    setup: { env: { NEXT_TEST_LOG_VALIDATION: '1' } },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  async function expectNoValidationErrors(browser: Browser) {
    expect(
      await getDevCliValidationOutput(await browser.url(), () => next.cliOutput)
    ).not.toContain('Error: Route')
    await overlay(browser).waitForNoRedbox()
  }

  test('should not warn about missing Suspense when accessing params if static params are completely known at build time', async ({
    browser,
  }) => {
    // when the params are complete we don't expect to see any errors await params regarless of where there
    // are Suspense boundaries.
    await openPage(browser, next, '/complete/prerendered/wrapped/prerendered')
    await expectNoValidationErrors(browser)

    await openPage(browser, next, '/complete/prerendered/wrapped/novel', { waitHydration: false })
    await expectNoValidationErrors(browser)

    await openPage(browser, next, '/complete/novel/wrapped/novel', { waitHydration: false })
    await expectNoValidationErrors(browser)

    await openPage(browser, next, '/complete/prerendered/unwrapped/prerendered', {
      waitHydration: false,
    })
    await expectNoValidationErrors(browser)

    await openPage(browser, next, '/complete/prerendered/unwrapped/novel', { waitHydration: false })
    await expectNoValidationErrors(browser)

    await openPage(browser, next, '/complete/novel/unwrapped/novel', { waitHydration: false })
    await expectNoValidationErrors(browser)
  })
})
