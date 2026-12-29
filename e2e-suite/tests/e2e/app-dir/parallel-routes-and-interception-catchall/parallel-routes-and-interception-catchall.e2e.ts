// Ported from test/e2e/app-dir/parallel-routes-and-interception-catchall/parallel-routes-and-interception-catchall.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('parallel-routes-and-interception-catchall', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/parallel-routes-and-interception-catchall/parallel-routes-and-interception-catchall.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // `toHaveText` collapses the line breaks this content is compared with.
  const childrenSlotText = (browser: Browser) =>
    browser.evaluate(() => document.querySelector<HTMLElement>('#children-slot')!.innerText)

  test('should render intercepted route and preserve other slots', async ({ browser }) => {
    await openPage(browser, next, '/')

    const homeContent = 'Home Page\n\nOpen cart\nOpen catch all'
    const slotContent = 'Slot Page'

    await expect.poll(() => childrenSlotText(browser)).toBe(homeContent)
    await expect(browser.locator('#slot-slot')).toHaveText(slotContent)

    // Check if navigation to modal route works
    await browser.locator('[href="/cart"]').click()
    await browser.locator('#cart-modal-intercept').waitFor()

    await expect(browser.locator('#cart-modal-intercept')).toHaveText('Cart Modal')

    // Children slot should still be the same
    await expect.poll(() => childrenSlotText(browser)).toBe(homeContent)
    await expect(browser.locator('#slot-slot')).toHaveText(slotContent)

    // Check if url matches even though it was intercepted.
    await expect(browser).toHaveURL(next.url + '/cart')

    // Trigger a refresh, this should load the normal page, not the modal.
    await browser.reload()
    await browser.locator('#cart-page').waitFor()
    await expect(browser.locator('#children-slot')).toHaveText('Cart Page')

    // Check if the url matches still.
    await expect(browser).toHaveURL(next.url + '/cart')
  })
})
