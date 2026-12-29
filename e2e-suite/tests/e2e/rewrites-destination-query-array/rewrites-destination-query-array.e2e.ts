// Ported from test/e2e/rewrites-destination-query-array/rewrites-destination-query-array.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('rewrites destination query', () => {
  const next = createNextApp({
    source:
      'test/e2e/rewrites-destination-query-array/rewrites-destination-query-array.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should contain all values passed in param as array', async ({ browser }) => {
    await openPage(browser, next, '/some-page')
    await expect(browser.locator('#items')).toHaveText('1,2')
  })
})
