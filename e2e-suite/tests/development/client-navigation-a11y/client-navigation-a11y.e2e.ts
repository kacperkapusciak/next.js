// Ported from test/development/client-navigation-a11y/client-navigation-a11y.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('Client Navigation accessibility', () => {
  const next = createNextApp({
    source: 'test/development/client-navigation-a11y/client-navigation-a11y.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const navigateTo = async (browser: Browser, selector: string) => {
    await browser.locator(`#${selector}-link`).click()
    await browser.locator(`#${selector}`).waitFor()
  }

  const routeAnnouncer = (browser: Browser) => browser.locator('#__next-route-announcer__')

  test.describe('<RouteAnnouncer />', () => {
    test('should not have the initial route announced', async ({ browser }) => {
      await openPage(browser, next, '/')
      await expect(routeAnnouncer(browser)).toHaveText('')
    })

    test('has aria-live="assertive" and role="alert"', async ({ browser }) => {
      await openPage(browser, next, '/')

      await expect(routeAnnouncer(browser)).toHaveAttribute('aria-live', 'assertive')
      await expect(routeAnnouncer(browser)).toHaveAttribute('role', 'alert')
    })

    test.describe('There is a title but no h1 tag', () => {
      test('has the innerText equal to the value of document.title', async ({ browser }) => {
        await openPage(browser, next, '/')
        await navigateTo(browser, 'page-with-title')

        await expect(routeAnnouncer(browser)).toHaveText(await browser.title())
      })
    })

    test.describe('There is no title but a h1 tag', () => {
      test('has the innerText equal to the value of h1', async ({ browser }) => {
        await openPage(browser, next, '/')
        await navigateTo(browser, 'page-with-h1')

        const h1Value = await browser.locator('h1').textContent()
        await expect(routeAnnouncer(browser)).toHaveText(h1Value!)
      })
    })

    test.describe('There is a title and a h1 tag', () => {
      test('has the innerText equal to the value of h1', async ({ browser }) => {
        await openPage(browser, next, '/')
        await navigateTo(browser, 'page-with-h1-and-title')

        await expect(routeAnnouncer(browser)).toHaveText(await browser.title())
      })
    })

    test.describe('There is no title and no h1 tag', () => {
      test('has the innerText equal to the value of the pathname', async ({ browser }) => {
        await openPage(browser, next, '/')
        await navigateTo(browser, 'page-without-h1-or-title')

        await expect(routeAnnouncer(browser)).toHaveText('/page-without-h1-or-title')
      })
    })
  })
})
