// Ported from test/e2e/app-dir/rewrites-redirects/rewrites-redirects.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'

test.describe('redirects and rewrites', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/rewrites-redirects/rewrites-redirects.test.ts',
    setup: {
      dependencies: {
        '@types/react': 'latest',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // TODO: investigate test failures on deploy
  if (isNextDeploy) {
    test('should skip for deploy', () => {})
    return
  }
  /**
   * All test will use a link/button to navigate to '/*-before' which should be redirected by correct redirect/rewrite to '/*-after'
   */
  for (const testType of ['link', 'button']) {
    test.describe(`navigation using ${testType}`, () => {
      test('should rewrite from middleware correctly', async ({ browser }) => {
        await openPage(browser, next, '/')
        await browser.locator(`#${testType}-middleware-rewrite`).click()
        await browser.locator('.page_middleware-rewrite-after').waitFor({ timeout: 10_000 })
        const url = new URL(await browser.url())
        expect(url.pathname).toMatch(/-before$/)
      })

      test('should redirect from middleware correctly', async ({ browser }) => {
        await openPage(browser, next, '/')
        await browser.locator(`#${testType}-middleware-redirect`).click()
        await browser.locator('.page_middleware-redirect-after').waitFor({ timeout: 10_000 })
        const url = new URL(await browser.url())
        expect(url.pathname).toMatch(/-after$/)
      })

      test('should rewrite from next.config.js correctly', async ({ browser }) => {
        await openPage(browser, next, '/')
        await browser.locator(`#${testType}-config-rewrite`).click()
        await browser.locator('.page_config-rewrite-after').waitFor({ timeout: 10_000 })
        const url = new URL(await browser.url())
        expect(url.pathname).toMatch(/-before$/)
      })

      test('should redirect from next.config.js correctly', async ({ browser }) => {
        await openPage(browser, next, '/')
        await browser.locator(`#${testType}-config-redirect`).click()
        await browser.locator('.page_config-redirect-after').waitFor({ timeout: 10_000 })
        const url = new URL(await browser.url())
        expect(url.pathname).toMatch(/-after$/)
      })

      test('should redirect using catchall from next.config.js correctly', async ({ browser }) => {
        await openPage(browser, next, '/')
        await browser.locator(`#${testType}-config-redirect-catchall`).click()
        await browser
          .locator('.page_config-redirect-catchall-after_thing')
          .waitFor({ timeout: 10_000 })
        const url = new URL(await browser.url())
        expect(url.pathname).toMatch(/-after\/thing$/)
      })

      test('should redirect from next.config.js correctly with empty query params', async ({
        browser,
      }) => {
        await openPage(browser, next, '/?q=1&=')
        await browser.locator(`#${testType}-config-redirect`).click()
        await browser.locator('.page_config-redirect-after').waitFor({ timeout: 10_000 })
        const url = new URL(await browser.url())
        expect(url.pathname).toMatch(/-after$/)
      })
    })
  }

  test('redirects to exotic url schemes preserving slashes', async () => {
    const response = await fetch(`${next.url}/config-redirect-itms-apps-slashes`, {
      redirect: 'manual',
    })

    expect(response.headers.get('location')).toEqual(
      'itms-apps://apps.apple.com/de/app/xcode/id497799835?l=en-GB&mt=12'
    )
    expect(response.status).toBe(308)
  })

  test('redirects to exotic url schemes without adding unwanted slashes', async () => {
    const response = await fetch(`${next.url}/config-redirect-itms-apps-no-slashes`, {
      redirect: 'manual',
    })

    expect(response.headers.get('location')).toEqual(
      'itms-apps:apps.apple.com/de/app/xcode/id497799835?l=en-GB&mt=12'
    )
    expect(response.status).toBe(308)
  })
})
