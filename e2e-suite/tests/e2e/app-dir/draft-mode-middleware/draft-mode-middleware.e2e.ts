// Ported from test/e2e/app-dir/draft-mode-middleware/draft-mode-middleware.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

// TODO(deploy-test-completion): Re-enable this suite in deploy mode.
// It likely asserts local CLI or runtime output that deploy tests do not expose.
test.describe('app-dir - draft-mode-middleware', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/draft-mode-middleware/draft-mode-middleware.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should be able to enable draft mode with middleware present', async ({ browser }) => {
    await openPage(browser, next, '/api/draft?secret=secret-token&slug=preview-page')

    await expect
      .poll(() => next.get<string>('cliOutput'), { timeout: 3_000 })
      .toContain('draftMode().isEnabled from middleware: true')

    await openPage(browser, next, new URL('/preview-page', next.url).toString(), {
      waitHydration: false,
    })
    await expect(browser.locator('h1').first()).toHaveText('draft')
  })

  test('should be able to disable draft mode with middleware present', async ({ browser }) => {
    await openPage(browser, next, '/api/disable-draft')
    await expect
      .poll(() => next.get<string>('cliOutput'), { timeout: 3_000 })
      .toContain('draftMode().isEnabled from middleware: false')

    await openPage(browser, next, new URL('/preview-page', next.url).toString(), {
      waitHydration: false,
    })
    await expect(browser.locator('h1').first()).toHaveText('none')
  })
})
