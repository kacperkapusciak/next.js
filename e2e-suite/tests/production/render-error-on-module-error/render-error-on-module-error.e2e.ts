// Ported from test/production/render-error-on-module-error/render-error-on-module-error.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../support/gate.ts'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('Module Init Error', () => {
  // TODO(deploy-test-completion): Re-enable this suite in deploy mode.
  // No deploy-specific incompatibility is documented.
  test.describe('production mode', { skip: forceGate('!deploy') }, () => {
    const next = createNextApp({
      source: 'test/production/render-error-on-module-error/render-error-on-module-error.test.ts',
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should render error page', async ({ browser }) => {
      await openPage(browser, next, '/')
      const text = browser.locator('#error-p')
      await text.waitFor({ timeout: 10_000 })
      await expect(text).toHaveText('Error Rendered')
    })
  })
})
