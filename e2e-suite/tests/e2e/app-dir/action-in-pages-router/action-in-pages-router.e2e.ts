// Ported from test/e2e/app-dir/action-in-pages-router/action-in-pages-router.test.ts
// Sandbox: webpack
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isTurbopack } from '../../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../../support/open.ts'
import { overlay } from '../../../../support/overlay.ts'

const isNextStart = process.env.NEXT_TEST_MODE === 'start'

test.describe('app-dir - action-in-pages-router', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/action-in-pages-router/action-in-pages-router.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should not error on fake server action in pages router', async ({ browser }) => {
    await openPage(browser, next, '/foo', { recordLogs: true })
    await browser.locator('button').first().click()

    // This is a fake server action, a simple function so it can still work
    await expect
      .poll(async () => (await browserLogs(browser)).map((item) => item.message).join(''), {
        timeout: 3_000,
      })
      .toContain('action:foo')
    // The source's 3 s retry never gets a second try after this 5 s wait.
    await overlay(browser).waitForNoRedbox()
  })

  if (isNextStart) {
    // Disabling for turbopack because the chunk path are different
    if (!isTurbopack) {
      test('should not contain server action in page bundle', async () => {
        const pageBundle = await next.call<string>('readFile', '.next/server/pages/foo.js')
        // Should not contain the RSC client import source for the server action
        expect(pageBundle).not.toContain('react-server-dom-webpack/client')
      })
    }

    test('should not contain server action in manifest', async () => {
      if (isTurbopack) {
        const manifest = JSON.parse(
          await next.call<string>('readFile', '.next/server/server-reference-manifest.json')
        )
        expect(Object.keys(manifest.node).length).toBe(0)
      } else {
        expect(
          await next.call<boolean>('hasFile', '.next/server/server-reference-manifest.json')
        ).toBe(false)
      }
    })
  }
})
