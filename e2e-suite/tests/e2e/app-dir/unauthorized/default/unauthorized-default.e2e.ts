// Ported from test/e2e/app-dir/unauthorized/default/unauthorized-default.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'
import { overlay } from '../../../../../support/overlay.ts'

test.describe('app dir - unauthorized with default unauthorized boundary', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/unauthorized/default/unauthorized-default.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // TODO: error unauthorized usage in root layout
  test.skip('should error on client unauthorized from root layout in browser', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')

    await browser.locator('#trigger-unauthorized').click()

    if (isNextDev) {
      await overlay(browser).waitForRedbox()
      expect(await overlay(browser).getRedboxDescription()).toMatch(
        /unauthorized\(\) is not allowed to use in root layout/
      )
    }
  })

  // TODO: error unauthorized usage in root layout
  test.skip('should error on server unauthorized from root layout on server-side', async ({
    browser,
  }) => {
    await openPage(browser, next, '/?root-unauthorized=1')

    if (isNextDev) {
      await overlay(browser).waitForRedbox()
      expect(await overlay(browser).getRedboxDescription()).toBe(
        'Error: unauthorized() is not allowed to use in root layout'
      )
    }
  })

  test('should be able to navigate to page calling unauthorized', async ({ browser }) => {
    await openPage(browser, next, '/')

    await browser.locator('#navigate-unauthorized').click()
    await browser.locator('.next-error-h1').waitFor({ timeout: 10_000 })

    await expect(browser.locator('h1').first()).toHaveText('401')
    await expect(browser.locator('h2').first()).toHaveText(
      `You're not authorized to access this page.`
    )
  })

  test('should be able to navigate to page with calling unauthorized in metadata', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')

    await browser.locator('#metadata-layout-unauthorized').click()
    await browser.locator('.next-error-h1').waitFor({ timeout: 10_000 })

    await expect(browser.locator('h1').first()).toHaveText('401')
    await expect(browser.locator('h2').first()).toHaveText(
      `You're not authorized to access this page.`
    )
  })

  test('should render default unauthorized for group routes if unauthorized is not defined', async ({
    browser,
  }) => {
    await openPage(browser, next, '/group-dynamic/123')
    await expect(browser.locator('#page')).toHaveText('group-dynamic [id]')

    await openPage(browser, next, '/group-dynamic/401', { waitHydration: false })
    await overlay(browser).waitForNoRedbox()
    await browser.locator('.group-root-layout').waitFor({ timeout: 10_000 })
    await expect(browser.locator('.next-error-h1')).toHaveText('401')
  })
})
