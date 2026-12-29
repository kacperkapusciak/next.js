// Ported from test/e2e/middleware-shallow-link/index.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('browser-shallow-navigation', () => {
  const next = createNextApp({
    source: 'test/e2e/middleware-shallow-link/index.test.ts',
    setup: {
      files: {
        pages: fileRef('app/pages'),
        'middleware.js': fileRef('app/middleware.js'),
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should render the correct page', async ({ browser }) => {
    await openPage(browser, next, '/')

    /// do shallow push
    await browser.locator('[data-next-shallow-push]').click()
    await browser.locator('[data-next-page]').waitFor()

    // go to another page
    await browser.locator('[data-next-page]').click()
    await browser.locator('[data-next-shallow-replace]').waitFor()

    // do shadow replace
    await browser.locator('[data-next-shallow-replace]').click()
    await browser.locator('[data-go-back]').waitFor()

    // go back using history api
    await browser.locator('[data-go-back]').click()

    // get page h1
    await expect(browser.locator('h1')).toHaveText(/Content for page 1/, { timeout: 30_000 })
  })
})
