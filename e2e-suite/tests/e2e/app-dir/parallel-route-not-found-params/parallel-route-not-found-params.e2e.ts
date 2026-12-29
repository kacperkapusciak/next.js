// Ported from test/e2e/app-dir/parallel-route-not-found-params/parallel-route-not-found-params.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'

test.describe('parallel-route-not-found', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/parallel-route-not-found-params/parallel-route-not-found-params.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  async function expectNoErrors() {
    await expect
      .poll(
        async () => {
          const cliOutput = await next.get<string>('cliOutput')
          if (cliOutput.includes('TypeError') || cliOutput.includes('Warning')) {
            return 'has-errors'
          }

          return 'success'
        },
        { timeout: 30_000 }
      )
      .toBe('success')
  }

  test('should behave correctly without any errors', async ({ browser }) => {
    await openPage(browser, next, '/en')
    const body = browser.locator('body').first()

    // Deploy doesn't have access to runtime logs
    if (!isNextDeploy) {
      await expectNoErrors()
    }

    expect(await body.textContent()).not.toContain('Interception Modal')
    await expect(body).toContainText('Locale: en')

    await browser.locator("[href='/en/show']").first().click({ timeout: 5_000 })

    // Deploy doesn't have access to runtime logs
    if (!isNextDeploy) {
      await expectNoErrors()
    }

    await expect(body).toContainText('Interception Modal', { timeout: 30_000 })
    await expect(body).toContainText('Locale: en', { timeout: 30_000 })

    await browser.reload()
    await expect(body).toContainText('Regular Modal Page', { timeout: 30_000 })
    await expect(body).toContainText('Locale: en', { timeout: 30_000 })
  })

  test('should handle the not found case correctly without any errors', async ({ browser }) => {
    await openPage(browser, next, '/de/show')

    // Deploy doesn't have access to runtime logs
    if (!isNextDeploy) {
      await expectNoErrors()
    }

    await expect(browser.locator('body').first()).toContainText('Custom Not Found')
  })
})
