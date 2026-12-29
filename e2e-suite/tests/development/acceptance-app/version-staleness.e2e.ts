// Ported from test/development/acceptance-app/version-staleness.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { outdent } from 'outdent'
import { createNextApp, fileRef, isTurbopack } from '../../../support/next-app.ts'
import { createSandbox, overlayBrowser } from '../../../support/overlay.ts'

const isRspack = Boolean(process.env.NEXT_RSPACK)

const bundlerName = isTurbopack ? 'Turbopack' : isRspack ? 'Rspack' : 'Webpack'

test.describe('Error Overlay version staleness', () => {
  // The fixture's next.config.js mocks the package registry with a newer major
  // version, so the installed version is always reported as outdated.
  const next = createNextApp({
    source: 'test/development/acceptance-app/version-staleness.test.ts',
    setup: {
      files: fileRef('fixtures/version-staleness'),
      skipStart: true,
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  async function expectOutdatedStaleness(browser: Browser) {
    const { version } = JSON.parse(
      await next.call<string>('readFile', 'node_modules/next/package.json')
    )
    // The registry lookup is not awaited before the overlay is shown, so the
    // staleness can arrive after the installed version is already displayed.
    const status = '.nextjs-container-build-error-version-status'
    await browser.locator(status).first().waitFor({ timeout: 20_000 })
    await expect
      .poll(() => overlayBrowser(browser).waitForElementByCss(status).text(), { timeout: 15_000 })
      .toBe(`Next.js ${version} (outdated)\n${bundlerName}`)
  }

  test('should show version staleness in runtime error', async ({ browser }) => {
    await using sandbox = await createSandbox(browser, next)
    const { session } = sandbox
    await session.patch(
      'app/page.js',
      outdent`
        "use client"
        import Component from '../index'
        export default function Page() {
          setTimeout(() => {
              throw new Error("runtime error")
          }, 0)
          return null
        }
      `
    )

    await expect(async () => {
      if (await overlayBrowser(browser).locateRedbox().isVisible()) {
        await session.waitForRedbox()
      } else {
        await session.openRedbox()
      }
    }).toPass({ timeout: 30_000 })

    await expectOutdatedStaleness(browser)
  })

  test('should show version staleness in render error', async ({ browser }) => {
    await using sandbox = await createSandbox(browser, next)
    const { session } = sandbox
    await session.patch(
      'app/page.js',
      outdent`
        export default function Page() {
          throw new Error("render error")
          return null
        }
      `
    )

    await expectOutdatedStaleness(browser)
  })

  test('should show version staleness in build error', async ({ browser }) => {
    await using sandbox = await createSandbox(browser, next)
    const { session } = sandbox
    await session.patch(
      'app/page.js',
      outdent`
        {{{
      `
    )

    await expectOutdatedStaleness(browser)
  })
})
