// Ported from test/e2e/hydration/hydration.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('Hydration', () => {
  const next = createNextApp({ source: 'test/e2e/hydration/hydration.test.ts' })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('hydrates correctly for normal page', async ({ browser }) => {
    await openPage(browser, next, '/')
    expect(await browser.evaluate<boolean | null>('window.didHydrate ?? null')).toBe(true)
  })

  test('hydrates correctly for //', async ({ browser }) => {
    await openPage(browser, next, '//')
    expect(await browser.evaluate<boolean | null>('window.didHydrate ?? null')).toBe(true)
  })

  test('should be able to navigate after loading //', async ({ browser }) => {
    await openPage(browser, next, '//')
    await browser.evaluate('window.beforeNav = true')
    await browser.evaluate('window.next.router.push("/details")')
    await expect
      .poll(() => browser.evaluate<string>('document.documentElement.innerHTML'), {
        timeout: 3_000,
      })
      .toMatch(/details/)
    expect(await browser.evaluate<boolean | null>('window.beforeNav ?? null')).toBe(true)
  })
})
