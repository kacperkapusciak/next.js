// Ported from test/e2e/next-image-legacy/image-from-node-modules/image-from-node-modules.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('Image Component Tests for node_modules', () => {
  const next = createNextApp({
    source: 'test/e2e/next-image-legacy/image-from-node-modules/image-from-node-modules.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should apply image config for node_modules', async ({ browser }) => {
    await openPage(browser, next, '/image-from-node-modules')
    await expect(browser.locator('#image-from-node-modules')).toHaveAttribute(
      'src',
      /i\.imgur\.com/
    )
  })
})
