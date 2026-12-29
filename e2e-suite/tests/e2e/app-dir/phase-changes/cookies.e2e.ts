// Ported from test/e2e/app-dir/phase-changes/cookies.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'

test.describe('setting cookies', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/phase-changes/cookies.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  let currentCliOutputIndex = 0
  test.beforeEach(async () => {
    await resetCliOutput()
  })

  const getCliOutput = async () => {
    const cliOutput = await next.get<string>('cliOutput')
    if (cliOutput.length < currentCliOutputIndex) {
      // cliOutput shrank since we started the test, so something (like a `sandbox`) reset the logs
      currentCliOutputIndex = 0
    }
    return cliOutput.slice(currentCliOutputIndex)
  }

  const resetCliOutput = async () => {
    currentCliOutputIndex = (await next.get<string>('cliOutput')).length
  }

  const documentCookie = (browser: Browser) => browser.evaluate(() => document.cookie)

  const EXPECTED_ERROR = /Cookies can only be modified in a Server Action or Route Handler\./

  const EXPECTED_ERROR_IN_AFTER =
    /An error occurred in a function passed to `after\(\)`: .+?: Cookies can only be modified in a Server Action or Route Handler\./

  test.describe('stops cookie mutations when changing phases', () => {
    test('from an action to a page render', async ({ browser }) => {
      const path = '/cookies/action-to-render'
      await openPage(browser, next, path)

      const timestamp = browser.locator('#timestamp')
      const timestamp1 = await timestamp.textContent()
      // .set() should throw during render
      await expect(browser.locator('#canSetCookies')).toHaveText('false')
      if (!isNextDeploy) {
        expect(await getCliOutput()).toMatch(EXPECTED_ERROR)
      }
      // no cookie should be set
      expect(await documentCookie(browser)).not.toContain('illegalCookie')

      await resetCliOutput()
      // trigger an action
      await browser.locator('[type="submit"]').first().click()
      // wait for page to update as a result
      await expect.poll(() => timestamp.textContent(), { timeout: 3_000 }).not.toBe(timestamp1)

      // .set() should throw during render
      await expect(browser.locator('#canSetCookies')).toHaveText('false')
      if (!isNextDeploy) {
        expect(await getCliOutput()).toMatch(EXPECTED_ERROR)
      }

      // no cookie should be set
      expect(await documentCookie(browser)).not.toContain('illegalCookie')
    })

    // these tests inspect CLI logs to see what happened in after,
    // so they won't work in deploy mode
    test(
      'from an action to after via closure',
      { skip: forceGate('!deploy') },
      async ({ browser }) => {
        const path = '/cookies/action-to-after/via-closure'
        await openPage(browser, next, path)

        // trigger an action
        await browser.locator('[type="submit"]').first().click()
        // the .set() in after should error
        await expect.poll(getCliOutput, { timeout: 3_000 }).toMatch(EXPECTED_ERROR_IN_AFTER)

        // no cookie should be set
        expect(await documentCookie(browser)).not.toContain('illegalCookie')
      }
    )

    test(
      'from a route handler to after via closure',
      { skip: forceGate('!deploy') },
      async () => {
        const path = '/cookies/route-handler-to-after/via-closure'
        const response = await fetch(next.url + path, { method: 'POST' })
        await response.text()
        expect(response.status).toBe(200)

        // no cookie should be set
        expect(response.headers.get('set-cookie')).toBe(null)

        // the .set() in after should error
        await expect.poll(getCliOutput, { timeout: 3_000 }).toMatch(EXPECTED_ERROR_IN_AFTER)
      }
    )

    test('from middleware to after via closure', { skip: forceGate('!deploy') }, async () => {
      const path = '/cookies/middleware-to-after/via-closure'
      const response = await fetch(next.url + path)
      await response.text()
      expect(response.status).toBe(200)

      // no cookie should be set
      expect(response.headers.get('set-cookie')).toBe(null)

      // the .set() in after should error
      await expect.poll(getCliOutput, { timeout: 3_000 }).toMatch(EXPECTED_ERROR_IN_AFTER)
    })
  })
})
