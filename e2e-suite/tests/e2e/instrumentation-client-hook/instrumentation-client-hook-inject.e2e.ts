// Ported from test/e2e/instrumentation-client-hook/instrumentation-client-hook-inject.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../support/open.ts'
import { filterNavigationStartLogs } from './instrumentation-client-hook.util.ts'

test.describe('Instrumentation Client Hook', () => {
  for (const { name, packageJson } of [
    {
      name: 'default',
      packageJson: {},
    },
    {
      name: 'with type:module',
      packageJson: { type: 'module' },
    },
  ]) {
    test.describe(`instrumentationClientInject ${name}`, () => {
      const next = createNextApp({
        source: 'test/e2e/instrumentation-client-hook/instrumentation-client-hook-inject.test.ts',
        setup: {
          files: fileRef('inject'),
          packageJson,
        },
      })
      test.beforeAll(() => next.start())
      test.afterAll(() => next.stop())

      test('runs each injected module before the user instrumentation-client and before hydration, in array order', async ({
        browser,
      }) => {
        await openPage(browser, next, '/')

        const order = await browser.evaluate(`window.__INJECT_ORDER`)
        expect(order).toEqual(['side-effect', 'late-hook', 'a', 'b', 'user'])

        const moduleA = await browser.evaluate<number>(`window.__INJECT_A_EXECUTED_AT`)
        const moduleB = await browser.evaluate<number>(`window.__INJECT_B_EXECUTED_AT`)
        const userTime = await browser.evaluate<number>(
          `window.__INSTRUMENTATION_CLIENT_EXECUTED_AT`
        )
        const hydrationTime = await browser.evaluate<number>(`window.__NEXT_HYDRATED_AT`)

        expect(moduleA).toBeDefined()
        expect(moduleB).toBeDefined()
        expect(userTime).toBeDefined()
        expect(hydrationTime).toBeDefined()

        expect(moduleA).toBeLessThanOrEqual(moduleB)
        expect(moduleB).toBeLessThanOrEqual(userTime)
        expect(userTime).toBeLessThan(hydrationTime)
      })

      test('surfaces onRouterTransitionStart from every injected module', async ({ browser }) => {
        await openPage(browser, next, '/', { recordLogs: true })
        await browser.evaluate(`window.__INSTALL_LATE_INSTRUMENTATION_HOOK()`)

        const linkToSomePage = browser.locator('a[href="/some-page"]').first()
        await linkToSomePage.click()
        await browser.locator('#some-page').waitFor({ timeout: 5_000 })

        const linkToHome = browser.locator('a[href="/"]').first()
        await linkToHome.click()
        await browser.locator('#home').waitFor({ timeout: 5_000 })

        expect(filterNavigationStartLogs(await browserLogs(browser))).toEqual([
          '[Router Transition Start] [push] /some-page late-hook',
          '[Router Transition Start] [push] /some-page a',
          '[Router Transition Start] [push] /some-page b',
          '[Router Transition Start] [push] /some-page user',
          '[Router Transition Start] [push] / late-hook',
          '[Router Transition Start] [push] / a',
          '[Router Transition Start] [push] / b',
          '[Router Transition Start] [push] / user',
        ])
      })

      test('isolates hook errors between injected modules', async ({ browser }) => {
        await openPage(browser, next, '/', { recordLogs: true })

        await browser.evaluate(`window.__INSTALL_LATE_INSTRUMENTATION_HOOK()`)
        await browser.evaluate(`window.__THROW_INJECT_A = true`)
        await browser.locator('a[href="/some-page"]').first().click()
        await browser.locator('#some-page').waitFor({ timeout: 5_000 })

        const logs = await browserLogs(browser)
        expect(filterNavigationStartLogs(logs)).toEqual([
          '[Router Transition Start] [push] /some-page late-hook',
          '[Router Transition Start] [push] /some-page a',
          '[Router Transition Start] [push] /some-page b',
          '[Router Transition Start] [push] /some-page user',
        ])
        expect(
          logs.filter((log) =>
            log.message.includes('An instrumentation-client router transition hook failed')
          )
        ).toHaveLength(1)
      })
    })
  }
})
