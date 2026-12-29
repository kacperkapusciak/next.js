// Ported from test/e2e/app-dir/explicit-parallel-route-children-legacy/explicit-parallel-route-children-legacy.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('explicit-parallel-route-children-legacy', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/explicit-parallel-route-children-legacy/explicit-parallel-route-children-legacy.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('keeps the legacy missing-children fallback when explicitly disabled', async ({
    browser,
  }) => {
    await openPage(browser, next, '/named-only/anything')

    // Legacy detection supplies a synthetic children fallback even though this
    // route has only named slots. Rendering that prop produces the not-found UI.
    await expect(browser.locator('#legacy-children-not-found')).toHaveText(
      'legacy children not found'
    )
    expect(await browser.locator('#left').isVisible()).toBe(false)
    expect(await browser.locator('#right').isVisible()).toBe(false)
  })
})
