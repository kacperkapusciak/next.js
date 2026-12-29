// Ported from test/e2e/app-dir/parallel-routes-catchall-slotted-non-catchalls/parallel-routes-catchall-slotted-non-catchalls.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('parallel-routes-catchall-slotted-non-catchalls', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/parallel-routes-catchall-slotted-non-catchalls/parallel-routes-catchall-slotted-non-catchalls.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should match default and dynamic segment paths before catch-all', async ({ browser }) => {
    await openPage(browser, next, '/en/catchall/page')

    // we have a top-level catch-all
    await expect(browser.locator('#children')).toHaveText('/[locale]/[[...catchAll]]/page.tsx')

    await openPage(browser, next, '/en/nested')

    // we're now at the /[locale]/nested segment, which overrides the top-level catch-all, and there is a page defined to be matched
    await expect(browser.locator('#nested-children')).toHaveText('/[locale]/nested/page.tsx')

    // since there is a default defined in @slot0, we expect that to match
    await expect(browser.locator('#slot0')).toHaveText('/[locale]/nested/@slot0/default.tsx')

    // since there is a default defined in @slot1, we expect that to match
    await expect(browser.locator('#slot1')).toHaveText('/[locale]/nested/@slot1/default.tsx')

    await openPage(browser, next, '/en/nested/foo')

    // we're now at the /[locale]/nested/foo segment, which overrides the top-level catch-all, and there is a default page there to be matched
    await expect(browser.locator('#nested-children')).toHaveText('/[locale]/nested/default.tsx')

    // since there is a page defined in @slot0/foo, we expect that to match
    await expect(browser.locator('#slot0')).toHaveText('/[locale]/nested/@slot0/foo/page.tsx')

    // since there is a default defined in @slot1 and no page defined in @slot1/foo, we expect the default page to be matched
    await expect(browser.locator('#slot1')).toHaveText('/[locale]/nested/@slot1/default.tsx')

    await openPage(browser, next, '/en/nested/bar')

    // we're now at the /[locale]/nested/bar segment, which overrides the top-level catch-all, and there is a default page there to be matched
    await expect(browser.locator('#nested-children')).toHaveText('/[locale]/nested/default.tsx')

    // since there is a page defined in @slot0/bar, we expect that to match
    await expect(browser.locator('#slot0')).toHaveText('/[locale]/nested/@slot0/bar/page.tsx')

    // since there is a default defined in @slot1 and no page defined in @slot1/bar, we expect the default page to be matched
    await expect(browser.locator('#slot1')).toHaveText('/[locale]/nested/@slot1/default.tsx')

    await openPage(browser, next, '/en/nested/baz')

    // we're now at the /[locale]/nested/baz segment, which overrides the top-level catch-all, and there is a default page there to be matched
    await expect(browser.locator('#nested-children')).toHaveText('/[locale]/nested/default.tsx')

    // since there is a default defined in @slot0 and no page defined in @slot0/baz, we expect the default page to be matched
    await expect(browser.locator('#slot0')).toHaveText('/[locale]/nested/@slot0/default.tsx')

    // since there is a page defined in @slot1/baz, we expect that to match
    await expect(browser.locator('#slot1')).toHaveText('/[locale]/nested/@slot1/baz/page.tsx')

    await openPage(browser, next, '/en/nested/qux')

    // we do not have any /qux in any of the slots inside nested, so back to matching with top-level catch-all
    await expect(browser.locator('#children')).toHaveText('/[locale]/[[...catchAll]]/page.tsx')
  })
})
