// Ported from test/e2e/app-dir/temporary-references/temporary-references.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('temporary-references', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/temporary-references/temporary-references.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.each(['edge', 'node'])(
    'should return the same object that was sent to the action (%s)',
    async (runtime, { browser }) => {
      await openPage(browser, next, '/' + runtime)
      await expect(browser.locator('p').first()).toHaveText('initial')

      await browser.locator('button').first().click()

      await expect(browser.locator('p').first()).toHaveText('identical', { timeout: 3000 })
    }
  )
})
