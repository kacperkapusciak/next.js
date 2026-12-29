// Ported from test/production/route-load-cancel-css/route-load-cancel-css.test.ts
import { setTimeout as waitFor } from 'node:timers/promises'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../support/gate.ts'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('route cancel via CSS', () => {
  // TODO(deploy-test-completion): Re-enable this suite in deploy mode.
  // No deploy-specific incompatibility is documented.
  test.describe('production mode', { skip: forceGate('!deploy') }, () => {
    const next = createNextApp({
      source: 'test/production/route-load-cancel-css/route-load-cancel-css.test.ts',
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should cancel slow page loads on re-navigation', async ({ browser }) => {
      await openPage(browser, next, '/')

      await browser.locator('#link-1').click()
      await waitFor(3000)
      expect(await browser.evaluate(() => !!document.querySelector('#page-text'))).toBeFalsy()

      await browser.locator('#link-2').click()
      const text2 = browser.locator('#page-text')
      await text2.waitFor({ timeout: 5_000 })
      await expect(async () => {
        expect(await text2.textContent()).toMatch(/2/)
        expect(await browser.evaluate('window.routeCancelled ?? null')).toBe('yes')
      }).toPass({ timeout: 3_000 })
    })
  })
})
