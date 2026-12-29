// Ported from test/development/app-dir/dev-overlay-redbox-before-sync/dev-overlay-redbox-before-sync.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { overlay } from '../../../../support/overlay.ts'

for (const { router, pathname, file, content } of [
  {
    router: 'app router',
    pathname: '/',
    file: 'app/page.tsx',
    content: 'hello world',
  },
  {
    router: 'pages router',
    pathname: '/pages-router',
    file: 'pages/pages-router.tsx',
    content: 'hello pages',
  },
]) {
  test.describe(`dev-overlay-redbox-before-sync (${router})`, () => {
    const next = createNextApp({
      source:
        'test/development/app-dir/dev-overlay-redbox-before-sync/dev-overlay-redbox-before-sync.test.ts',
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('shows build errors before the HMR sync message arrives', async ({ browser }) => {
      await openPage(browser, next, pathname, {
        async beforePageLoad(page) {
          // Withhold the `sync` message, e.g. as if the server were still waiting
          // for slow data, so the dev overlay never learns the indicator state.
          await page.routeWebSocket(/\/_next\/hmr/, (clientSocket) => {
            const serverSocket = clientSocket.connectToServer()
            serverSocket.onMessage((message) => {
              if (typeof message === 'string' && JSON.parse(message).type === 'sync') {
                return
              }
              clientSocket.send(message)
            })
            clientSocket.onMessage((message) => serverSocket.send(message))
          })
        },
      })
      await expect(browser.locator('p').first()).toHaveText(content)

      await next.patchFile(file, (source) =>
        source!.replace(
          'export default function Page',
          "import 'does-not-exist'\n\nexport default function Page"
        )
      )

      await overlay(browser).waitForRedbox()
      expect(await overlay(browser).getRedboxDescription()).toBe(
        "Module not found: Can't resolve 'does-not-exist'"
      )
      // The indicator is still hidden until its state is known.
      expect(
        await browser.locator('nextjs-portal [data-nextjs-dev-tools-button]:visible').count()
      ).toBe(0)
    })
  })
}
