// Ported from test/e2e/scroll-back-restoration/scroll-back-restoration.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('Scroll Back Restoration Support', () => {
  const next = createNextApp({
    source: 'test/e2e/scroll-back-restoration/scroll-back-restoration.test.ts',
    setup: {
      dependencies: {
        react: '19.3.0-canary-fef12a01-20260413',
        'react-dom': '19.3.0-canary-fef12a01-20260413',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should restore the scroll position on navigating back', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.evaluate(() => {
      document.querySelector('#to-another')!.scrollIntoView()
      return null
    })
    const scrollRestoration = await browser.evaluate(() => window.history.scrollRestoration)

    expect(scrollRestoration).toBe('manual')

    const scrollX = Math.floor(await browser.evaluate(() => window.scrollX))
    const scrollY = Math.floor(await browser.evaluate(() => window.scrollY))

    expect(scrollX).not.toBe(0)
    expect(scrollY).not.toBe(0)

    await browser.evaluate(`window.next.router.push('/another')`)

    await expect
      .poll(() => browser.evaluate(() => document.documentElement.innerHTML), { timeout: 3000 })
      .toMatch(/hi from another/)
    await browser.evaluate('window.didHydrate = false')

    await browser.evaluate(() => {
      window.history.back()
      return null
    })
    await expect
      .poll(() => browser.evaluate<boolean>('window.didHydrate'), { timeout: 3000 })
      .toBe(true)

    const newScrollX = Math.floor(await browser.evaluate(() => window.scrollX))
    const newScrollY = Math.floor(await browser.evaluate(() => window.scrollY))

    expect(scrollX).toBe(newScrollX)
    expect(scrollY).toBe(newScrollY)
  })
})
