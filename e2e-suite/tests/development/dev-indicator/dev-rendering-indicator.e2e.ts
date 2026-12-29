// Ported from test/development/dev-indicator/dev-rendering-indicator.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

interface IndicatorWindow {
  checkInterval: ReturnType<typeof setInterval>
  showedIndicator: boolean
}

const installCheckVisible = (browser: Browser) =>
  browser.evaluate(() => {
    const page = window as unknown as IndicatorWindow
    page.checkInterval = setInterval(function () {
      const root = document.querySelector('nextjs-portal')!.shadowRoot!
      const statusElement = root.querySelector('[data-indicator-status]')
      const badge = root.querySelector('[data-next-badge]')
      const status = badge ? badge.getAttribute('data-status') : null

      // Check if we're showing any status (rendering, compiling, etc.)
      page.showedIndicator =
        page.showedIndicator || statusElement !== null || Boolean(status && status !== 'none')
      if (page.showedIndicator) clearInterval(page.checkInterval)
    }, 5)
    return null
  })

test.describe('Dev Rendering Indicator', () => {
  const next = createNextApp({
    source: 'test/development/dev-indicator/dev-rendering-indicator.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('Shows rendering indicator when navigating between pages', async ({ browser }) => {
    // Ensure both pages are built first so that we don't confuse it with build indicator
    await Promise.all([fetch(next.url + '/app/rendering/a'), fetch(next.url + '/app/rendering/b')])
    await openPage(browser, next, '/app/rendering/a')
    await installCheckVisible(browser)
    await browser.evaluate('window.showedIndicator = false')

    await browser.locator('[href="/app/rendering/b"]').first().click()
    await browser.locator('[href="/app/rendering/a"]').first().waitFor({ timeout: 5_000 })

    const showedRenderingIndicator = await browser.evaluate<boolean>('window.showedIndicator')
    expect({ showedRenderingIndicator }).toEqual({
      showedRenderingIndicator: true,
    })
  })
})
