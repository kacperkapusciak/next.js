// Ported from test/development/basic/theme-ui/theme-ui.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { computedCss } from '../../../../support/page.ts'

test.describe('theme-ui SWC option', () => {
  const next = createNextApp({
    source: 'test/development/basic/theme-ui/theme-ui.test.ts',
    setup: {
      files: fileRef('fixture'),
      dependencies: {
        'theme-ui': '0.12.0',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should have theme provided styling', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.locator('#hello').waitFor({ timeout: 5_000 })
    expect(await computedCss(browser, '#hello', 'color')).toBe('rgb(51, 51, 238)')
  })
})
