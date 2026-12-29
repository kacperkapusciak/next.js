// Ported from test/e2e/app-dir/javascript-urls/javascript-urls.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { browserLogs, openPage, type LivePage } from '../../../../support/open.ts'
import { expectInlineSnapshot, overlay } from '../../../../support/overlay.ts'

interface Case {
  title: string
  path: string
  trigger: string
  safePath: string
  /** The description of the error overlay that opens in development. */
  redbox?: string
  skip?: string | false
}

test.describe('javascript-urls', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/javascript-urls/javascript-urls.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  /**
   * Creates a beforePageLoad handler that intercepts navigation requests
   * and tracks them for later assertion.
   */
  function createNavigationInterceptor() {
    const navigationRequests: string[] = []

    const beforePageLoad = (page: LivePage) => {
      page.on('request', (request) => {
        if (request.resourceType() === 'document') {
          navigationRequests.push(request.url())
        }
      })
    }

    const getNavigationRequests = () => navigationRequests

    return { beforePageLoad, getNavigationRequests }
  }

  /**
   * Helper to test that a javascript: URL is blocked.
   * Waits for the security error to appear in logs (confirming the click was processed),
   * then asserts no navigation requests were made.
   */
  async function expectJavascriptUrlBlocked(
    browser: Browser,
    initialUrl: string,
    getNavigationRequests: () => string[]
  ) {
    const errorMessage = 'has blocked a javascript: URL as a security precaution.'
    // Wait for the security error to appear in logs, confirming the click was processed
    await expect
      .poll(
        async () => {
          const logs = await browserLogs(browser)
          return logs.filter((log) => log.source === 'error' && log.message.includes(errorMessage))
            .length
        },
        { timeout: 3_000 }
      )
      .toBeGreaterThan(0)

    // Verify no navigation requests were made after the initial page load
    const postLoadNavigations = getNavigationRequests().filter(
      (url) => !url.includes(new URL(initialUrl).pathname)
    )
    expect(postLoadNavigations).toHaveLength(0)

    // Verify URL hasn't changed
    expect(await browser.url()).toBe(initialUrl)
  }

  const cases: Case[] = [
    {
      title: 'should prevent javascript URLs in link `href`',
      path: '/app/link-href',
      trigger: 'a',
      safePath: '/app/safe',
    },
    {
      title: 'should prevent javascript URLs in link `as`',
      path: '/app/link-as',
      trigger: 'a',
      safePath: '/app/safe',
    },
    {
      title: 'should prevent javascript URLs in route.push',
      path: '/app/router-push',
      trigger: 'button',
      safePath: '/app/safe',
    },
    {
      title: 'should prevent javascript URLs in route.replace',
      path: '/app/router-replace',
      trigger: 'button',
      safePath: '/app/safe',
    },
    {
      title: 'should prevent javascript URLs in route.prefetch',
      path: '/app/router-prefetch',
      trigger: 'button',
      safePath: '/app/safe',
    },
    {
      title: 'should prevent javascript URLs in server action redirect through onClick',
      path: '/app/action-redirect-onclick',
      trigger: 'button',
      safePath: '/app/safe',
    },
    {
      title: 'should prevent javascript URLs in server action redirect through form action',
      path: '/app/action-redirect-form',
      trigger: 'button',
      safePath: '/app/safe',
    },
    {
      title: 'should prevent javascript URLs in pages router Link component',
      path: '/pages/link-href',
      trigger: 'a',
      safePath: '/pages/safe',
      redbox: `"React has blocked a javascript: URL as a security precaution."`,
      // React 18 did not block JavaScript URLs, it was just a console error.
      skip: forceGate('!react18'),
    },
    {
      title: 'should prevent javascript URLs in pages router Link as prop',
      path: '/pages/link-as',
      trigger: 'a',
      safePath: '/pages/safe',
      redbox: `"Next.js has blocked a javascript: URL as a security precaution."`,
    },
    {
      title: 'should prevent javascript URLs in pages router router.push',
      path: '/pages/router-push',
      trigger: 'button',
      safePath: '/pages/safe',
      redbox: `"Next.js has blocked a javascript: URL as a security precaution."`,
    },
    {
      title: 'should prevent javascript URLs in pages router router.replace',
      path: '/pages/router-replace',
      trigger: 'button',
      safePath: '/pages/safe',
      redbox: `"Next.js has blocked a javascript: URL as a security precaution."`,
    },
  ]

  for (const { title, path, trigger, safePath, redbox, skip = false } of cases) {
    test(title, { skip }, async ({ browser }) => {
      const { beforePageLoad, getNavigationRequests } = createNavigationInterceptor()

      await openPage(browser, next, path, { pushErrorAsConsoleLog: true, beforePageLoad })
      const initialUrl = await browser.url()

      await browser.locator(trigger).first().click()

      await expectJavascriptUrlBlocked(browser, initialUrl, getNavigationRequests)

      if (redbox && isNextDev) {
        await overlay(browser).waitForRedbox()
        await expectInlineSnapshot(await overlay(browser).getRedboxDescription(), redbox)
        await browser.keyboard.down('Escape')
        await overlay(browser).waitForNoRedbox()
      }

      // Click the safe page link
      await browser.locator(`a[href="${safePath}"]`).click()

      // Wait for navigation to complete
      await expect
        .poll(() => browser.evaluate(() => window.location.pathname), { timeout: 60_000 })
        .toContain(safePath)

      expect(await browser.url()).toContain(safePath)
    })
  }
})
