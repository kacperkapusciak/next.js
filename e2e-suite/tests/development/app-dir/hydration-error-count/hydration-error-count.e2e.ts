// Ported from test/development/app-dir/hydration-error-count/hydration-error-count.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectCollapsedRedbox, expectRedbox } from '../../../../support/overlay.ts'

test.describe('hydration-error-count', () => {
  const next = createNextApp({
    source: 'test/development/app-dir/hydration-error-count/hydration-error-count.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should have correct hydration error count for bad nesting', async ({ browser }) => {
    await openPage(browser, next, '/bad-nesting')

    if (process.env.__NEXT_CACHE_COMPONENTS) {
      await expectCollapsedRedbox(
        browser,
        `
       [
         {
           "componentStack": "<Page params={Promise} searchParams={Promise}>
       > <p>
       >   <p>",
           "description": "In HTML, <p> cannot be a descendant of <p>.
       This will cause a hydration error.",
           "environmentLabel": null,
           "label": "Console Error",
           "source": "app/bad-nesting/page.tsx (6:7) @ Page
       > 6 |       <p>nest</p>
           |       ^",
           "stack": [
             "p <anonymous>",
             "Page app/bad-nesting/page.tsx (6:7)",
           ],
         },
         {
           "description": "Hydration failed because the server rendered HTML didn't match the client. As a result this tree will be regenerated on the client. This can happen if a SSR-ed Client Component used:",
           "environmentLabel": null,
           "label": "Recoverable Error",
           "source": "app/bad-nesting/page.tsx (6:7) @ Page
       > 6 |       <p>nest</p>
           |       ^",
           "stack": [
             "p <anonymous>",
             "Page app/bad-nesting/page.tsx (6:7)",
           ],
         },
       ]
      `
      )
    } else {
      await expectCollapsedRedbox(
        browser,
        `
       [
         {
           "componentStack": "<Page params={Promise} searchParams={Promise}>
       > <p>
       >   <p>",
           "description": "In HTML, <p> cannot be a descendant of <p>.
       This will cause a hydration error.",
           "environmentLabel": null,
           "label": "Console Error",
           "source": "app/bad-nesting/page.tsx (6:7) @ Page
       > 6 |       <p>nest</p>
           |       ^",
           "stack": [
             "p <anonymous>",
             "Page app/bad-nesting/page.tsx (6:7)",
           ],
         },
         {
           "description": "Hydration failed because the server rendered HTML didn't match the client. As a result this tree will be regenerated on the client. This can happen if a SSR-ed Client Component used:",
           "environmentLabel": null,
           "label": "Recoverable Error",
           "source": "app/bad-nesting/page.tsx (6:7) @ Page
       > 6 |       <p>nest</p>
           |       ^",
           "stack": [
             "p <anonymous>",
             "Page app/bad-nesting/page.tsx (6:7)",
           ],
         },
       ]
      `
      )
    }

    await browser.locator('[data-nextjs-dialog-error-previous]').first().click()

    expect(await browser.locator('[data-nextjs-hydration-diff-badge]').count()).toBe(0)

    await expect(browser.locator('[data-nextjs-hydration-diff-title]').first()).toHaveText(
      'Rendered tree'
    )

    expect(
      await browser.locator('[data-nextjs-container-errors-pseudo-html-collapse-button]').count()
    ).toBe(1)
  })

  test('should have correct hydration error count for html diff', async ({ browser }) => {
    await openPage(browser, next, '/html-diff')

    if (process.env.__NEXT_CACHE_COMPONENTS) {
      await expectCollapsedRedbox(
        browser,
        `
       {
         "componentStack": "<Page params={Promise} searchParams={Promise}>
         <p>
       +   client
       -   server",
         "description": "Hydration failed because the server rendered text didn't match the client. As a result this tree will be regenerated on the client. This can happen if a SSR-ed Client Component used:",
         "environmentLabel": null,
         "label": "Recoverable Error",
         "source": "app/html-diff/page.tsx (4:10) @ Page
       > 4 |   return <p>{typeof window === 'undefined' ? 'server' : 'client'}</p>
           |          ^",
         "stack": [
           "p <anonymous>",
           "Page app/html-diff/page.tsx (4:10)",
         ],
       }
      `
      )
    } else {
      await expectCollapsedRedbox(
        browser,
        `
       {
         "componentStack": "<Page params={Promise} searchParams={Promise}>
         <p>
       +   client
       -   server",
         "description": "Hydration failed because the server rendered text didn't match the client. As a result this tree will be regenerated on the client. This can happen if a SSR-ed Client Component used:",
         "environmentLabel": null,
         "label": "Recoverable Error",
         "source": "app/html-diff/page.tsx (4:10) @ Page
       > 4 |   return <p>{typeof window === 'undefined' ? 'server' : 'client'}</p>
           |          ^",
         "stack": [
           "p <anonymous>",
           "Page app/html-diff/page.tsx (4:10)",
         ],
       }
      `
      )
    }

    expect(await browser.locator('[data-nextjs-hydration-diff-badge]').count()).toBe(1)

    await expect(browser.locator('[data-nextjs-hydration-diff-title]').first()).toHaveText(
      'client/server diff'
    )

    const collapseButton = browser
      .locator('[data-nextjs-container-errors-pseudo-html-collapse-button]')
      .first()
    const componentStack = browser.locator('.nextjs__container_errors__component-stack').first()
    await expect(collapseButton).toHaveAttribute('aria-expanded', 'false')
    await componentStack.waitFor({ timeout: 5_000 })
    expect(await componentStack.textContent()).not.toContain('RenderFromTemplateContext')

    await collapseButton.click()

    await expect(collapseButton).toHaveAttribute('aria-expanded', 'true')
    expect(await componentStack.textContent()).toContain('RenderFromTemplateContext')
  })

  test('should display correct hydration info in each hydration error view', async ({
    browser,
  }) => {
    await openPage(browser, next, '/two-issues')

    if (process.env.__NEXT_CACHE_COMPONENTS) {
      await expectCollapsedRedbox(
        browser,
        `
       [
         {
           "componentStack": "<Page params={Promise} searchParams={Promise}>
       > <p className="client">
       >   <p>",
           "description": "In HTML, <p> cannot be a descendant of <p>.
       This will cause a hydration error.",
           "environmentLabel": null,
           "label": "Console Error",
           "source": "app/two-issues/page.tsx (10:7) @ Page
       > 10 |       <p>nest</p>
            |       ^",
           "stack": [
             "p <anonymous>",
             "Page app/two-issues/page.tsx (10:7)",
           ],
         },
         {
           "componentStack": "<Page params={Promise} searchParams={Promise}>
         <p
       +   className="client"
       -   className="server"
         >",
           "description": "Hydration failed because the server rendered HTML didn't match the client. As a result this tree will be regenerated on the client. This can happen if a SSR-ed Client Component used:",
           "environmentLabel": null,
           "label": "Recoverable Error",
           "source": "app/two-issues/page.tsx (10:7) @ Page
       > 10 |       <p>nest</p>
            |       ^",
           "stack": [
             "p <anonymous>",
             "Page app/two-issues/page.tsx (10:7)",
           ],
         },
       ]
      `
      )
    } else {
      await expectCollapsedRedbox(
        browser,
        `
       [
         {
           "componentStack": "<Page params={Promise} searchParams={Promise}>
       > <p className="client">
       >   <p>",
           "description": "In HTML, <p> cannot be a descendant of <p>.
       This will cause a hydration error.",
           "environmentLabel": null,
           "label": "Console Error",
           "source": "app/two-issues/page.tsx (10:7) @ Page
       > 10 |       <p>nest</p>
            |       ^",
           "stack": [
             "p <anonymous>",
             "Page app/two-issues/page.tsx (10:7)",
           ],
         },
         {
           "componentStack": "<Page params={Promise} searchParams={Promise}>
         <p
       +   className="client"
       -   className="server"
         >",
           "description": "Hydration failed because the server rendered HTML didn't match the client. As a result this tree will be regenerated on the client. This can happen if a SSR-ed Client Component used:",
           "environmentLabel": null,
           "label": "Recoverable Error",
           "source": "app/two-issues/page.tsx (10:7) @ Page
       > 10 |       <p>nest</p>
            |       ^",
           "stack": [
             "p <anonymous>",
             "Page app/two-issues/page.tsx (10:7)",
           ],
         },
       ]
      `
      )
    }
  })

  test('should display runtime error separately from hydration errors', async ({ browser }) => {
    await openPage(browser, next, '/hydration-with-runtime-errors')

    await expectRedbox(
      browser,
      `
     [
       {
         "componentStack": "<Page params={Promise} searchParams={Promise}>
     > <p>
     >   <p>",
         "description": "In HTML, <p> cannot be a descendant of <p>.
     This will cause a hydration error.",
         "environmentLabel": null,
         "label": "Console Error",
         "source": "app/hydration-with-runtime-errors/page.tsx (12:14) @ Page
     > 12 |       sneaky <p>very sneaky</p>
          |              ^",
         "stack": [
           "p <anonymous>",
           "Page app/hydration-with-runtime-errors/page.tsx (12:14)",
         ],
       },
       {
         "description": "Hydration failed because the server rendered HTML didn't match the client. As a result this tree will be regenerated on the client. This can happen if a SSR-ed Client Component used:",
         "environmentLabel": null,
         "label": "Recoverable Error",
         "source": "app/hydration-with-runtime-errors/page.tsx (12:14) @ Page
     > 12 |       sneaky <p>very sneaky</p>
          |              ^",
         "stack": [
           "p <anonymous>",
           "Page app/hydration-with-runtime-errors/page.tsx (12:14)",
         ],
       },
       {
         "description": "runtime error",
         "environmentLabel": null,
         "label": "Runtime Error",
         "source": "app/hydration-with-runtime-errors/page.tsx (7:11) @ Page.useEffect
     >  7 |     throw new Error('runtime error')
          |           ^",
         "stack": [
           "Page.useEffect app/hydration-with-runtime-errors/page.tsx (7:11)",
         ],
       },
     ]
    `
    )
  })
})
