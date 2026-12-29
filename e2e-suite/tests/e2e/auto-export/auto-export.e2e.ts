// Ported from test/e2e/auto-export/auto-export.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('Auto Export', () => {
  const next = createNextApp({
    source: 'test/e2e/auto-export/auto-export.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('Supports commonjs 1', async ({ browser }) => {
    await openPage(browser, next, '/commonjs1')
    const html = await browser.evaluate<string>('document.body.innerHTML')
    expect(html).toMatch(/test1/)
    expect(html).toMatch(/nextExport/)
  })

  test('Supports commonjs 2', async ({ browser }) => {
    await openPage(browser, next, '/commonjs2')
    const html = await browser.evaluate<string>('document.body.innerHTML')
    expect(html).toMatch(/test2/)
    expect(html).toMatch(/nextExport/)
  })

  test('Refreshes query on mount', async ({ browser }) => {
    await openPage(browser, next, '/post-1')
    await expect
      .poll(() => browser.evaluate<string>('document.body.innerHTML'), { timeout: 3000 })
      .toMatch(/post.*post-1/)
    const html = await browser.evaluate<string>('document.body.innerHTML')
    expect(html).toMatch(/nextExport/)
  })

  test('should update asPath after mount', async ({ browser }) => {
    await openPage(browser, next, '/zeit/cmnt-2')
    await expect
      .poll(() => browser.evaluate<string>('document.documentElement.innerHTML'), { timeout: 3000 })
      .toMatch(/\/zeit\/cmnt-2/)
  })

  test('should not replace URL with page name while asPath is delayed', async ({ browser }) => {
    await openPage(browser, next, '/zeit/cmnt-1')
    const val = await browser.evaluate(`!!window.pathnames.find(function(p) {
      return p !== '/zeit/cmnt-1'
    })`)
    expect(val).toBe(false)
  })

  if (isNextDev) {
    test('should not show hydration warning from mismatching asPath', async ({ browser }) => {
      await openPage(browser, next, '/zeit/cmnt-1')
      const caughtWarns = await browser.evaluate('window.caughtWarns')
      expect(caughtWarns).toEqual([])
    })
  }
})
