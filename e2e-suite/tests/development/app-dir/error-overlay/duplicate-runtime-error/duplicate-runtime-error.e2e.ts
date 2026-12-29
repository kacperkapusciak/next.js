// Ported from test/development/app-dir/error-overlay/duplicate-runtime-error/duplicate-runtime-error.test.ts
import { setTimeout } from 'node:timers/promises'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'

test.describe('duplicate-runtime-error', () => {
  const next = createNextApp({
    source:
      'test/development/app-dir/error-overlay/duplicate-runtime-error/duplicate-runtime-error.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should not rerender the overlay for the same runtime error', async ({ browser }) => {
    await openPage(browser, next, '/')
    const badge = browser.locator('[data-next-badge]')
    await badge.waitFor({ timeout: 5_000 })

    // Wait until the badge is showing "errored"
    await expect(badge).toHaveAttribute('data-error', 'true', { timeout: 3_000 })

    // Still present the same value after a while without re-rendersw.
    // Should always display the badge, should not re-render by hiding it again
    for (let i = 0; i < 40; i++) {
      const errorProp = await badge.getAttribute('data-error')

      expect(errorProp).toBe('true')
      await setTimeout(50)
    }
  })
})
