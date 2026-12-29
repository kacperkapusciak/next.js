// Ported from test/development/app-dir/ssr-only-error/ssr-only-error.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../../support/open.ts'
import { expectCollapsedRedbox, overlay } from '../../../../support/overlay.ts'
import { elementText } from '../element.util.ts'

test.describe('ssr-only-error', () => {
  const next = createNextApp({
    source: 'test/development/app-dir/ssr-only-error/ssr-only-error.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should show ssr only error in error overlay', async ({ browser }) => {
    await openPage(browser, next, '/')

    // TODO(veil): Missing Owner Stack (NDX-905)
    await expectCollapsedRedbox(
      browser,
      `
     {
       "description": "SSR only error",
       "environmentLabel": null,
       "label": "Runtime Error",
       "source": "app/page.tsx (5:11) @ Component
     > 5 |     throw new Error('SSR only error')
         |           ^",
       "stack": [
         "Component app/page.tsx (5:11)",
       ],
     }
    `
    )
  })

  test('should not handle internal nextjs errors that will be handled by error boundaries', async ({
    browser,
  }) => {
    await openPage(browser, next, '/notfound', {
      pushErrorAsConsoleLog: true,
    })

    await overlay(browser).waitForNoRedbox()
    expect(await overlay(browser).hasErrorToast()).toBe(false)

    const text = await elementText(browser, 'body')
    expect(text).toBe('404\nThis page could not be found.')

    // Assert there's only one console.error from browser itself
    const errorLogs = (await browserLogs(browser)).filter((log) => log.source === 'error')

    expect(errorLogs).toEqual([
      expect.objectContaining({
        source: 'error',
        message: expect.stringContaining('the server responded with a status of 404'),
      }),
    ])
  })
})
