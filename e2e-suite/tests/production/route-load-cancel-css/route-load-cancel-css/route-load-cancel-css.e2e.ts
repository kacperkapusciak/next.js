// Ported from test/production/route-load-cancel-css/route-load-cancel-css/route-load-cancel-css.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('route cancel via CSS', () => {
  const next = createNextApp({
    source:
      'test/production/route-load-cancel-css/route-load-cancel-css/route-load-cancel-css.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should cancel slow page loads on re-navigation', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.evaluate(`(function() {
      window.routeChangeStarted = false
      window.next.router.events.on('routeChangeStart', function(url) {
        if (url === '/page1') {
          window.routeChangeStarted = true
        }
      })
    })()`)

    await browser.locator('#link-1').click()
    await expect
      .poll(() => browser.evaluate('window.routeChangeStarted === true'), { timeout: 60_000 })
      .toBe(true)
    await browser.locator('#link-2').click()

    await expect(async () => {
      expect(await browser.locator('#page-text').textContent()).toMatch(/2/)
      expect(await browser.evaluate('window.routeCancelled')).toBe('yes')
    }).toPass({ timeout: 3_000 })
  })
})
