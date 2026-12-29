// Ported from test/development/app-dir/hmr-shared-css/hmr-shared-css.test.ts
// Sandbox: fresh
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { overlay } from '../../../../support/overlay.ts'
import { computedCss } from '../../../../support/page.ts'

async function getBackgroundColor(browser: Browser) {
  await browser.locator('body').waitFor({ timeout: 5_000 })
  return computedCss(browser, 'body', 'background-color')
}

test.describe('hmr-app-and-pages', () => {
  const next = createNextApp({
    source: 'test/development/app-dir/hmr-shared-css/hmr-shared-css.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should do HMR when app router and pages router have shared CSS', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.evaluate('window.notReloaded = true')

    expect(await getBackgroundColor(browser)).toEqual('rgb(255, 255, 255)')

    await next.patchFile('app/styles.css', (content) =>
      content!.replace(
        'background-color: rgb(255, 255, 255);',
        'background-color: rgb(255, 0, 0);'
      )
    )

    await overlay(browser).waitForNoRedbox()
    expect(await getBackgroundColor(browser)).toEqual('rgb(255, 0, 0)')
    expect(await browser.evaluate('window.notReloaded')).toBe(true)

    await openPage(browser, next, '/pages-router')
    await browser.evaluate('window.notReloaded = true')

    expect(await getBackgroundColor(browser)).toEqual('rgb(255, 0, 0)')

    await next.patchFile('app/styles.css', (content) =>
      content!.replace(
        'background-color: rgb(255, 0, 0);',
        'background-color: rgb(255, 255, 255);'
      )
    )

    await overlay(browser).waitForNoRedbox()
    expect(await getBackgroundColor(browser)).toEqual('rgb(255, 255, 255)')
    expect(await browser.evaluate('window.notReloaded')).toBe(true)

    await next.call('stop')
    await next.call('clean')
  })
})
