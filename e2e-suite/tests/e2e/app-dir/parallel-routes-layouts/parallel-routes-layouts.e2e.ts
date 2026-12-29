// Ported from test/e2e/app-dir/parallel-routes-layouts/parallel-routes-layouts.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('parallel-routes-layouts', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/parallel-routes-layouts/parallel-routes-layouts.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should properly render layouts for multiple slots', async ({ browser }) => {
    await openPage(browser, next, '/nested')

    let layouts = await getLayoutHeadings(browser)
    expect(layouts).toHaveLength(4)
    expect(layouts).toEqual(
      expect.arrayContaining(['Root Layout', 'Nested Layout', '@foo Layout', '@bar Layout'])
    )

    // ensure nested/page is showing its contents
    await expect(browser.locator('#nested-children')).toHaveText('Hello from Nested')

    // Ensure each slot is showing its contents
    await expect(browser.locator('#foo-children')).toHaveText('Foo Slot')
    await expect(browser.locator('#bar-children')).toHaveText('Bar Slot')

    // Navigate to a subroute that only has a match for the @foo slot
    await browser.locator('[href="/nested/subroute"]').click()
    await expect(async () => {
      // the bar slot has a match for the subroute, so we expect it to be rendered
      expect(await browser.locator('#bar-children').textContent()).toBe('Subroute')

      // We still expect the previous active slots to be visible until reload even if they don't match
      layouts = await getLayoutHeadings(browser)
      expect(layouts).toEqual(
        expect.arrayContaining(['Root Layout', 'Nested Layout', '@foo Layout', '@bar Layout'])
      )

      expect(await browser.locator('#foo-children').textContent()).toBe('Foo Slot')

      expect(await browser.locator('#nested-children').textContent()).toBe('Hello from Nested')
    }).toPass({ timeout: 3_000, intervals: [500] })

    // Trigger a reload, which will clear the previous active slots and show the ones that explicitly have matched
    await browser.reload()

    layouts = await getLayoutHeadings(browser)

    // the foo slot does not match on the subroute, so we don't expect the layout or page to be rendered
    expect(layouts).toHaveLength(3)
    expect(layouts).toEqual(
      expect.arrayContaining(['Root Layout', 'Nested Layout', '@bar Layout'])
    )

    // we should now see defaults being rendered for both the page & foo slots
    await expect(browser.locator('#nested-children')).toHaveText('default page')
    await expect(browser.locator('#foo-slot')).toHaveText('@foo default')

    // Leaving the layout that owns the slots removes its entire parallel route
    // subtree instead of preserving any of its previously active slots.
    await browser.locator('[href="/"]').click()
    await expect(async () => {
      expect(await browser.locator('#home').textContent()).toBe('Hello World')
      expect(await browser.locator('#nested-children').isVisible()).toBe(false)
      expect(await browser.locator('#foo-slot').isVisible()).toBe(false)
      expect(await browser.locator('#bar-slot').isVisible()).toBe(false)
    }).toPass({ timeout: 3_000, intervals: [500] })
  })
})

function getLayoutHeadings(browser: Browser) {
  return browser.locator('h1').allTextContents()
}
