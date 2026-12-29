// Ported from test/e2e/app-dir/parallel-routes-catchall-dynamic-segment/parallel-routes-catchall-dynamic-segment.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('parallel-routes-catchall-dynamic-segment', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/parallel-routes-catchall-dynamic-segment/parallel-routes-catchall-dynamic-segment.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should match default and dynamic segment paths before catch-all', async ({ browser }) => {
    await openPage(browser, next, '/en/nested')

    // we have a top-level catch-all but the /nested dir doesn't have a default/page until the /[foo]/[bar] segment
    // so we expect the top-level catch-all to render
    await expect(browser.locator('#children')).toHaveText('/[locale]/[[...catchAll]]/page.tsx')

    await openPage(browser, next, '/en/nested/foo/bar')

    // we're now at the /[foo]/[bar] segment, so we expect the matched page to be the default (since there's no page defined)
    await expect(browser.locator('#nested-children')).toHaveText(
      '/[locale]/nested/[foo]/[bar]/default.tsx'
    )

    // we expect the slot0 to match since there's a page defined at this segment
    await expect(browser.locator('#slot0')).toHaveText(
      '/[locale]/nested/[foo]/[bar]/@slot0/page.tsx'
    )

    // we expect the slot1 to match since there's a page defined at this segment
    await expect(browser.locator('#slot1')).toHaveText(
      '/[locale]/nested/[foo]/[bar]/@slot1/page.tsx'
    )

    // we expect the slot2 to match since there's a default page defined at this segment
    await expect(browser.locator('#slot2')).toHaveText(
      '/[locale]/nested/[foo]/[bar]/@slot2/default.tsx'
    )

    await openPage(browser, next, '/en/nested/foo/bar/baz')

    // the page slot should still be the one matched at the /[foo]/[bar] segment because it's the default and we
    // didn't define a page at the /[foo]/[bar]/[baz] segment
    await expect(browser.locator('#nested-children')).toHaveText(
      '/[locale]/nested/[foo]/[bar]/default.tsx'
    )

    // we do have a slot for the `[baz]` dynamic segment in slot0 and so we expect that to match
    await expect(browser.locator('#slot0')).toHaveText(
      '/[locale]/nested/[foo]/[bar]/@slot0/[baz]/page.tsx'
    )

    // we do have a slot for the `[baz]` dynamic segment in slot1 and so we expect that to match
    await expect(browser.locator('#slot1')).toHaveText(
      '/[locale]/nested/[foo]/[bar]/@slot1/[baz]/page.tsx'
    )

    // we do not have a slot for the `[baz]` dynamic segment in slot2 and so the default page is matched
    await expect(browser.locator('#slot2')).toHaveText(
      '/[locale]/nested/[foo]/[bar]/@slot2/default.tsx'
    )

    await openPage(browser, next, '/en/nested/foo/bar/baz/qux')

    // the page slot should still be the one matched at the /[foo]/[bar] segment because it's the default and we
    // didn't define a page at the /[foo]/[bar]/[baz]/[qux] segment
    await expect(browser.locator('#nested-children')).toHaveText(
      '/[locale]/nested/[foo]/[bar]/default.tsx'
    )

    // we do not have a slot for the `[baz]/[qux]` dynamic segment in slot0 and so we expect the default page at `@slot0/` to be returned
    await expect(browser.locator('#slot0')).toHaveText(
      '/[locale]/nested/[foo]/[bar]/@slot0/default.tsx'
    )

    // we do have a slot for the `[baz]/[qux]` dynamic segment in slot1 and so we expect that to no match
    await expect(browser.locator('#slot1')).toHaveText(
      '/[locale]/nested/[foo]/[bar]/@slot1/[baz]/[qux]/page.tsx'
    )

    // we do not have a slot for the `[baz]/[qux]` dynamic segment in slot2 and so we expect the default page at `@slot2/` to be returned
    await expect(browser.locator('#slot2')).toHaveText(
      '/[locale]/nested/[foo]/[bar]/@slot2/default.tsx'
    )
  })
})
