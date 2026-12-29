// Ported from test/development/dev-indicator/build-indicator.test.ts
// Sandbox: fresh
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

const installCheckCompilingBesideIssue = (browser: Browser) => {
  return browser.evaluate(`(function() {
    sessionStorage.setItem('showedCompilingBesideIssue', 'false')
    window.checkInterval = setInterval(function() {
      const root = document.querySelector('nextjs-portal').shadowRoot
      const statusElement = root.querySelector('[data-indicator-status]')
      const issuesElement = root.querySelector('[data-issues]')
      const logoButton = root.querySelector('[data-nextjs-dev-tools-button]')
      const badge = root.querySelector('[data-next-badge]')
      const statusDot = root.querySelector('[data-status-dot]')

      // The issue stays where it is, the N stays visible, and the temporary
      // Compiling status is added after it. The collapse control is omitted
      // while the status is showing.
      const isVisible =
        statusElement?.textContent.includes('Compiling') &&
        issuesElement?.textContent.includes('Issue') &&
        logoButton !== null &&
        getComputedStyle(logoButton).display !== 'none' &&
        badge?.getAttribute('data-error') === 'true' &&
        root.querySelector('[data-issues-collapse]') === null &&
        getComputedStyle(statusDot).backgroundColor === 'rgb(245, 166, 35)'
      if (isVisible) {
        sessionStorage.setItem('showedCompilingBesideIssue', 'true')
        clearInterval(window.checkInterval)
      }
    }, 5)
  })()`)
}

const installCheckCompilingKeepsDisabledIssue = (browser: Browser) => {
  return browser.evaluate(`(function() {
    sessionStorage.setItem('keptDisabledIssueWhileCompiling', 'false')
    window.checkInterval = setInterval(function() {
      const root = document.querySelector('nextjs-portal').shadowRoot
      const statusElement = root.querySelector('[data-indicator-status]')
      const issuesElement = root.querySelector('[data-issues]')
      const badge = root.querySelector('[data-next-badge]')
      const status = badge?.getAttribute('data-status')

      const isVisible =
        status &&
        status !== 'none' &&
        statusElement === null &&
        issuesElement?.textContent.includes('Issue') &&
        root.querySelector('[data-issues-collapse] [data-cross]') !== null &&
        badge?.getAttribute('data-error') === 'true'
      if (isVisible) {
        sessionStorage.setItem('keptDisabledIssueWhileCompiling', 'true')
        clearInterval(window.checkInterval)
      }
    }, 5)
  })()`)
}

const waitForIssue = (browser: Browser) =>
  expect
    .poll(
      () =>
        browser.evaluate(`(function() {
        const root = document.querySelector('nextjs-portal').shadowRoot
        return root.querySelector('[data-issues]')?.textContent ?? null
      })()`),
      { timeout: 3000 }
    )
    .toContain('Issue')

test.describe('build indicator with an issue', () => {
  const next = createNextApp({
    source: 'test/development/dev-indicator/build-indicator.test.ts',
    setup: {
      env: {
        __NEXT_DEV_INDICATOR_COOLDOWN_MS: '0',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('shows the compiling status beside an existing issue', async ({ browser }) => {
    await openPage(browser, next, '/app/build-indicator/issue')

    await waitForIssue(browser)
    await installCheckCompilingBesideIssue(browser)
    await browser.locator('#to-enabled-slow').click()

    await expect
      .poll(() => browser.evaluate(`sessionStorage.getItem('showedCompilingBesideIssue')`), {
        timeout: 3000,
      })
      .toBe('true')

    await expect(browser.locator('main > p').first()).toHaveText('Enabled slow page', {
      timeout: 3000,
    })
  })

  test('keeps the disabled issue visible while compiling', async ({ browser }) => {
    await openPage(browser, next, '/app/build-indicator/issue')

    await waitForIssue(browser)
    const devToolsIndicator = browser.locator(
      'nextjs-portal [data-nextjs-dev-tools-button]:visible'
    )
    await devToolsIndicator.waitFor({ timeout: 5000 })
    await devToolsIndicator.click()
    await browser.locator('[data-preferences]').first().click()
    await browser.locator('[data-hide-dev-tools]').first().click()
    await waitForIssue(browser)

    await installCheckCompilingKeepsDisabledIssue(browser)
    await browser.locator('#to-disabled-slow').click()

    await expect
      .poll(() => browser.evaluate(`sessionStorage.getItem('keptDisabledIssueWhileCompiling')`), {
        timeout: 3000,
      })
      .toBe('true')

    await expect(browser.locator('main > p').first()).toHaveText('Disabled slow page', {
      timeout: 3000,
    })
  })
})
