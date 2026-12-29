// Ported from test/e2e/app-dir/catch-error/catch-error-react-compiler.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

// FIXME: If NEXT_TEST_REACT_VERSION is set, skip the test for now. Need to address react/compiler-runtime
// compatibility with React below 19.
const isReact18 = parseInt(process.env.NEXT_TEST_REACT_VERSION || '', 10) === 18
const skip = isReact18 && 'react/compiler-runtime is not compatible with React below 19'

test.describe('app-dir - catchError with react compiler', { skip }, () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/catch-error/catch-error-react-compiler.test.ts',
    setup: {
      nextConfig: {
        reactCompiler: true,
      },
      dependencies: {
        'babel-plugin-react-compiler': 'latest',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should recover Client Component error after reset', async ({ browser }) => {
    await openPage(browser, next, '/client-component')

    // Try triggering and resetting a few times in a row
    for (let i = 0; i < 5; i++) {
      await browser.locator('#error-trigger-button').click()
      await expect(browser.locator('#error-boundary-message')).toHaveText('this is a test', {
        timeout: 10_000,
      })

      await browser.locator('#reset').click()
      await expect(browser.locator('#error-trigger-button')).toHaveText('Trigger Error!', {
        timeout: 10_000,
      })
    }
  })

  test('should recover Client Component error after retry', async ({ browser }) => {
    await openPage(browser, next, '/client-component')

    // Try triggering and retrying a few times in a row
    for (let i = 0; i < 5; i++) {
      await browser.locator('#error-trigger-button').click()
      await expect(browser.locator('#error-boundary-message')).toHaveText('this is a test', {
        timeout: 10_000,
      })

      await browser.locator('#retry').click()
      await expect(browser.locator('#error-trigger-button')).toHaveText('Trigger Error!', {
        timeout: 10_000,
      })
    }
  })

  test('should recover Server Component error after retry', async ({ browser }) => {
    await openPage(browser, next, '/server-component')

    await expect(browser.locator('#error-boundary-message')).toHaveText(
      next.isNextDev
        ? 'this is a test'
        : 'Minified React error #441; visit https://react.dev/errors/441 for the full message or use the non-minified dev environment for full errors and additional helpful warnings.'
    )

    await browser.locator('#retry').click()
    await expect(browser.locator('#recover')).toHaveText('Recovered', { timeout: 10_000 })
  })

  test('should recover after reset on Pages Router', async ({ browser }) => {
    await openPage(browser, next, '/pages-router')

    await browser.locator('#pages-trigger').click()
    await expect(browser.locator('#pages-error-message')).toHaveText('this is a pages test', {
      timeout: 10_000,
    })

    await browser.evaluate(`document.getElementById('pages-reset')?.click() ?? null`)
    await expect(browser.locator('#pages-trigger')).toHaveText('Trigger Error!', {
      timeout: 10_000,
    })
  })

  test('should throw when retry is called on Pages Router', async ({ browser }) => {
    await openPage(browser, next, '/pages-router')

    await browser.locator('#pages-trigger').click()
    await browser.locator('#pages-error-message').waitFor({ timeout: 10_000 })

    await browser.evaluate(`document.getElementById('pages-retry')?.click() ?? null`)
    await expect(browser.locator('#pages-retry-error')).toHaveText(
      '`retry()` can only be used in the App Router. Use `reset()` in the Pages Router.',
      { timeout: 10_000 }
    )
  })
})
