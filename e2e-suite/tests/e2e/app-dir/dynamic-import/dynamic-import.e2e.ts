// Ported from test/e2e/app-dir/dynamic-import/dynamic-import.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('dynamic-import', () => {
  const next = createNextApp({ source: 'test/e2e/app-dir/dynamic-import/dynamic-import.test.ts' })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should render the dynamically imported component', async ({ browser }) => {
    await openPage(browser, next, '/')
    await expect(browser.locator('button').first()).toHaveText('submit')
  })
})
