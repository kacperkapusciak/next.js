// Ported from test/e2e/app-dir/resolve-extensions/resolve-extensions.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('turbo-resolve-extensions', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/resolve-extensions/resolve-extensions.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should SSR', async () => {
    const res = await fetch(next.url + '/')
    const html = await res.text()
    expect(html).toContain('hello world')
    expect(html).toContain('hello server')
    expect(html).toContain('hello image 1')
    expect(html).toContain('hello image 2')
  })

  test('should work using browser', async ({ browser }) => {
    await openPage(browser, next, '/')
    await expect(browser.locator('body')).toContainText('hello world')
    await expect(browser.locator('body')).toContainText('hello client')
  })

  test('should respect resolveExtensions priority (.web.tsx before .tsx)', async () => {
    // When both PlatformComponent.web.tsx and PlatformComponent.tsx exist,
    // the .web.tsx variant must win because it appears first in resolveExtensions.
    // This guards against a Turbopack bug where the alternative index was
    // hardcoded to 0 in the fast path, collapsing all alternatives to the same
    // priority and making the winner non-deterministic (usually wrong).
    const res = await fetch(next.url + '/')
    const html = await res.text()
    expect(html).toContain('hello web platform')
    expect(html).not.toContain('hello default platform')
  })
})
