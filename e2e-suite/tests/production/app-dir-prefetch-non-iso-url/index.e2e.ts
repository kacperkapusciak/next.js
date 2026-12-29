// Ported from test/production/app-dir-prefetch-non-iso-url/index.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('app-dir-prefetch-non-iso-url', () => {
  const next = createNextApp({
    source: 'test/production/app-dir-prefetch-non-iso-url/index.test.ts',
    setup: {
      files: {
        'next.config.js': fileRef('next.config.js'),
        app: fileRef('app'),
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should go to iso url', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.locator('#to-iso').click()
    await expect(browser.locator('#page')).toHaveText('/[slug]', { timeout: 30_000 })
  })

  test('should go to non-iso url', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.locator('#to-non-iso').click()
    await expect(browser.locator('#page')).toHaveText('/[slug]', { timeout: 30_000 })
  })
})
