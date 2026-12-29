// Ported from test/production/app-dir/app-fetch-patching/app-fetch-patching.test.ts
// Sandbox: webpack
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('app-fetch-deduping', () => {
  const next = createNextApp({
    source: 'test/production/app-dir/app-fetch-patching/app-fetch-patching.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // This solution consistently works in Webpack but is flaky in Turbopack.
  // This will require a follow-up
  test(
    'should still properly cache fetches when the user has a custom fetch implementation',
    { skip: process.env.IS_TURBOPACK_TEST ? 'flaky in Turbopack' : false },
    async ({ browser }) => {
      await openPage(browser, next, '/')

      const random = browser.locator('#random')
      let currentValue = null as string | null
      await expect(async () => {
        const initialRandom = await random.textContent()
        expect(initialRandom).toMatch(/^0\.\d+$/)

        await browser.reload()
        currentValue = await random.textContent()
        expect(currentValue).toBe(initialRandom)
      }).toPass({ timeout: 3000, intervals: [500] })

      await expect(async () => {
        await browser.reload()
        const finalValue = await random.textContent()
        expect(finalValue).not.toBe(currentValue)
      }).toPass({ timeout: 10_000, intervals: [500] })
    }
  )
})
