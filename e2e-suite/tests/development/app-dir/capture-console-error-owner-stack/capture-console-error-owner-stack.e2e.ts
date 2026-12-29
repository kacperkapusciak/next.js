// Ported from test/development/app-dir/capture-console-error-owner-stack/capture-console-error-owner-stack.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../../support/open.ts'
import { expectCollapsedRedbox, overlay } from '../../../../support/overlay.ts'

test.describe('app-dir - capture-console-error-owner-stack', () => {
  const next = createNextApp({
    source:
      'test/development/app-dir/capture-console-error-owner-stack/capture-console-error-owner-stack.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should capture browser console error and format the error message', async ({ browser }) => {
    await openPage(browser, next, '/browser/event')
    await browser.locator('button').first().click()

    await expectCollapsedRedbox(
      browser,
      `
     {
       "description": "trigger an console <error>",
       "environmentLabel": null,
       "label": "Console Error",
       "source": "app/browser/event/page.js (7:17) @ onClick
     >  7 |         console.error('trigger an console <%s>', 'error')
          |                 ^",
       "stack": [
         "onClick app/browser/event/page.js (7:17)",
         "button <anonymous>",
         "Page app/browser/event/page.js (5:5)",
       ],
     }
    `
    )
  })

  test('should capture browser console error in render and dedupe if necessary', async ({
    browser,
  }) => {
    await openPage(browser, next, '/browser/render')

    await expectCollapsedRedbox(
      browser,
      `
     {
       "description": "trigger an console.error in render",
       "environmentLabel": null,
       "label": "Console Error",
       "source": "app/browser/render/page.js (4:11) @ Page
     > 4 |   console.error('trigger an console.error in render')
         |           ^",
       "stack": [
         "Page app/browser/render/page.js (4:11)",
       ],
     }
    `
    )
  })

  test('should capture browser console error in render and dedupe when multi same errors logged', async ({
    browser,
  }) => {
    await openPage(browser, next, '/browser/render')

    await expectCollapsedRedbox(
      browser,
      `
     {
       "description": "trigger an console.error in render",
       "environmentLabel": null,
       "label": "Console Error",
       "source": "app/browser/render/page.js (4:11) @ Page
     > 4 |   console.error('trigger an console.error in render')
         |           ^",
       "stack": [
         "Page app/browser/render/page.js (4:11)",
       ],
     }
    `
    )
  })

  test('should capture server replay string error from console error', async ({ browser }) => {
    await openPage(browser, next, '/ssr')

    await expectCollapsedRedbox(
      browser,
      `
     {
       "description": "ssr console error:client",
       "environmentLabel": null,
       "label": "Console Error",
       "source": "app/ssr/page.js (4:11) @ Page
     > 4 |   console.error(
         |           ^",
       "stack": [
         "Page app/ssr/page.js (4:11)",
       ],
     }
    `
    )
  })

  test('should capture server replay error instance from console error', async ({ browser }) => {
    await openPage(browser, next, '/ssr-error-instance')

    await expectCollapsedRedbox(
      browser,
      `
     {
       "description": "page error",
       "environmentLabel": null,
       "label": "Console Error",
       "source": "app/ssr-error-instance/page.js (4:17) @ Page
     > 4 |   console.error(new Error('page error'))
         |                 ^",
       "stack": [
         "Page app/ssr-error-instance/page.js (4:17)",
       ],
     }
    `
    )
  })

  test('should be able to capture rsc logged error', async ({ browser }) => {
    await openPage(browser, next, '/rsc')

    await expectCollapsedRedbox(
      browser,
      `
     {
       "description": "boom",
       "environmentLabel": "Server",
       "label": "Console Error",
       "source": "app/rsc/page.js (2:17) @ Page
     > 2 |   console.error(new Error('boom'))
         |                 ^",
       "stack": [
         "Page app/rsc/page.js (2:17)",
         "Page <anonymous>",
       ],
     }
    `
    )
  })

  test('should display the error message in error event when event.error is not present', async ({
    browser,
  }) => {
    await openPage(browser, next, '/browser/error-event', { recordLogs: true })
    await browser.locator('button').first().click()

    await overlay(browser).waitForNoRedbox()

    // `assertNoConsoleErrors()` of `next-test-utils`.
    const warningsAndErrors = (await browserLogs(browser)).filter(
      (log) =>
        log.source === 'warning' ||
        (log.source === 'error' &&
          // These are expected when we visit 404 pages.
          !log.message.startsWith(
            'Failed to load resource: the server responded with a status of 404'
          ))
    )
    expect(warningsAndErrors).toEqual([])
  })
})
