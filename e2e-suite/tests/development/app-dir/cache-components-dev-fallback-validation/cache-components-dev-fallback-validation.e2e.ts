// Ported from test/development/app-dir/cache-components-dev-fallback-validation/cache-components-dev-fallback-validation.test.ts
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
      'test/development/app-dir/cache-components-dev-fallback-validation/cache-components-dev-fallback-validation.test.ts',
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

  test('validates a required partial shell even when another branch can complete', async ({
    browser,
  }) => {
    await openPage(browser, next, '/mixed/short/novel')
    const output = await getDevCliValidationOutput(await browser.url(), () => next.cliOutput)

    expect(output).toContain('Error: Route "/mixed/[top]/[bottom]"')
    expect(output).toContain('app/mixed/[top]/[bottom]/page.tsx')
  })

  test('uses the complete shape for a branch with a more-specific example', async ({ browser }) => {
    await openPage(browser, next, '/mixed/long/novel')
    await expectNoValidationErrors(browser)

    await openPage(browser, next, '/mixed/novel/novel', { waitHydration: false })
    await expectNoValidationErrors(browser)
  })

  test('preserves concrete catch-all values during validation', async ({ browser }) => {
    const outputIndex = (await next.get<string>('cliOutput')).length
    await openPage(browser, next, '/catchall/one/two')

    await expect(browser.locator('#catchall').first()).toHaveText('one/two')
    await expectNoValidationErrors(browser)
    expect((await next.get<string>('cliOutput')).slice(outputIndex)).not.toContain('TypeError')
  })

  test('should warn about missing Suspense when accessing params if static params are entirely missing at build time', async ({
    browser,
  }) => {
    // when the params are partially complete we don't expect to see any errors awaiting the params that are known
    // but do expect errors awaiting the params that are not known if not inside a Suspense boundary.
    await openPage(browser, next, '/none/prerendered/wrapped/prerendered')
    await expectCollapsedRedbox(
      browser,
      `
     {
       "description": "Next.js encountered runtime data during prerendering.",
       "environmentLabel": "Server",
       "label": "Blocking Route",
       "source": "app/none/[top]/wrapped/layout.tsx (10:3) @ Layout
     > 10 |   await params
          |   ^",
       "stack": [
         "Layout app/none/[top]/wrapped/layout.tsx (10:3)",
       ],
     }
    `
    )

    await openPage(browser, next, '/none/prerendered/wrapped/novel', { waitHydration: false })
    await expectCollapsedRedbox(
      browser,
      `
     {
       "description": "Next.js encountered runtime data during prerendering.",
       "environmentLabel": "Server",
       "label": "Blocking Route",
       "source": "app/none/[top]/wrapped/layout.tsx (10:3) @ Layout
     > 10 |   await params
          |   ^",
       "stack": [
         "Layout app/none/[top]/wrapped/layout.tsx (10:3)",
       ],
     }
    `
    )

    await openPage(browser, next, '/none/novel/wrapped/novel', { waitHydration: false })
    await expectCollapsedRedbox(
      browser,
      `
     {
       "description": "Next.js encountered runtime data during prerendering.",
       "environmentLabel": "Server",
       "label": "Blocking Route",
       "source": "app/none/[top]/wrapped/layout.tsx (10:3) @ Layout
     > 10 |   await params
          |   ^",
       "stack": [
         "Layout app/none/[top]/wrapped/layout.tsx (10:3)",
       ],
     }
    `
    )

    await openPage(browser, next, '/none/prerendered/unwrapped/prerendered', {
      waitHydration: false,
    })
    await expectCollapsedRedbox(
      browser,
      `
     {
       "description": "Next.js encountered runtime data during prerendering.",
       "environmentLabel": "Server",
       "label": "Blocking Route",
       "source": "app/none/[top]/unwrapped/layout.tsx (8:3) @ Layout
     >  8 |   await params
          |   ^",
       "stack": [
         "Layout app/none/[top]/unwrapped/layout.tsx (8:3)",
       ],
     }
    `
    )

    await openPage(browser, next, '/none/prerendered/unwrapped/novel', { waitHydration: false })
    await expectCollapsedRedbox(
      browser,
      `
     {
       "description": "Next.js encountered runtime data during prerendering.",
       "environmentLabel": "Server",
       "label": "Blocking Route",
       "source": "app/none/[top]/unwrapped/layout.tsx (8:3) @ Layout
     >  8 |   await params
          |   ^",
       "stack": [
         "Layout app/none/[top]/unwrapped/layout.tsx (8:3)",
       ],
     }
    `
    )

    await openPage(browser, next, '/none/novel/unwrapped/novel', { waitHydration: false })
    await expectCollapsedRedbox(
      browser,
      `
     {
       "description": "Next.js encountered runtime data during prerendering.",
       "environmentLabel": "Server",
       "label": "Blocking Route",
       "source": "app/none/[top]/unwrapped/layout.tsx (8:3) @ Layout
     >  8 |   await params
          |   ^",
       "stack": [
         "Layout app/none/[top]/unwrapped/layout.tsx (8:3)",
       ],
     }
    `
    )
  })
})
