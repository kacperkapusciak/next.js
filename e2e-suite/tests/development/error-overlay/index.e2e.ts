// Ported from test/development/error-overlay/index.test.tsx
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { waitForIdleNetwork } from '../../../support/live-page.ts'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { expectCollapsedRedbox, overlay } from '../../../support/overlay.ts'

test.describe('DevErrorOverlay', () => {
  const next = createNextApp({ source: 'test/development/error-overlay/index.test.tsx' })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('loads fonts successfully', async ({ browser }) => {
    const woff2Requests: { url: string; status: number }[] = []
    await openPage(browser, next, '/hydration-error', {
      beforePageLoad: (page) => {
        page.route('**/*.woff2', async (route) => {
          const response = await route.fetch()
          woff2Requests.push({
            url: route.request().url(),
            status: response.status(),
          })
          await route.continue()
        })
      },
    })

    await overlay(browser).waitForRedbox()
    await waitForIdleNetwork()

    // Verify woff2 files were requested and loaded successfully
    expect(woff2Requests.length).toBeGreaterThan(0)
    for (const request of woff2Requests) {
      expect(request.status).toBe(200)
    }
  })

  test('shows Error.cause in the error overlay', async ({ browser }) => {
    await openPage(browser, next, '/error-cause')

    await expectCollapsedRedbox(
      browser,
      `
     {
       "cause": [
         {
           "label": "Caused by: TypeError",
           "message": "Connection refused",
           "source": "app/error-cause/page.tsx (6:16) @ Page
     > 6 |   const root = new TypeError('Connection refused')
         |                ^",
           "stack": [
             "Page app/error-cause/page.tsx (6:16)",
           ],
         },
       ],
       "description": "Database query failed",
       "environmentLabel": null,
       "label": "Console Error",
       "source": "app/error-cause/page.tsx (7:15) @ Page
     >  7 |   const mid = new Error('Database query failed', { cause: root })
          |               ^",
       "stack": [
         "Page app/error-cause/page.tsx (7:15)",
       ],
     }
    `,
      { next }
    )
  })

  test('shows nested Error.cause chain in the error overlay', async ({ browser }) => {
    await openPage(browser, next, '/error-cause-nested')

    await expectCollapsedRedbox(
      browser,
      `
     {
       "cause": [
         {
           "label": "Caused by: Error",
           "message": "Database query failed",
           "source": "app/error-cause-nested/page.tsx (7:15) @ Page
     >  7 |   const mid = new Error('Database query failed', { cause: root })
          |               ^",
           "stack": [
             "Page app/error-cause-nested/page.tsx (7:15)",
           ],
         },
         {
           "label": "Caused by: TypeError",
           "message": "Connection refused",
           "source": "app/error-cause-nested/page.tsx (6:16) @ Page
     > 6 |   const root = new TypeError('Connection refused')
         |                ^",
           "stack": [
             "Page app/error-cause-nested/page.tsx (6:16)",
           ],
         },
       ],
       "description": "Failed to load user",
       "environmentLabel": null,
       "label": "Console Error",
       "source": "app/error-cause-nested/page.tsx (8:15) @ Page
     >  8 |   const top = new Error('Failed to load user', { cause: mid })
          |               ^",
       "stack": [
         "Page app/error-cause-nested/page.tsx (8:15)",
       ],
     }
    `,
      { next }
    )
  })

  test('ignores non-Error cause in the error overlay', async ({ browser }) => {
    await openPage(browser, next, '/error-cause-non-error')

    await expectCollapsedRedbox(
      browser,
      `
     {
       "description": "Something went wrong",
       "environmentLabel": null,
       "label": "Console Error",
       "source": "app/error-cause-non-error/page.tsx (6:15) @ Page
     > 6 |   const err = new Error('Something went wrong', {
         |               ^",
       "stack": [
         "Page app/error-cause-non-error/page.tsx (6:15)",
       ],
     }
    `,
      { next }
    )
  })

  test('shows AggregateError.errors in the error overlay', async ({ browser }) => {
    await openPage(browser, next, '/error-aggregate')

    await expectCollapsedRedbox(
      browser,
      `
     {
       "aggregateErrors": [
         {
           "label": "1 of 2: Error",
           "message": "Error one",
           "source": "app/error-aggregate/page.tsx (6:18) @ Page
     > 6 |   const error1 = new Error('Error one')
         |                  ^",
           "stack": [
             "Page app/error-aggregate/page.tsx (6:18)",
           ],
         },
         {
           "label": "2 of 2: TypeError",
           "message": "Error two",
           "source": "app/error-aggregate/page.tsx (7:18) @ Page
     >  7 |   const error2 = new TypeError('Error two')
          |                  ^",
           "stack": [
             "Page app/error-aggregate/page.tsx (7:18)",
           ],
         },
       ],
       "description": "Multiple errors occurred",
       "environmentLabel": null,
       "label": "Console AggregateError",
       "source": "app/error-aggregate/page.tsx (8:15) @ Page
     >  8 |   const agg = new AggregateError([error1, error2], 'Multiple errors occurred')
          |               ^",
       "stack": [
         "Page app/error-aggregate/page.tsx (8:15)",
       ],
     }
    `,
      { next }
    )
  })

  test('shows AggregateError.errors with cause chains in the error overlay', async ({
    browser,
  }) => {
    await openPage(browser, next, '/error-aggregate-with-cause')

    await expectCollapsedRedbox(
      browser,
      `
     {
       "aggregateErrors": [
         {
           "label": "1 of 2: Error",
           "message": "Database query failed",
           "source": "app/error-aggregate-with-cause/page.tsx (7:18) @ Page
     >  7 |   const error1 = new Error('Database query failed', { cause: root })
          |                  ^",
           "stack": [
             "Page app/error-aggregate-with-cause/page.tsx (7:18)",
           ],
         },
         {
           "label": "2 of 2: Error",
           "message": "Cache miss",
           "source": "app/error-aggregate-with-cause/page.tsx (8:18) @ Page
     >  8 |   const error2 = new Error('Cache miss')
          |                  ^",
           "stack": [
             "Page app/error-aggregate-with-cause/page.tsx (8:18)",
           ],
         },
       ],
       "cause": [
         {
           "label": "Caused by: TypeError",
           "message": "Connection refused",
           "source": "app/error-aggregate-with-cause/page.tsx (6:16) @ Page
     > 6 |   const root = new TypeError('Connection refused')
         |                ^",
           "stack": [
             "Page app/error-aggregate-with-cause/page.tsx (6:16)",
           ],
         },
       ],
       "description": "Multiple failures occurred",
       "environmentLabel": null,
       "label": "Console AggregateError",
       "source": "app/error-aggregate-with-cause/page.tsx (9:15) @ Page
     >  9 |   const agg = new AggregateError([error1, error2], 'Multiple failures occurred')
          |               ^",
       "stack": [
         "Page app/error-aggregate-with-cause/page.tsx (9:15)",
       ],
     }
    `,
      { next }
    )
  })

  test('filters non-Error items from AggregateError.errors', async ({ browser }) => {
    await openPage(browser, next, '/error-aggregate-non-errors')

    await expectCollapsedRedbox(
      browser,
      `
     {
       "aggregateErrors": [
         {
           "label": "1 of 1: Error",
           "message": "Real error",
           "source": "app/error-aggregate-non-errors/page.tsx (7:26) @ Page
     >  7 |     ['string error', 42, new Error('Real error')],
          |                          ^",
           "stack": [
             "Page app/error-aggregate-non-errors/page.tsx (7:26)",
           ],
         },
       ],
       "description": "Mixed errors",
       "environmentLabel": null,
       "label": "Console AggregateError",
       "source": "app/error-aggregate-non-errors/page.tsx (6:15) @ Page
     > 6 |   const agg = new AggregateError(
         |               ^",
       "stack": [
         "Page app/error-aggregate-non-errors/page.tsx (6:15)",
       ],
     }
    `,
      { next }
    )
  })

  test('should load dev overlay styles successfully', async ({ browser }) => {
    await openPage(browser, next, '/hydration-error')

    await overlay(browser).waitForRedbox()

    // check the data-nextjs-dialog-header="true" DOM element styles under redbox is applied
    expect(
      await browser
        .locator(
          'nextjs-portal [aria-labelledby="nextjs__container_errors_label"] [data-nextjs-dialog-header="true"]'
        )
        .isVisible()
    ).toBe(true)
    // get computed styles
    const styles = await browser.evaluate(() => {
      const root = document.querySelector('nextjs-portal')!.shadowRoot!
      const dialogHeader = root.querySelector(
        '[aria-labelledby="nextjs__container_errors_label"] [data-nextjs-dialog-header="true"]'
      )!
      const { backgroundColor, color } = window.getComputedStyle(dialogHeader)
      return { backgroundColor, color }
    })

    expect(styles).toEqual({
      backgroundColor: 'rgba(0, 0, 0, 0)',
      color: 'rgb(117, 117, 117)',
    })
  })
})
