// Ported from test/e2e/app-dir/client-reference-side-effects/client-reference-side-effects.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('client-reference-side-effects', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/client-reference-side-effects/client-reference-side-effects.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('side effect behavior when only importing', async ({ browser }) => {
    await openPage(browser, next, '/imported')

    await expect(browser.locator('body')).toContainText('Server')

    const client = await browser.evaluate('window.client')
    const client_sideeffect_reexport = await browser.evaluate('window.client_sideeffect_reexport')
    const client_sideeffect_only = await browser.evaluate('window.client_sideeffect_only')

    // No client references are rendered, so nothing is executed.
    expect(client).toBeUndefined()
    expect(client_sideeffect_reexport).toBeUndefined()
    expect(client_sideeffect_only).toBeUndefined()
  })

  test('side effect behavior when rendering', async ({ browser }) => {
    await openPage(browser, next, '/rendered')

    await expect(browser.locator('body')).toContainText('Server')
    await expect(browser.locator('body')).toContainText('client component')

    const client = await browser.evaluate('window.client')
    const client_sideeffect_reexport = await browser.evaluate('window.client_sideeffect_reexport')
    const client_sideeffect_only = await browser.evaluate('window.client_sideeffect_only')

    expect(client).toBe(true)
    expect(client_sideeffect_reexport).toBe(true)
    if (next.isTurbopack) {
      expect(client_sideeffect_only).toBeUndefined()
    } else {
      // Webpack eagerly initializes all client reference modules once at least one of them is
      // rendered.
      expect(client_sideeffect_only).toBe(true)
    }
  })
})
