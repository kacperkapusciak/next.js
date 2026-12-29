// Ported from test/e2e/pages-performance-mark/index.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

// This test case doesn't indicate rendering duplicate head in _document is valid,
// but it's a way to reproduce the performance mark crashing.
test.describe('pages performance mark', () => {
  const next = createNextApp({
    source: 'test/e2e/pages-performance-mark/index.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should render the page correctly without crashing with performance mark', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')
    await expect(browser.locator('h1').first()).toHaveText('home')
  })
})
