// Ported from test/e2e/app-dir/remove-console/remove-console.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../../support/open.ts'

test.describe('remove-console', () => {
  const next = createNextApp({ source: 'test/e2e/app-dir/remove-console/remove-console.test.ts' })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should remove console.log', async ({ browser }) => {
    await openPage(browser, next, '/', { recordLogs: true })
    await expect(browser.locator('p').first()).toHaveText('hello client')

    const logs = await browserLogs(browser)

    expect(logs).not.toContain(
      expect.objectContaining({
        source: 'log',
        message: 'MY LOG MESSAGE',
      })
    )
    expect(logs).toContain(
      expect.objectContaining({
        source: 'error',
        message: 'MY ERROR MESSAGE',
      })
    )
  })
})
