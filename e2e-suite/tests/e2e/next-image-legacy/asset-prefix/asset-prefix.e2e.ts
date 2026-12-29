// Ported from test/e2e/next-image-legacy/asset-prefix/asset-prefix.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

const readBackgroundImage = (browser: Browser, id: string) =>
  browser.evaluate((id: string) => document.getElementById(id)!.style.backgroundImage, id)

test.describe('Legacy Image Component assetPrefix Tests', () => {
  const next = createNextApp({
    source: 'test/e2e/next-image-legacy/asset-prefix/asset-prefix.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should include assetPrefix when placeholder=blur during dev', async ({ browser }) => {
    if (!isNextDev) return
    await openPage(browser, next, '/')
    const bgImage = await readBackgroundImage(browser, 'test1')
    if (next.isTurbopack) {
      expect(bgImage).toContain('data:image/jpeg;')
    } else {
      expect(bgImage).toMatch(
        /\/_next\/image\?url=https%3A%2F%2Fexample.com%2Fpre%2F_next%2Fstatic%2Fmedia%2Ftest(.+).jpg&w=8&q=70/
      )
    }
  })

  test('should use base64 data url with placeholder=blur during production', async ({
    browser,
  }) => {
    if (isNextDev) return
    await openPage(browser, next, '/')
    const bgImage = await readBackgroundImage(browser, 'test1')
    expect(bgImage).toMatch('data:image/jpeg;base64')
  })
})
