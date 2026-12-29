// Ported from test/e2e/css-features/css-modules-ordering.global.test.ts
import { AsyncResource } from 'node:async_hooks'
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { forceGate } from '../../../support/gate.ts'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { computedCss } from '../../../support/page.ts'

test.describe('Ordering with Global CSS and Modules', () => {
  for (const useLightningcss of [true, false]) {
    test.describe(`useLightningcss(${useLightningcss})`, () => {
      const next = createNextApp({
        source: 'test/e2e/css-features/css-modules-ordering.global.test.ts',
        setup: {
          files: fileRef('fixtures/global-and-module-ordering'),
          nextConfig: {
            experimental: {
              useLightningcss,
            },
          },
        },
      })
      test.beforeAll(() => next.start())
      test.afterAll(() => next.stop())

      test('should not execute scripts in any order', { skip: forceGate('dev') }, async () => {
        const content = await (await fetch(next.url + '/')).text()
        const $ = cheerio.load(content)

        let asyncCount = 0
        let totalCount = 0
        for (const script of $('script').toArray()) {
          ++totalCount
          if ('async' in (script as unknown as { attribs: object }).attribs) {
            ++asyncCount
          }
        }

        expect(asyncCount).toBe(0)
        expect(totalCount).not.toBe(0)
      })

      test('should have the correct color (css ordering)', async ({ browser }) => {
        await openPage(browser, next, '/')

        expect(await computedCss(browser, '#blueText', 'color')).toBe('rgb(0, 0, 255)')
      })

      test(
        'should have the correct color (css ordering) during hot reloads',
        { skip: forceGate('dev') },
        async ({ browser }) => {
          await openPage(browser, next, '/')

          expect(await computedCss(browser, '#blueText', 'color')).toBe('rgb(0, 0, 255)')
          expect(await computedCss(browser, '#yellowText', 'color')).toBe('rgb(255, 255, 0)')

          await next.patchFile(
            'pages/index.module.css',
            (c) => (c ?? '').replace('color: yellow;', 'color: rgb(1, 1, 1);'),
            // `patchFile` calls back from the host's message handler. The browser
            // only works in this test's own async context.
            AsyncResource.bind(async () => {
              await expect
                .poll(() => computedCss(browser, '#yellowText', 'color'), { timeout: 3_000 })
                .toBe('rgb(1, 1, 1)')
              await expect
                .poll(() => computedCss(browser, '#blueText', 'color'), { timeout: 3_000 })
                .toBe('rgb(0, 0, 255)')
            })
          )
        }
      )

      test('should have compiled successfully', { skip: forceGate('start') }, async () => {
        expect(await next.get<string>('cliOutput')).toMatch(/Compiled successfully/)
      })
    })
  }
})
