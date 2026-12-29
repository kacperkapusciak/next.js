// Ported from test/e2e/app-dir/parallel-routes-catchall-default/parallel-routes-catchall-default.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('parallel-routes-catchall-default', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/parallel-routes-catchall-default/parallel-routes-catchall-default.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should match default paths before catch-all', async ({ browser }) => {
    await openPage(browser, next, '/en/nested')

    // we have a top-level catch-all but the /nested dir doesn't have a default/page until the /[foo]/[bar] segment
    // so we expect the top-level catch-all to render
    await expect(browser.locator('#children')).toHaveText('/[locale]/[[...catchAll]]/page.tsx')

    await openPage(browser, next, '/en/nested/foo/bar')

    // we're now at the /[foo]/[bar] segment, so we expect the matched page to be the default (since there's no page defined)
    await expect(browser.locator('#nested-children')).toHaveText(
      '/[locale]/nested/[foo]/[bar]/default.tsx'
    )

    // we expect the slot to match since there's a page defined at this segment
    await expect(browser.locator('#slot')).toHaveText('/[locale]/nested/[foo]/[bar]/@slot/page.tsx')

    await openPage(browser, next, '/en/nested/foo/bar/baz')

    // the page slot should still be the one matched at the /[foo]/[bar] segment because it's the default and we
    // didn't define a page at the /[foo]/[bar]/[baz] segment
    await expect(browser.locator('#nested-children')).toHaveText(
      '/[locale]/nested/[foo]/[bar]/default.tsx'
    )

    // however we do have a slot for the `[baz]` segment and so we expect that to match
    await expect(browser.locator('#slot')).toHaveText(
      '/[locale]/nested/[foo]/[bar]/@slot/[baz]/page.tsx'
    )
  })
})
