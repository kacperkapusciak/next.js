// Ported from test/development/app-dir/hmr-intercept-routes/hmr-intercept-routes.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe(
  'hmr-intercept-routes',
  { skip: !isTurbopack && 'This only works for Turbopack HMR builds' },
  () => {
    const next = createNextApp({
      source: 'test/development/app-dir/hmr-intercept-routes/hmr-intercept-routes.test.ts',
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should update intercept routes via HMR', async ({ browser }) => {
      await openPage(browser, next, '/')
      await expect(browser.locator('h1').first()).toHaveText('Main Page')

      const parallelDefaultContent = await next.call<string>(
        'readFile',
        'fixtures/@intercept/default.js'
      )

      const parallelInterceptContent = await next.call<string>(
        'readFile',
        'fixtures/@intercept/(.)intercept/page.js'
      )

      // Read the original code of the root layout page
      const rootLayoutContent = await next.call<string>('readFile', 'app/layout.js')
      const fixtureLayoutContent = await next.call<string>('readFile', 'fixtures/layout.js')

      // Render the `intercept` parallel-route slot from the root layout first.
      // No `@intercept` directory exists yet, so the slot prop is undefined and
      // nothing renders for it. This is a plain Fast Refresh that does not
      // force a page reload.
      await next.patchFile('app/layout.js', fixtureLayoutContent)

      // Now create the slot. Adding a new parallel-route slot is a structural
      // change that forces a full page reload, and because the layout already
      // renders the slot, that reload serves the complete updated route tree.
      //
      // Writing the slot files before the layout edit (the reverse order) is
      // flaky: the structural reload races with the layout's Fast Refresh, and
      // under load the client's `reloading` guard can drop the in-flight
      // refresh, leaving the new slot absent until the next change.
      await next.patchFile('app/@intercept/default.js', parallelDefaultContent)
      await next.patchFile('app/@intercept/(.)intercept/page.js', parallelInterceptContent)

      // Check to make sure that the main page now has the correct layout changes
      await browser.locator('#default-intercept').waitFor({ timeout: 10_000 })
      await expect(browser.locator('#default-intercept')).toHaveText("I'm the default intercept")

      // Go to the intercept route and check that the intercept worked correctly
      await browser.locator('#to-intercept').click()
      await browser.locator('#intercept').waitFor({ timeout: 10_000 })
      await expect(browser.locator('#intercept')).toHaveText("I'm the intercept")

      // Reset the file statuses
      await next.patchFile('app/layout.js', rootLayoutContent)
      await next.call('deleteFile', 'app/@intercept')
    })
  }
)
