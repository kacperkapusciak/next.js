// Ported from test/e2e/initial-ref/initial-ref.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('Initial Refs', () => {
  const next = createNextApp({
    source: 'test/e2e/initial-ref/initial-ref.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('Has correct initial ref values', async ({ browser }) => {
    await openPage(browser, next, '/')
    await expect(browser.locator('#ref-val')).toContainText('76px')
  })
})
