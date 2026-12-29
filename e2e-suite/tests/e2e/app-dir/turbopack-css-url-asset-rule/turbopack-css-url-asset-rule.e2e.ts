// Ported from test/e2e/app-dir/turbopack-css-url-asset-rule/turbopack-css-url-asset-rule.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

// The fixture configures `turbopack.rules`, which webpack doesn't read.
test.describe('turbopack-css-url-asset-rule', { skip: forceGate('turbopack') }, () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/turbopack-css-url-asset-rule/turbopack-css-url-asset-rule.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  async function expectImage(url: string) {
    const { pathname, search } = new URL(url)
    expect(pathname).toMatch(/^\/_next\/static\/(.+\/)?media\/logo\.\w+\.webp$/)
    const res = await fetch(next.url + pathname + search)
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('image/webp')
  }

  async function backgroundImageUrl(browser: Browser, selector: string) {
    const backgroundImage = await browser.evaluate<string>(
      `getComputedStyle(document.querySelector(${JSON.stringify(selector)})).backgroundImage`
    )
    // The computed value is resolved against the stylesheet URL.
    const match = /^url\("(.+)"\)$/.exec(backgroundImage)
    expect(match).not.toBeNull()
    return match![1]
  }

  test('rewrites a CSS url() matched by a `type: asset` rule to the emitted asset', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')
    await expectImage(await backgroundImageUrl(browser, '#queried'))
  })

  test('rewrites a CSS url() not matched by the rule to the emitted asset', async ({ browser }) => {
    await openPage(browser, next, '/')
    await expectImage(await backgroundImageUrl(browser, '#plain'))
  })

  test('resolves a JS import matched by the rule to the emitted asset URL', async ({ browser }) => {
    await openPage(browser, next, '/')
    await expectImage(await browser.evaluate<string>(`document.querySelector('#js-import').src`))
  })
})
