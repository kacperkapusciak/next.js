// Ported from test/production/hydrate-then-render/hydrate-then-render.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../support/gate.ts'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('hydrate/render ordering', () => {
  // TODO(deploy-test-completion): Re-enable this suite in deploy mode.
  // No deploy-specific incompatibility is documented.
  test.describe('production mode', { skip: forceGate('!deploy') }, () => {
    const next = createNextApp({
      source: 'test/production/hydrate-then-render/hydrate-then-render.test.ts',
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('correctly measures hydrate followed by render', async ({ browser }) => {
      await openPage(browser, next, '/')
      await browser.locator('#to-other').waitFor({ timeout: 10_000 })
      await browser.locator('#to-other').click()
      await browser.locator('#on-other').waitFor({ state: 'attached', timeout: 10_000 })

      const beacons = (await browser.evaluate<[string, string][]>('window.__BEACONS'))
        .map(([, value]) => Object.fromEntries(new URLSearchParams(value)))
        .filter((p) => p.label === 'custom')
      expect(beacons).toMatchObject([
        { name: 'Next.js-hydration' },
        { name: 'Next.js-render' },
        { name: 'Next.js-route-change-to-render' },
      ])
    })
  })
})
