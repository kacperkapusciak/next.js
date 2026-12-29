// Ported from test/e2e/app-dir/not-found-default/index.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { overlay, expectRedbox } from '../../../../support/overlay.ts'

test.describe('app dir - not found with default 404 page', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({ source: 'test/e2e/app-dir/not-found-default/index.test.ts' })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should error on client notFound from root layout in browser', async ({ browser }) => {
    await openPage(browser, next, '/')

    await browser.locator('#trigger-not-found').click({ timeout: 5_000 })

    if (isNextDev) {
      // TODO: Either allow or include original stack
      await expectRedbox(
        browser,
        `
       {
         "description": "notFound() is not allowed to use in root layout",
         "environmentLabel": null,
         "label": "Runtime Error",
         "source": null,
         "stack": [],
       }
      `
      )
    }
  })

  test('should render default 404 with root layout for non-existent page', async ({ browser }) => {
    await openPage(browser, next, '/non-existent')
    await browser.locator('.next-error-h1').waitFor({ timeout: 10_000 })
    await expect(browser.locator('.next-error-h1')).toHaveText('404')
    expect(await browser.locator('html').first().getAttribute('class')).toBe('root-layout-html')
  })

  test('should return 404 status code for default not-found page', async () => {
    const res = await fetch(next.url + '/_not-found')
    expect(res.status).toBe(404)
  })

  test('should error on server notFound from root layout on server-side', async ({ browser }) => {
    await openPage(browser, next, '/?root-not-found=1')

    if (isNextDev) {
      // TODO: Either allow or include original stack
      await expectRedbox(
        browser,
        `
       {
         "description": "notFound() is not allowed to use in root layout",
         "environmentLabel": null,
         "label": "Runtime Error",
         "source": null,
         "stack": [],
       }
      `
      )
    }
  })

  test('should be able to navigate to page calling not-found', async ({ browser }) => {
    await openPage(browser, next, '/')

    await browser.locator('#navigate-not-found').click({ timeout: 5_000 })
    await browser.locator('.next-error-h1').waitFor({ timeout: 10_000 })

    await expect(browser.locator('h1').first()).toHaveText('404')
    await expect(browser.locator('h2').first()).toHaveText('This page could not be found.')
  })

  test('should be able to navigate to page with calling not-found in metadata', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')

    await browser.locator('#metadata-layout-not-found').click({ timeout: 5_000 })
    await browser.locator('.next-error-h1').waitFor({ timeout: 10_000 })

    await expect(browser.locator('h1').first()).toHaveText('404')
    await expect(browser.locator('h2').first()).toHaveText('This page could not be found.')
  })

  test('should render default not found for group routes if not found is not defined', async ({
    browser,
  }) => {
    await openPage(browser, next, '/group-dynamic/123')
    await expect(browser.locator('#page')).toHaveText('group-dynamic [id]')

    await openPage(browser, next, '/group-dynamic/404', { waitHydration: false })
    await overlay(browser).waitForNoRedbox()
    await browser.locator('.group-root-layout').waitFor({ timeout: 10_000 })
    await expect(browser.locator('.next-error-h1')).toHaveText('404')
  })
})
