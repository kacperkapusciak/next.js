// Ported from test/development/app-dir/route-change-refetch/route-change-refetch-count.test.ts
// Sandbox: fresh
import { setTimeout as wait } from 'node:timers/promises'
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

type CountingWindow = Window & { __refetches: number }

test.describe('route-change-refetch - App Router refetch count', () => {
  // Its own server: how often a change makes a tab refetch depends on what
  // has been compiled so far, and on tabs other tests leave open.
  const next = createNextApp({
    source: 'test/development/app-dir/route-change-refetch/route-change-refetch-count.test.ts',
    setup: { files: fileRef('fixtures/app') },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // A refetch the dev server asked for carries the HMR refresh header, which
  // tells it apart from a navigation or a prefetch.
  async function startCountingRefetches(browser: Browser) {
    await browser.evaluate(() => {
      const win = window as unknown as CountingWindow
      win.__refetches = 0
      const originalFetch = win.fetch
      win.fetch = (input, init) => {
        if (new Headers(init?.headers).get('next-hmr-refresh') === '1') {
          win.__refetches++
        }
        return originalFetch(input, init)
      }
      return null
    })
  }

  const countRefetches = (browser: Browser) =>
    browser.evaluate(() => (window as unknown as CountingWindow).__refetches)

  test('refetches an open tab exactly once when a page is added', async ({ browser }) => {
    await openPage(browser, next, '/counted')
    await expect(browser.locator('#counted').first()).toHaveText('counted')
    await startCountingRefetches(browser)

    await next.patchFile(
      'app/zz-added/page.tsx',
      `export default function Page() { return <p id="added">/zz-added</p> }`
    )
    await expect
      .poll(async () => (await fetch(next.url + '/zz-added')).status, { timeout: 15_000 })
      .toBe(200)
    await expect.poll(() => countRefetches(browser), { timeout: 15_000 }).toBe(1)
    // A later one would mean the change was announced more than once.
    await wait(1000)
    expect(await countRefetches(browser)).toBe(1)
  })
})
