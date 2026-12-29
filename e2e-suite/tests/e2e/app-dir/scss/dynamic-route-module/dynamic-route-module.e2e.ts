// Ported from test/e2e/app-dir/scss/dynamic-route-module/dynamic-route-module.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'
import { computedCss } from '../../../../../support/page.ts'

// e2e has no `describe.each`; the titles are the ones Jest formats.
const variants = [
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
]

for (const { title, dependencies, nextConfig } of variants) {
  test.describe(`Dynamic Route CSS Module Usage (${title})`, () => {
    const next = createNextApp({
      source: 'test/e2e/app-dir/scss/dynamic-route-module/dynamic-route-module.test.ts',
      setup: { dependencies, nextConfig },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should apply styles correctly', async ({ browser }) => {
      await openPage(browser, next, '/post-1')

      expect(await computedCss(browser, '#my-div', 'background-color')).toBe('rgb(255, 0, 0)')
    })
  })
}
