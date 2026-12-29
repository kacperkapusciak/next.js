// Ported from test/e2e/app-dir/global-error/with-style-import/index.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'
import { overlay } from '../../../../../support/overlay.ts'
import { computedCss } from '../../../../../support/page.ts'

async function testDev(browser: Browser, errorRegex: RegExp) {
  await overlay(browser).waitForRedbox()
  expect(await overlay(browser).getRedboxHeader()).toMatch(errorRegex)
}

test.describe('app dir - global error - with style import', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/global-error/with-style-import/index.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should render global error with correct styles', async ({ browser }) => {
    await openPage(browser, next, '/')

    if (isNextDev) {
      await testDev(browser, /Root Layout Error/)
      return
    }

    await browser.locator('h2').first().waitFor({ timeout: 5_000 })
    expect(await computedCss(browser, 'h2', 'color')).toBe('rgb(255, 255, 0)') // yellow
  })
})
