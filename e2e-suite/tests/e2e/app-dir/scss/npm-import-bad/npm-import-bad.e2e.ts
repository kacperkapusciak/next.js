// Ported from test/e2e/app-dir/scss/npm-import-bad/npm-import-bad.test.ts
// Sandbox: webpack
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev, isTurbopack } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'
import { expectInlineSnapshot, overlay } from '../../../../../support/overlay.ts'

const isRspack = Boolean(process.env.NEXT_RSPACK)

test.describe('CSS Import from node_modules', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/scss/npm-import-bad/npm-import-bad.test.ts',
    setup: {
      skipStart: !isNextDev,
      dependencies: { sass: '1.54.0' },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (!isNextDev) {
    test('should fail the build', { timeout: 240_000 }, async () => {
      expect(
        await next.call('start').then(
          () => 'started',
          () => 'failed'
        )
      ).toBe('failed')
      const cliOutput = await next.get('cliOutput')

      if (isRspack) {
        expect(cliOutput).toMatch(/RspackResolver\(NotFound\(\\?"nprogress\/nprogress.css\\?"\)\)/)
      } else {
        expect(cliOutput).toMatch(/Can't resolve '[^']*?nprogress[^']*?'/)
      }
      expect(cliOutput).toMatch(/Build failed|Build error occurred/)
    })
  } else {
    test('should show a build error', async ({ browser }) => {
      await openPage(browser, next, '/')

      await overlay(browser).waitForRedbox()
      const errorSource = await overlay(browser).getRedboxSource()

      if (isTurbopack) {
        await expectInlineSnapshot(
          errorSource,
          `
         "./styles/global.scss (1:9)
         Error: Module not found: Can't resolve 'nprogress/nprogress.css'
         > 1 | @import 'nprogress/nprogress.css';
             |         ^
           2 |

         Import trace:
           Browser:
             ./styles/global.scss.css
             ./pages/_app.js

         https://nextjs.org/docs/messages/module-not-found"
        `
        )
      } else if (isRspack) {
        await expectInlineSnapshot(
          errorSource,
          `
         "./node_modules/.pnpm/next@file+..+next-repo-8fa5cfcca6029b56fbac0f566cc3851341e4c064ae33fb2a225547c1fab39f23+packa_apujtevk23v6mt6lxsvypt6azu/node_modules/next/dist/build/webpack/loaders/css-loader/src/index.js??ruleSet[1].rules[9].oneOf[14].use[1]!./node_modules/.pnpm/next@file+..+next-repo-8fa5cfcca6029b56fbac0f566cc3851341e4c064ae33fb2a225547c1fab39f23+packa_apujtevk23v6mt6lxsvypt6azu/node_modules/next/dist/build/webpack/loaders/postcss-loader/src/index.js??ruleSet[1].rules[9].oneOf[14].use[2]!./node_modules/.pnpm/next@file+..+next-repo-8fa5cfcca6029b56fbac0f566cc3851341e4c064ae33fb2a225547c1fab39f23+packa_apujtevk23v6mt6lxsvypt6azu/node_modules/next/dist/build/webpack/loaders/resolve-url-loader/index.js??ruleSet[1].rules[9].oneOf[14].use[3]!./node_modules/.pnpm/next@file+..+next-repo-8fa5cfcca6029b56fbac0f566cc3851341e4c064ae33fb2a225547c1fab39f23+packa_apujtevk23v6mt6lxsvypt6azu/node_modules/next/dist/compiled/sass-loader/cjs.js??ruleSet[1].rules[9].oneOf[14].use[4]!./styles/global.scss
           ╰─▶   × Error: RspackResolver(NotFound("nprogress/nprogress.css"))"
        `
        )
      } else {
        await expectInlineSnapshot(
          errorSource,
          `
         "./styles/global.scss
         Module not found: Can't resolve 'nprogress/nprogress.css'

         https://nextjs.org/docs/messages/module-not-found

         Import trace for requested module:
         ./styles/global.scss
         ./pages/_app.js"
        `
        )
      }
    })
  }
})
