// Ported from test/e2e/app-dir/global-error/basic/index.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'
import { expectRedbox } from '../../../../../support/overlay.ts'

test.describe('app dir - global-error', () => {
  const next = createNextApp({ source: 'test/e2e/app-dir/global-error/basic/index.test.ts' })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should trigger error component when an error happens during rendering', async ({
    browser,
  }) => {
    await openPage(browser, next, '/client')
    await browser.locator('#error-trigger-button').first().click()

    if (isNextDev) {
      await expectRedbox(
        browser,
        `
       {
         "description": "Client error",
         "environmentLabel": null,
         "label": "Runtime Error",
         "source": "app/client/page.js (8:11) @ Page
       >  8 |     throw new Error('Client error')
            |           ^",
         "stack": [
           "Page app/client/page.js (8:11)",
         ],
       }
      `
      )
    }
    await expect(browser.locator('#error').first()).toHaveText('Global error: Error: Client error')
  })

  test('should render global error for error in server components', async ({ browser }) => {
    await openPage(browser, next, '/rsc')
    await expect(browser.locator('h1').first()).toHaveText('Global Error')

    if (isNextDev) {
      await expectRedbox(
        browser,
        `
       {
         "description": "server page error",
         "environmentLabel": "Server",
         "label": "Runtime Error",
         "source": "app/rsc/page.js (2:9) @ page
       > 2 |   throw new Error('server page error')
           |         ^",
         "stack": [
           "page app/rsc/page.js (2:9)",
         ],
       }
      `
      )
    }
    // Show original error message in dev mode, but hide with the react fallback RSC error message in production mode
    await expect(browser.locator('#error').first()).toHaveText(
      isNextDev
        ? 'Global error: Error: server page error'
        : 'Global error: Error: Minified React error #441; visit https://react.dev/errors/441 for the full message or use the non-minified dev environment for full errors and additional helpful warnings.'
    )
    expect(await browser.locator('#digest').first().textContent()).toMatch(/\w+/)
  })

  test('should render global error for error in client components during SSR', async ({
    browser,
  }) => {
    await openPage(browser, next, '/ssr')

    if (isNextDev) {
      await expectRedbox(
        browser,
        `
       {
         "description": "client page error",
         "environmentLabel": null,
         "label": "Runtime Error",
         "source": "app/ssr/page.js (4:9) @ page
       > 4 |   throw new Error('client page error')
           |         ^",
         "stack": [
           "page app/ssr/page.js (4:9)",
         ],
       }
      `
      )
    }
    await expect(browser.locator('h1').first()).toHaveText('Global Error')
    await expect(browser.locator('#error').first()).toHaveText(
      'Global error: Error: client page error'
    )

    expect(await browser.evaluate("!!document.querySelector('#digest')")).toBeFalsy()
  })

  test('should render global error when undefined is thrown in a server component', async ({
    browser,
  }) => {
    await openPage(browser, next, '/rsc-throw-undefined')
    // Non-error values thrown during RSC render get wrapped in an Error when transported.
    await browser.locator('#error').first().waitFor({ timeout: 10_000 })
    await expect(browser.locator('#error').first()).toHaveText(
      isNextDev
        ? 'Global error: Error: undefined'
        : 'Global error: Error: Minified React error #441; visit https://react.dev/errors/441 for the full message or use the non-minified dev environment for full errors and additional helpful warnings.'
    )
    await expect(browser.locator('h1').first()).toHaveText('Global Error')
  })

  test('should render global error when null is thrown in a server component', async ({
    browser,
  }) => {
    await openPage(browser, next, '/rsc-throw-null')
    // Non-error values thrown during RSC render get wrapped in an Error when transported.
    await browser.locator('#error').first().waitFor({ timeout: 10_000 })
    await expect(browser.locator('#error').first()).toHaveText(
      isNextDev
        ? 'Global error: Error: null'
        : 'Global error: Error: Minified React error #441; visit https://react.dev/errors/441 for the full message or use the non-minified dev environment for full errors and additional helpful warnings.'
    )
    await expect(browser.locator('h1').first()).toHaveText('Global Error')
  })

  test('should render global error when undefined is thrown in a client component', async ({
    browser,
  }) => {
    await openPage(browser, next, '/client-throw-undefined')
    await browser.locator('#error-trigger-button').first().click()
    await browser.locator('#error').first().waitFor({ timeout: 10_000 })
    await expect(browser.locator('#error').first()).toHaveText('Global error: undefined')
    await expect(browser.locator('h1').first()).toHaveText('Global Error')
  })

  test('should render global error when null is thrown in a client component', async ({
    browser,
  }) => {
    await openPage(browser, next, '/client-throw-null')
    await browser.locator('#error-trigger-button').first().click()
    await browser.locator('#error').first().waitFor({ timeout: 10_000 })
    await expect(browser.locator('#error').first()).toHaveText('Global error: null')
    await expect(browser.locator('h1').first()).toHaveText('Global Error')
  })

  test('should catch metadata error in error boundary if presented', async ({ browser }) => {
    await openPage(browser, next, '/metadata-error-with-boundary')

    await expect(browser.locator('#error').first()).toHaveText('Local error boundary')
    expect(await browser.evaluate("!!document.querySelector('#digest')")).toBeFalsy()
  })

  test('should catch metadata error in global-error if no error boundary is presented', async ({
    browser,
  }) => {
    await openPage(browser, next, '/metadata-error-without-boundary')

    if (isNextDev) {
      await expectRedbox(
        browser,
        `
       {
         "description": "Metadata error",
         "environmentLabel": "Server",
         "label": "Runtime Error",
         "source": "app/metadata-error-without-boundary/page.js (4:9) @ Module.generateMetadata
       > 4 |   throw new Error('Metadata error')
           |         ^",
         "stack": [
           "Module.generateMetadata app/metadata-error-without-boundary/page.js (4:9)",
         ],
       }
      `
      )
    }
    await expect(browser.locator('h1').first()).toHaveText('Global Error')
    await expect(browser.locator('#error').first()).toHaveText(
      isNextDev
        ? 'Global error: Error: Metadata error'
        : 'Global error: Error: Minified React error #441; visit https://react.dev/errors/441 for the full message or use the non-minified dev environment for full errors and additional helpful warnings.'
    )
  })

  test('should catch the client error thrown in the nested routes', async ({ browser }) => {
    await openPage(browser, next, '/nested/nested')
    if (isNextDev) {
      await expectRedbox(
        browser,
        `
       {
         "description": "nested error",
         "environmentLabel": null,
         "label": "Runtime Error",
         "source": "app/nested/nested/page.js (15:11) @ ClientPage
       > 15 |     throw Error('nested error')
            |           ^",
         "stack": [
           "ClientPage app/nested/nested/page.js (15:11)",
         ],
       }
      `
      )
    }
    await expect(browser.locator('h1').first()).toHaveText('Global Error')
    await expect(browser.locator('#error').first()).toHaveText('Global error: Error: nested error')
  })
})
