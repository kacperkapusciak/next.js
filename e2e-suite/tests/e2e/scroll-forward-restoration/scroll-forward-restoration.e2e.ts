// Ported from test/e2e/scroll-forward-restoration/scroll-forward-restoration.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('Scroll Forward Restoration Support', () => {
  const next = createNextApp({
    source: 'test/e2e/scroll-forward-restoration/scroll-forward-restoration.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should restore the scroll position on navigating forward', async ({ browser }) => {
    const getHtml = () => browser.evaluate(() => document.documentElement.innerHTML)

    await openPage(browser, next, '/another')
    await browser.locator('#to-index').click()

    await expect.poll(getHtml, { timeout: 3_000 }).toContain('the end')

    await browser.evaluate(`document.querySelector('#to-another').scrollIntoView()`)
    const scrollRestoration = await browser.evaluate(() => window.history.scrollRestoration)

    expect(scrollRestoration).toBe('manual')

    const scrollX = Math.floor(await browser.evaluate(() => window.scrollX))
    const scrollY = Math.floor(await browser.evaluate(() => window.scrollY))

    expect(scrollX).not.toBe(0)
    expect(scrollY).not.toBe(0)

    await browser.evaluate('window.history.back()')

    await expect.poll(getHtml, { timeout: 3_000 }).toContain('hi from another')

    await browser.evaluate('window.didHydrate = false')
    await browser.evaluate('window.history.forward()')

    await expect
      .poll(() => browser.evaluate('window.didHydrate'), { timeout: 3_000 })
      .toBe(true)

    const newScrollX = Math.floor(await browser.evaluate(() => window.scrollX))
    const newScrollY = Math.floor(await browser.evaluate(() => window.scrollY))

    expect(scrollX).toBe(newScrollX)
    expect(scrollY).toBe(newScrollY)
  })
})
