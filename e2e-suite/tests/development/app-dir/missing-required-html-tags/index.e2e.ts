// Ported from test/development/app-dir/missing-required-html-tags/index.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectRedbox, overlay } from '../../../../support/overlay.ts'

// TODO(restart-on-cache-miss): reenable once the bug is fixed in:
// https://github.com/vercel/next.js/pull/85818
const skip =
  process.env.__NEXT_CACHE_COMPONENTS === 'true' && 'currently broken in Cache Components'

test.describe('app-dir - missing required html tags', { skip }, () => {
  const next = createNextApp({
    source: 'test/development/app-dir/missing-required-html-tags/index.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should display correct error count in dev indicator', async ({ browser }) => {
    await openPage(browser, next, '/')
    await overlay(browser).waitForRedbox()
    // The source does not await this retry.
    await expect.poll(() => overlay(browser).hasErrorToast(), { timeout: 3_000 }).toBe(true)
    expect(await overlay(browser).getToastErrorCount()).toBe(1)
  })

  test('should show error overlay', async ({ browser }) => {
    await openPage(browser, next, '/')

    await overlay(browser).waitForRedbox()
    await expectRedbox(
      browser,
      `
     {
       "description": "Missing <html> and <body> tags in the root layout.
     Read more at https://nextjs.org/docs/messages/missing-root-layout-tags",
       "environmentLabel": null,
       "label": "Runtime Error",
       "source": null,
       "stack": [],
     }
    `
    )
  })

  test('should reload when you fix the error', async ({ browser }) => {
    let reloaded = false

    await openPage(browser, next, '/', {
      beforePageLoad(page) {
        page.on('requestfinished', (request) => {
          if (new URL(request.url()).pathname === '/') {
            reloaded = true
          }
        })
      },
    })

    await expectRedbox(
      browser,
      `
     {
       "description": "Missing <html> and <body> tags in the root layout.
     Read more at https://nextjs.org/docs/messages/missing-root-layout-tags",
       "environmentLabel": null,
       "label": "Runtime Error",
       "source": null,
       "stack": [],
     }
    `
    )

    reloaded = false

    await Promise.all([
      next.patchFile('app/layout.js', (code) =>
        code!.replace('return children', 'return <body>{children}</body>')
      ),
      expect.poll(() => reloaded, { timeout: 10_000 }).toBe(true),
    ])

    // 3 s of retries, plus the 5 s the matcher waits for the overlay in the last one.
    await expect(() =>
      expectRedbox(
        browser,
        `
       {
         "description": "Missing <html> tags in the root layout.
       Read more at https://nextjs.org/docs/messages/missing-root-layout-tags",
         "environmentLabel": null,
         "label": "Runtime Error",
         "source": null,
         "stack": [],
       }
      `
      )
    ).toPass({ timeout: 8_000 })

    reloaded = false

    await Promise.all([
      next.patchFile('app/layout.js', (code) =>
        code!.replace(
          'return <body>{children}</body>',
          'return <html><body>{children}</body></html>'
        )
      ),
      expect.poll(() => reloaded, { timeout: 10_000 }).toBe(true),
    ])

    await overlay(browser).waitForNoRedbox()
    await expect(browser.locator('p').first()).toHaveText('hello world')

    // Reintroduce the bug, but only missing html tag
    await next.patchFile('app/layout.js', (code) =>
      code!.replace('return <html><body>{children}</body></html>', 'return children')
    )

    // TODO(NDX-768): Should show "missing tags" error
    await overlay(browser).waitForNoRedbox()
  })
})
