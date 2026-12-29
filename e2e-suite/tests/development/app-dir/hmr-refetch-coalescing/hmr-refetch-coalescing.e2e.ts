// Ported from test/development/app-dir/hmr-refetch-coalescing/hmr-refetch-coalescing.test.ts
// Sandbox: fresh
import { setTimeout as waitFor } from 'node:timers/promises'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isTurbopack } from '../../../../support/next-app.ts'
import { openPage, type LivePage } from '../../../../support/open.ts'

test.describe('hmr-refetch-coalescing', () => {
  const next = createNextApp({
    source: 'test/development/app-dir/hmr-refetch-coalescing/hmr-refetch-coalescing.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (!isTurbopack) {
    test('is a Turbopack-only test', () => {})
    return
  }

  function countHmrRefetches(counter: { count: number }) {
    return {
      beforePageLoad(page: LivePage) {
        page.on('request', (request) => {
          if ('next-hmr-refresh' in request.headers()) {
            counter.count++
          }
        })
      },
    }
  }

  test('refetches a page once per edit regardless of how many routes the edit affects', async ({
    browser,
  }) => {
    // Build the other routes that import the shared component. Each built
    // route registers a server-side change subscription for its endpoint.
    for (const route of ['/b', '/c', '/d', '/e', '/f']) {
      const res = await fetch(next.url + route)
      expect(res.status).toBe(200)
    }

    const refetches = { count: 0 }
    await openPage(browser, next, '/a', countHmrRefetches(refetches))
    const heading = browser.locator('h1').first()
    await expect(heading).toHaveText('a: rev-0')

    await next.patchFile('app/shared/banner.js', (content) =>
      content!.replace(/rev-\d+/, 'rev-1')
    )

    await expect(heading).toHaveText('a: rev-1', { timeout: 3_000 })
    // Let any trailing (redundant) refetches land before counting.
    await waitFor(2000)

    // One edit must result in exactly one refetch of the page, no matter how
    // many route endpoints the edited file is part of. Server-side change
    // events arrive per affected endpoint; without coalescing, this client
    // would refetch once per affected route (6 with this fixture).
    expect(refetches.count).toBe(1)

    // A second edit announces again.
    await next.patchFile('app/shared/banner.js', (content) =>
      content!.replace(/rev-\d+/, 'rev-2')
    )

    await expect(heading).toHaveText('a: rev-2', { timeout: 3_000 })
    await waitFor(2000)

    expect(refetches.count).toBe(2)
  })

  test('does not refetch for an edit with a compilation error, and refetches once for the fix', async ({
    browser,
  }) => {
    const original = await next.call<string>('readFile', 'app/shared/banner.js')

    const refetches = { count: 0 }
    await openPage(browser, next, '/a', countHmrRefetches(refetches))
    const heading = browser.locator('h1').first()
    const initialText = await heading.textContent()

    await next.patchFile('app/shared/banner.js', (content) => content + '\nconst broken = ;\n')
    // The errored update must not be announced; wait long enough that a
    // refetch would have happened.
    await waitFor(2000)
    expect(refetches.count).toBe(0)

    await next.patchFile('app/shared/banner.js', () => original.replace(/rev-\d+/, 'rev-9'))

    await expect(async () => {
      expect(await heading.textContent()).not.toBe(initialText)
      expect(await heading.textContent()).toContain('rev-9')
    }).toPass({ timeout: 3_000 })
    await waitFor(2000)

    expect(refetches.count).toBe(1)
  })
})
