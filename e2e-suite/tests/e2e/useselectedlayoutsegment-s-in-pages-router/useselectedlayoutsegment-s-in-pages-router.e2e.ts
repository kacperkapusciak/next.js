// Ported from test/e2e/useselectedlayoutsegment-s-in-pages-router/useselectedlayoutsegment-s-in-pages-router.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('useSelectedLayoutSegment(s) in Pages Router', () => {
  const next = createNextApp({
    source:
      'test/e2e/useselectedlayoutsegment-s-in-pages-router/useselectedlayoutsegment-s-in-pages-router.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('Should render with `useSelectedLayoutSegment(s) hooks', async ({ browser }) => {
    await openPage(browser, next, '/')

    await browser.locator('#hello-world').waitFor({ timeout: 10_000 })
    await expect(browser.locator('#hello-world')).toHaveText('Hello World')
  })
})
