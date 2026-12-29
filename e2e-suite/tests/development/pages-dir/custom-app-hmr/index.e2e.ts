// Ported from test/development/pages-dir/custom-app-hmr/index.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('custom-app-hmr', () => {
  const next = createNextApp({
    source: 'test/development/pages-dir/custom-app-hmr/index.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should not do full reload when simply editing _app.js', async ({ browser }) => {
    const customAppFilePath = 'pages/_app.js'
    await openPage(browser, next, '/')
    await browser.evaluate('window.hmrConstantValue = "should-not-change"')

    const expectHeading = (text: string) =>
      expect(async () => {
        const heading = browser.locator('h1').first()
        await heading.waitFor({ timeout: 5_000 })
        expect(await heading.textContent()).toBe(text)

        // Should keep the value on window, which indicates there's no full reload
        const hmrConstantValue = await browser.evaluate('window.hmrConstantValue')
        expect(hmrConstantValue).toBe('should-not-change')
      }).toPass({ timeout: 30_000 })

    const customAppContent = await next.call<string>('readFile', customAppFilePath)
    const newCustomAppContent = customAppContent.replace('hmr text origin', 'hmr text changed')
    await next.patchFile(customAppFilePath, newCustomAppContent)

    await expectHeading('hmr text changed')

    await next.patchFile(customAppFilePath, customAppContent)
    await expectHeading('hmr text origin')
  })
})
