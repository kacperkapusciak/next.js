// Ported from test/development/app-dir/cache-components-dev-fallback-validation/cache-components-dev-fallback-validation-partial.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectCollapsedRedbox, loadRepoHelper, overlay } from '../../../../support/overlay.ts'

const { getDevCliValidationOutput } = await loadRepoHelper<
  typeof import('../../../../../test/lib/e2e-utils/instant-validation.ts')
>('test/lib/e2e-utils/instant-validation.ts')

test.describe('Cache Components Fallback Validation', () => {
  const next = createNextApp({
    source:
      'test/development/app-dir/cache-components-dev-fallback-validation/cache-components-dev-fallback-validation-partial.test.ts',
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

  test('should warn about missing Suspense when accessing params if static params are partially known at build time', async ({
    browser,
  }) => {
    // when the params are partially complete we don't expect to see any errors awaiting the params that are known
    // but do expect errors awaiting the params that are not known if not inside a Suspense boundary.
    await openPage(browser, next, '/partial/prerendered/wrapped/prerendered')
    await expectNoValidationErrors(browser)

    await openPage(browser, next, '/partial/prerendered/wrapped/novel', { waitHydration: false })
    await expectNoValidationErrors(browser)

    await openPage(browser, next, '/partial/novel/wrapped/novel', { waitHydration: false })
    await expectNoValidationErrors(browser)

    await openPage(browser, next, '/partial/prerendered/unwrapped/prerendered', {
      waitHydration: false,
    })
    await expectCollapsedRedbox(
      browser,
      `
     {
       "description": "Next.js encountered runtime data during prerendering.",
       "environmentLabel": "Server",
       "label": "Blocking Route",
       "source": "app/partial/[top]/unwrapped/[bottom]/page.tsx (6:26) @ Page
     > 6 |       Top: {(await props.params).top}, Bottom: {(await props.params).bottom}
         |                          ^",
       "stack": [
         "Page app/partial/[top]/unwrapped/[bottom]/page.tsx (6:26)",
       ],
     }
    `
    )

    await openPage(browser, next, '/partial/prerendered/unwrapped/novel', { waitHydration: false })
    await expectCollapsedRedbox(
      browser,
      `
     {
       "description": "Next.js encountered runtime data during prerendering.",
       "environmentLabel": "Server",
       "label": "Blocking Route",
       "source": "app/partial/[top]/unwrapped/[bottom]/page.tsx (6:26) @ Page
     > 6 |       Top: {(await props.params).top}, Bottom: {(await props.params).bottom}
         |                          ^",
       "stack": [
         "Page app/partial/[top]/unwrapped/[bottom]/page.tsx (6:26)",
       ],
     }
    `
    )

    await openPage(browser, next, '/partial/novel/unwrapped/novel', { waitHydration: false })
    await expectCollapsedRedbox(
      browser,
      `
     {
       "description": "Next.js encountered runtime data during prerendering.",
       "environmentLabel": "Server",
       "label": "Blocking Route",
       "source": "app/partial/[top]/unwrapped/[bottom]/page.tsx (6:26) @ Page
     > 6 |       Top: {(await props.params).top}, Bottom: {(await props.params).bottom}
         |                          ^",
       "stack": [
         "Page app/partial/[top]/unwrapped/[bottom]/page.tsx (6:26)",
       ],
     }
    `
    )
  })
})
