// Ported from test/e2e/app-dir/scss/nested-global/nested-global.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'

async function getColor(browser: Browser, selector: string) {
  await browser.locator(selector).waitFor({ timeout: 5000 })
  return browser.evaluate(
    (target: string) => getComputedStyle(document.querySelector(target)!).color,
    selector
  )
}

// e2e has no `describe.each`; the titles are the ones Jest formats.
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
  test.describe(`Nested @import() Global Support (${title})`, () => {
    const next = createNextApp({
      source: 'test/e2e/app-dir/scss/nested-global/nested-global.test.ts',
      setup: { dependencies, nextConfig },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should render the page', async ({ browser }) => {
      await openPage(browser, next, '/')
      expect(await getColor(browser, '.red-text')).toBe('rgb(255, 0, 0)')
      expect(await getColor(browser, '.blue-text')).toBe('rgb(0, 0, 255)')
    })
  })
}
