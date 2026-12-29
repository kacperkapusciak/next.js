// Ported from test/e2e/app-dir/scss/unused/unused.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../../support/gate.ts'
import { createNextApp } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'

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
  // Jest gives both groups the title "unused scss", which e2e rejects as a duplicate.
  test.describe(`unused scss (${title})`, () => {
    test.describe('Body is not hidden when unused ($dependencies)', () => {
      const next = createNextApp({
        source: 'test/e2e/app-dir/scss/unused/unused.test.ts',
        setup: { dependencies, nextConfig },
      })
      test.beforeAll(() => next.start())
      test.afterAll(() => next.stop())

      test('should have body visible', async ({ browser }) => {
        await openPage(browser, next, '/')
        const currentDisplay = await browser.evaluate(
          `window.getComputedStyle(document.querySelector('body')).display`
        )
        expect(currentDisplay).toBe('block')
      })
    })

    // This test introduces a syntax error after startup and requires HMR.
    test.describe(
      'Body is not hidden when broken in Development',
      { skip: forceGate('dev') },
      () => {
        const next = createNextApp({
          source: 'test/e2e/app-dir/scss/unused/unused.test.ts',
          setup: { dependencies, nextConfig },
        })
        test.beforeAll(() => next.start())
        test.afterAll(() => next.stop())

        test('should have body visible', async ({ browser }) => {
          await next.patchFile('pages/index.js', (contents) =>
            contents!.replace('<div />', '<div>')
          )

          await openPage(browser, next, '/')
          const currentDisplay = await browser.evaluate(
            `window.getComputedStyle(document.querySelector('body')).display`
          )
          expect(currentDisplay).toBe('block')
        })
      }
    )
  })
}
