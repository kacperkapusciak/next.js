// Ported from test/e2e/app-dir/scss/hmr-module/hmr-module.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'
import { computedCss } from '../../../../../support/page.ts'
import { element } from '../../element.util.ts'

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
  test.describe(`Can hot reload CSS Module without losing state (${title})`, () => {
    const next = createNextApp({
      source: 'test/e2e/app-dir/scss/hmr-module/hmr-module.test.ts',
      setup: { dependencies, nextConfig },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test.describe('development only', { skip: !isNextDev && 'development only' }, () => {
      test('should update CSS color without remounting <input>', async ({ browser }) => {
        await openPage(browser, next, '/')

        const desiredText = 'hello world'
        await (await element(browser, '#text-input')).pressSequentially(desiredText)
        await expect(await element(browser, '#text-input')).toHaveValue(desiredText)

        await element(browser, '#verify-red')
        expect(await computedCss(browser, '#verify-red', 'color')).toBe('rgb(255, 0, 0)')

        await next.patchFile('pages/index.module.scss', (content) =>
          content!.replace('$var: red', '$var: purple')
        )

        await element(browser, '#verify-red')
        await expect
          .poll(() => computedCss(browser, '#verify-red', 'color'), { timeout: 3_000 })
          .toBe('rgb(128, 0, 128)')

        // ensure text remained
        await expect(await element(browser, '#text-input')).toHaveValue(desiredText)
      })
    })
  })
}
