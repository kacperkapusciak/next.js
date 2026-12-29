// Ported from test/e2e/app-dir/basepath-fallback-params/basepath-fallback-params.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('basepath-fallback-params', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/basepath-fallback-params/basepath-fallback-params.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('reads fallback params on a direct visit', async ({ browser }) => {
    await openPage(browser, next, '/dashboard/items/expected-id')

    const itemId = browser.locator('#item-id')
    await itemId.waitFor({ timeout: 5_000 })
    await expect(itemId).toHaveText('expected-id')
  })

  // Flaky on Vercel deployments: the client navigation sometimes renders the
  // unresolved fallback param placeholder (`%%drp:itemId:...%%`).
  test(
    'reads fallback params after a client navigation',
    { skip: forceGate('!vercel') },
    async ({ browser }) => {
      await openPage(browser, next, '/dashboard')

      await browser.locator('a').first().click({ timeout: 5_000 })

      const itemId = browser.locator('#item-id')
      await itemId.waitFor({ timeout: 5_000 })
      // Read once: a placeholder that resolves later is the bug under test.
      expect(await itemId.textContent()).toBe('expected-id')
    }
  )
})
