// Ported from test/e2e/next-image-new/trailing-slash/trailing-slash.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('Image Component Trailing Slash Tests', () => {
  const next = createNextApp({
    source: 'test/e2e/next-image-new/trailing-slash/trailing-slash.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should include trailing slash', async ({ browser }) => {
    await openPage(browser, next, '/')
    const id = 'test1'
    await expect
      .poll(() => browser.evaluate<string>(`document.getElementById('${id}').src`), {
        timeout: 3_000,
      })
      .toMatch(
        /\/_next\/image\/\?url=%2F_next%2Fstatic%2F(immutable%2F)?media%2Ftest(.+).jpg&w=828&q=75/
      )
  })
})
