// Ported from test/production/render-error-on-top-level-error/render-error-on-top-level-error.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../support/gate.ts'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

const source =
  'test/production/render-error-on-top-level-error/render-error-on-top-level-error.test.ts'

test.describe('Top Level Error', () => {
  test.describe('production mode', () => {
    // TODO(deploy-test-completion): Re-enable this suite in deploy mode.
    // No deploy-specific incompatibility is documented.
    test.describe('with getInitialProps', { skip: forceGate('!deploy') }, () => {
      const next = createNextApp({ source, setup: { files: fileRef('with-get-initial-props') } })
      test.beforeAll(() => next.start())
      test.afterAll(() => next.stop())

      test('should render error page with getInitialProps', async ({ browser }) => {
        await openPage(browser, next, '/')
        const text = browser.locator('#error-p')
        await text.waitFor({ timeout: 10_000 })
        await expect(text).toHaveText('Error Rendered with: top level error')
      })
    })

    // TODO(deploy-test-completion): Re-enable this suite in deploy mode.
    // No deploy-specific incompatibility is documented.
    test.describe('without getInitialProps', { skip: forceGate('!deploy') }, () => {
      const next = createNextApp({ source, setup: { files: fileRef('without-get-initial-props') } })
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
})
