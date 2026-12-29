// Ported from test/e2e/next-image-legacy/trailing-slash/trailing-slash.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('Image Component Trailing Slash Tests', () => {
  const next = createNextApp({
    source: 'test/e2e/next-image-legacy/trailing-slash/trailing-slash.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should include trailing slash when trailingSlash is set on config file', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')
    const id = 'test1'

    // Poll for both dev and production modes since the legacy Image component
    // needs time to load and replace the initial placeholder data URL with the optimized image URL
    await expect
      .poll(
        () =>
          browser.evaluate(
            (imageId: string) => (document.getElementById(imageId) as HTMLImageElement).src,
            id
          ),
        { timeout: 3000 }
      )
      .toMatch(
        /\/_next\/image\/\?url=%2F_next%2Fstatic%2F(immutable%2F)?media%2Ftest(.+).jpg&w=828&q=75/
      )
  })
})
