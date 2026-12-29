// Ported from test/development/app-dir/devtool-copy-button/devtool-copy-button.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('app-dir - devtool-copy-button', () => {
  const next = createNextApp({
    source: 'test/development/app-dir/devtool-copy-button/devtool-copy-button.test.ts',
    setup: {
      env: {
        NODE_OPTIONS: '--inspect',
        DEBUG: '1',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should has inspect url copy button', async ({ browser }) => {
    await openPage(browser, next, '/')
    const button = browser.locator('[data-nextjs-data-runtime-error-copy-devtools-url]').first()
    await button.waitFor()
    await expect(button).toHaveAttribute('aria-label', 'Copy DevTools URL for Chrome')
  })
})
