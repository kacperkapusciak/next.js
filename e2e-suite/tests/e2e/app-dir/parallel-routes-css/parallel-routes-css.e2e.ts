// Ported from test/e2e/app-dir/parallel-routes-css/parallel-routes-css.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('parallel-routes-catchall-css', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/parallel-routes-css/parallel-routes-css.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const getChildrenBackgroundColor = (browser: Browser) =>
    browser.evaluate(
      () => getComputedStyle(document.getElementById('main')!).backgroundColor
    )

  const getSlotBackgroundColor = (browser: Browser) =>
    browser.evaluate(
      () => getComputedStyle(document.getElementById('slot')!).backgroundColor
    )

  test('should properly load the Head content from multiple leaf segments', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')

    // the page background should be blue
    expect(await getChildrenBackgroundColor(browser)).toBe('rgb(0, 0, 255)')

    await expect(browser).toHaveTitle('Home Page')
    expect(await browser.locator('title').count()).toBe(1)

    // navigate to the page that matches a parallel route
    await browser.locator("[href='/nested']").click()
    await browser.locator('#slot').waitFor()

    // the slot's background color should be red
    expect(await getSlotBackgroundColor(browser)).toBe('rgb(255, 0, 0)')

    // the main element should either not exist or not be visible
    const mainDisplay = await browser.evaluate(() => {
      const main = document.querySelector('#main')
      return main ? getComputedStyle(main).display : null
    })
    expect(mainDisplay === null || mainDisplay === 'none').toBe(true)

    // the slot background should still be red on a fresh load
    await browser.reload()
    expect(await getSlotBackgroundColor(browser)).toBe('rgb(255, 0, 0)')

    // when we navigate from the route that matched the catch-all, we should see the CSS for the main element
    await browser.locator("[href='/']").click()
    await browser.locator('#main').waitFor()

    expect(await getChildrenBackgroundColor(browser)).toBe('rgb(0, 0, 255)')
  })
})
