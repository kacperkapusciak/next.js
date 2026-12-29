// Ported from test/e2e/app-dir/next-script/next-script.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('Script component with crossOrigin props', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/next-script/next-script.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should be set crossOrigin also in preload link tag', async ({ browser }) => {
    await openPage(browser, next, '/')

    await expect(
      browser.locator('link[href="https://code.jquery.com/jquery-3.7.1.min.js"]').first()
    ).toHaveAttribute('crossorigin', 'use-credentials')
  })
})
