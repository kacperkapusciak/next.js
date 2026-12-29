// Ported from test/e2e/app-dir/scss/invalid-global-with-app/invalid-global-with-app.test.ts
// Sandbox: webpack
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev, isTurbopack } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'
import { expectInlineSnapshot, overlay } from '../../../../../support/overlay.ts'

const isRspack = Boolean(process.env.NEXT_RSPACK)

test.describe('Invalid Global CSS with Custom App', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/scss/invalid-global-with-app/invalid-global-with-app.test.ts',
    setup: {
      skipStart: !isNextDev,
      dependencies: { sass: '1.54.0' },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (!isNextDev) {
    test('should fail to build', { timeout: 240_000 }, async () => {
      expect(
        await next.call('start').then(
          () => 'started',
          () => 'failed'
        )
      ).toBe('failed')
      const cliOutput = await next.get('cliOutput')

      if (!isTurbopack) {
        expect(cliOutput).toContain('Failed to compile')
      }
      expect(cliOutput).toContain('styles/global.scss')
      expect(cliOutput).toMatch(/Please move all first-party global CSS imports.*?pages(\/|\\)_app/)
      // Skip: Rspack loaders cannot access module issuer info for location details
      if (!isRspack) {
        expect(cliOutput).toMatch(/Location:.*pages[\\/]index\.js/)
      }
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
         "./pages/index.js
         Error: Global CSS cannot be imported from files other than your Custom <App>.
         Due to the Global nature of stylesheets, and to avoid conflicts, Please move all first-party global CSS imports to pages/_app.js. Or convert the import to Component-Level CSS (CSS Modules).
         Location: pages/index.js
         Import path: ../styles/global.scss

         https://nextjs.org/docs/messages/css-global"
        `
        )
      } else if (isRspack) {
        await expectInlineSnapshot(
          errorSource,
          `
         "./styles/global.scss
           │ Global CSS cannot be imported from files other than your Custom <App>. Due to the Global nature of stylesheets, and to avoid conflicts, Please move all first-party global CSS imports to pages/_app.js. Or convert the import to Component-Level CSS (CSS Modules).
           │ Read more: https://nextjs.org/docs/messages/css-global"
        `
        )
      } else {
        await expectInlineSnapshot(
          errorSource,
          `
         "./styles/global.scss
         Global CSS cannot be imported from files other than your Custom <App>. Due to the Global nature of stylesheets, and to avoid conflicts, Please move all first-party global CSS imports to pages/_app.js. Or convert the import to Component-Level CSS (CSS Modules).
         Read more: https://nextjs.org/docs/messages/css-global
         Location: pages/index.js"
        `
        )
      }
    })
  }
})
