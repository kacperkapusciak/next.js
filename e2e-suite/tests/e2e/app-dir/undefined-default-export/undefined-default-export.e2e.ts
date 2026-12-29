// Ported from test/e2e/app-dir/undefined-default-export/undefined-default-export.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectRedbox } from '../../../../support/overlay.ts'

test.describe('Undefined default export', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/undefined-default-export/undefined-default-export.test.ts',
    setup: {
      skipStart: !isNextDev,
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (isNextDev) {
    test('should error if page component does not have default export', async ({ browser }) => {
      await openPage(browser, next, '/specific-path/1')

      await expectRedbox(
        browser,
        `
       {
         "description": "The default export is not a React Component in "/specific-path/1/page"",
         "environmentLabel": null,
         "label": "Runtime Error",
         "source": null,
         "stack": [],
       }
      `
      )
    })

    test('should error if layout component does not have default export', async ({ browser }) => {
      await openPage(browser, next, '/specific-path/2')

      await expectRedbox(
        browser,
        `
       {
         "description": "The default export is not a React Component in "/specific-path/2/layout"",
         "environmentLabel": null,
         "label": "Runtime Error",
         "source": null,
         "stack": [],
       }
      `
      )
    })

    test('should error if not-found component does not have default export when trigger not-found boundary', async ({
      browser,
    }) => {
      await openPage(browser, next, '/will-not-found')

      await expectRedbox(
        browser,
        `
       {
         "description": "The default export is not a React Component in "/will-not-found/not-found"",
         "environmentLabel": null,
         "label": "Runtime Error",
         "source": null,
         "stack": [],
       }
      `
      )
    })
  } else {
    test('errors the build with helpful error messages', async () => {
      expect(
        await next.call('start').then(
          () => 'started',
          () => 'failed'
        )
      ).toBe('failed')
      const cliOutput = await next.get<string>('cliOutput')

      expect(cliOutput).toContain(
        `Error occurred prerendering page "/specific-path/1". Read more: https://nextjs.org/docs/messages/prerender-error
Error: The default export is not a React Component in "/specific-path/1/page"`
      )

      expect(cliOutput).toContain(
        `Error occurred prerendering page "/specific-path/2". Read more: https://nextjs.org/docs/messages/prerender-error
Error: The default export is not a React Component in "/specific-path/2/layout"`
      )

      expect(cliOutput).toContain(
        `Error occurred prerendering page "/will-not-found". Read more: https://nextjs.org/docs/messages/prerender-error
Error: The default export is not a React Component in "/will-not-found/not-found"`
      )
    })
  }
})
