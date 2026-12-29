// Ported from test/e2e/next-image-new/asset-prefix/asset-prefix.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev, isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('Image Component assetPrefix Tests', () => {
  const next = createNextApp({
    source: 'test/e2e/next-image-new/asset-prefix/asset-prefix.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should include assetPrefix when placeholder=blur during dev', async ({ browser }) => {
    if (!isNextDev) return
    await openPage(browser, next, '/')
    const id = 'test1'
    const bgImage = await browser.evaluate(
      `document.getElementById('${id}').style['background-image']`
    )
    if (isTurbopack) {
      expect(bgImage).toContain('data:image/svg+xml;')
    } else {
      expect(bgImage).toMatch(
        /\/_next\/image\?url=https%3A%2F%2Fexample\.vercel\.sh%2Fpre%2F_next%2Fstatic%2Fmedia%2Ftest(.+).jpg&w=8&q=70/
      )
    }
  })

  test('should use base64 data url with placeholder=blur during production', async ({
    browser,
  }) => {
    if (isNextDev) return
    await openPage(browser, next, '/')
    const id = 'test1'
    const bgImage = await browser.evaluate(
      `document.getElementById('${id}').style['background-image']`
    )
    expect(bgImage).toMatch('data:image/jpeg;base64')
  })

  test('should not log a deprecation warning about using `images.domains`', async ({ browser }) => {
    await openPage(browser, next, '/')
    const warningMessage =
      'The "images.domains" configuration is deprecated. Please use "images.remotePatterns" configuration instead.'
    expect(await next.get<string>('cliOutput')).not.toContain(warningMessage)
  })
})
