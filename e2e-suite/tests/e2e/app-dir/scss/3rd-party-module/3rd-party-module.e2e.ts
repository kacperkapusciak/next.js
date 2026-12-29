// Ported from test/e2e/app-dir/scss/3rd-party-module/3rd-party-module.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'

async function backgroundColor(browser: Browser, selector: string) {
  await browser.locator(selector).waitFor({ timeout: 5_000 })
  return browser.evaluate(
    (target: string) => getComputedStyle(document.querySelector(target)!).backgroundColor,
    selector
  )
}

for (const { title, dependencies, nextConfig } of [
  { title: '{"sass": "1.54.0"}', dependencies: { sass: '1.54.0' }, nextConfig: undefined },
  {
    title: '{"sass-embedded": "1.75.0"}',
    dependencies: { 'sass-embedded': '1.75.0' },
    nextConfig: {
      sassOptions: {
        implementation: 'sass-embedded',
      },
    },
  },
]) {
  test.describe(`3rd Party CSS Module Support (${title})`, () => {
    const next = createNextApp({
      source: 'test/e2e/app-dir/scss/3rd-party-module/3rd-party-module.test.ts',
      setup: { dependencies, nextConfig },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should render the module', async ({ browser }) => {
      await openPage(browser, next, '/')
      // Bar
      expect(await backgroundColor(browser, '#verify-div .bar')).toBe('rgb(0, 0, 255)')

      // Baz
      expect(await backgroundColor(browser, '#verify-div .baz')).toBe('rgb(0, 0, 255)')

      // Lol
      expect(await backgroundColor(browser, '#verify-div .lol')).toBe('rgb(255, 0, 0)')

      // Lel
      expect(await backgroundColor(browser, '#verify-div .lel')).toBe('rgb(0, 128, 0)')
    })
  })
}
