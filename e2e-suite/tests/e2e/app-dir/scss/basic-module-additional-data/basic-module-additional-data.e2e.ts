// Ported from test/e2e/app-dir/scss/basic-module-additional-data/basic-module-additional-data.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'

const sassOptions = {
  additionalData: `
    $var: red;
  `,
}

// e2e has no `describe.each`; the titles are the ones Jest formats.
for (const { title, dependencies, nextConfig } of [
  {
    title: '{"sass": "1.54.0"}',
    dependencies: { sass: '1.54.0' },
    nextConfig: { sassOptions },
  },
  {
    title: '{"sass-embedded": "1.75.0"}',
    dependencies: { 'sass-embedded': '1.75.0' },
    nextConfig: {
      sassOptions: {
        ...sassOptions,
        implementation: 'sass-embedded',
      },
    },
  },
]) {
  test.describe(`Basic Module Additional Data Support (${title})`, () => {
    const next = createNextApp({
      source:
        'test/e2e/app-dir/scss/basic-module-additional-data/basic-module-additional-data.test.ts',
      setup: { dependencies, nextConfig },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should render the module', async ({ browser }) => {
      await openPage(browser, next, '/')
      await browser.locator('#verify-red').waitFor({ timeout: 5000 })
      expect(
        await browser.evaluate(() => getComputedStyle(document.querySelector('#verify-red')!).color)
      ).toBe('rgb(255, 0, 0)')
    })
  })
}
