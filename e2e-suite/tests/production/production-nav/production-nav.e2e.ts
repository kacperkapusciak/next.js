// Ported from test/production/production-nav/production-nav.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../support/gate.ts'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

const hasElement = (browser: Browser, selector: string) =>
  browser.evaluate((target: string) => !!document.querySelector(target), selector)

test.describe('Production Usage', () => {
  // TODO(deploy-test-completion): Re-enable this suite in deploy mode.
  // No deploy-specific incompatibility is documented.
  test.describe('production mode', { skip: forceGate('!deploy') }, () => {
    const next = createNextApp({
      source: 'test/production/production-nav/production-nav.test.ts',
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should navigate forward and back correctly', async ({ browser }) => {
      await openPage(browser, next, '/')
      await browser.evaluate('window.beforeNav = true')
      await browser.locator('#to-another').click()
      // waitForElement doesn't seem to work properly in safari 10
      await expect.poll(() => hasElement(browser, '#to-index'), { timeout: 3_000 }).toBe(true)
      expect(await browser.evaluate('window.beforeNav === true')).toBe(true)
      await browser.locator('#to-index').click()
      await expect.poll(() => hasElement(browser, '#to-another'), { timeout: 3_000 }).toBe(true)
      expect(await browser.evaluate('window.beforeNav === true')).toBe(true)
    })
  })
})
