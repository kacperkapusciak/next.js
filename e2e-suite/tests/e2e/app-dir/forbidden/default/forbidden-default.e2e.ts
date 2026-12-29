// Ported from test/e2e/app-dir/forbidden/default/forbidden-default.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'
import { overlay } from '../../../../../support/overlay.ts'

test.describe('app dir - forbidden with default forbidden boundary', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/forbidden/default/forbidden-default.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // TODO: error forbidden usage in root layout
  test.skip('should error on client forbidden from root layout in browser', async ({ browser }) => {
    await openPage(browser, next, '/')

    await browser.locator('#trigger-forbidden').first().click()

    if (isNextDev) {
      await overlay(browser).waitForRedbox()
      expect(await overlay(browser).getRedboxDescription()).toMatch(
        /forbidden\(\) is not allowed to use in root layout/
      )
    }
  })

  // TODO: error forbidden usage in root layout
  test.skip('should error on server forbidden from root layout on server-side', async ({
    browser,
  }) => {
    await openPage(browser, next, '/?root-forbidden=1')

    if (isNextDev) {
      await overlay(browser).waitForRedbox()
      expect(await overlay(browser).getRedboxDescription()).toBe(
        'Error: forbidden() is not allowed to use in root layout'
      )
    }
  })

  test('should be able to navigate to page calling forbidden', async ({ browser }) => {
    await openPage(browser, next, '/')

    await browser.locator('#navigate-forbidden').first().click()
    await browser.locator('.next-error-h1').first().waitFor({ timeout: 10_000 })

    await expect(browser.locator('h1').first()).toHaveText('403')
    await expect(browser.locator('h2').first()).toHaveText('This page could not be accessed.')
  })

  test('should be able to navigate to page with calling forbidden in metadata', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')

    await browser.locator('#metadata-layout-forbidden').first().click()
    await browser.locator('.next-error-h1').first().waitFor({ timeout: 10_000 })

    await expect(browser.locator('h1').first()).toHaveText('403')
    await expect(browser.locator('h2').first()).toHaveText('This page could not be accessed.')
  })

  test('should render default forbidden for group routes if forbidden is not defined', async ({
    browser,
  }) => {
    await openPage(browser, next, '/group-dynamic/123')
    await expect(browser.locator('#page').first()).toHaveText('group-dynamic [id]')

    await openPage(browser, next, next.url + '/group-dynamic/403')
    await overlay(browser).waitForNoRedbox()
    await browser.locator('.group-root-layout').first().waitFor({ timeout: 10_000 })
    await expect(browser.locator('.next-error-h1').first()).toHaveText('403')
  })
})
