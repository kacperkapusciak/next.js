// Ported from test/e2e/app-dir/next-after-app-static/generate-static-params-error/index.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'
import { overlay } from '../../../../../support/overlay.ts'

test.describe('after() in generateStaticParams - thrown errors', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/next-after-app-static/generate-static-params-error/index.test.ts',
    setup: { skipStart: true },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (isNextDev) {
    test('shows the error overlay if an error is thrown inside after', async ({ browser }) => {
      await next.call('start')
      await openPage(browser, next, '/callback/1')
      await overlay(browser).waitForRedbox()
      const route = '/callback/[myParam]'
      expect(await overlay(browser).getRedboxDescription()).toContain(
        `My cool error thrown inside after on route "${route}"`
      )
    })
  } else {
    test('fails the build if an error is thrown inside after', async () => {
      const error = await next.call('start').then(
        () => undefined,
        (reason: Error) => reason
      )
      expect(error).toBeDefined()

      const route = '/callback/[myParam]'
      const cliOutput = await next.get<string>('cliOutput')
      expect(cliOutput).toContain(`Failed to collect page data for ${route}`)
      expect(cliOutput).toContain(`My cool error thrown inside after on route "${route}"`)
    })
  }
})
