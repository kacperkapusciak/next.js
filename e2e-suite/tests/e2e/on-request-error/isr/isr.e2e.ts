// Ported from test/e2e/on-request-error/isr/isr.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { retry } from '../../element-reads.util.ts'
import { getOutputLogJson } from '../output-log.util.ts'

const outputLogPath = 'output-log.json'

// TODO(deploy-test-completion): Re-enable this suite in deploy mode.
// It likely expects a local build failure instead of a successful deployment.
test.describe('on-request-error - isr', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({
    source: 'test/e2e/on-request-error/isr/isr.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (isNextDev) {
    test('should skip in development mode', () => {
      // This ISR test is only applicable for production mode
    })
    return
  }

  async function matchRevalidateReason(errorMessage: string, revalidateReason: string) {
    await retry(async () => {
      const json = await getOutputLogJson(next, outputLogPath)
      expect(json[errorMessage]).toMatchObject({
        context: {
          revalidateReason,
        },
      })
    })
  }

  test.describe('app router ISR', () => {
    test('should capture correct reason for stale errored page', async () => {
      await fetch(next.url + '/app/stale')
      await retry(async () => {
        await fetch(next.url + '/app/stale')
        const json = await getOutputLogJson(next, outputLogPath)
        expect(json['app:stale']).toMatchObject({
          context: {
            revalidateReason: 'stale',
          },
        })
      }, 10_000)
    })

    test('should capture correct reason for on-demand revalidated page', async () => {
      await fetch(next.url + '/api/revalidate-path?path=/app/on-demand')

      await matchRevalidateReason('app:on-demand', 'on-demand')
    })

    test('should capture correct reason for build errored route', async () => {
      await fetch(next.url + '/app/route/stale')
      await retry(async () => {
        await fetch(next.url + '/app/route/stale')
        const json = await getOutputLogJson(next, outputLogPath)
        expect(json['app:route:stale']).toMatchObject({
          context: {
            revalidateReason: 'stale',
          },
        })
      }, 10_000)
    })

    test('should capture correct reason for on-demand revalidated route', async () => {
      await fetch(next.url + '/api/revalidate-path?path=/app/route/on-demand')

      await matchRevalidateReason('app:route:on-demand', 'on-demand')
    })

    test('should capture revalidate from server action', async ({ browser }) => {
      await openPage(browser, next, '/app/self-revalidate')
      await browser.locator('button').first().click()

      // The source wraps these in another `retry`, whose 3 s the inner one uses up.
      await fetch(next.url + '/app/self-revalidate')
      await matchRevalidateReason('app:self-revalidate', 'stale')
    })
  })

  test.describe('pages router ISR', () => {
    test('should capture correct reason for stale errored page', async () => {
      await fetch(next.url + '/pages/stale')
      await retry(async () => {
        await fetch(next.url + '/pages/stale')
        const json = await getOutputLogJson(next, outputLogPath)
        expect(json['pages:stale']).toMatchObject({
          context: {
            revalidateReason: 'stale',
          },
        })
      }, 10_000)
    })

    test('should capture correct reason for on-demand revalidated page', async () => {
      await fetch(next.url + '/api/revalidate-path?path=/pages/on-demand')
      await matchRevalidateReason('pages:on-demand', 'on-demand')
    })
  })
})
