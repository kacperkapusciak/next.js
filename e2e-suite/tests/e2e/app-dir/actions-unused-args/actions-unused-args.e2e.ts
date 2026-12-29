// Ported from test/e2e/app-dir/actions-unused-args/actions-unused-args.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

// No access to runtime logs when deployed.
test.describe('actions-unused-args', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/actions-unused-args/actions-unused-args.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should not call server actions with unused arguments', async ({ browser }) => {
    await openPage(browser, next, '/')
    const cliOutputLength = (await next.get<string>('cliOutput')).length
    await browser.locator('#action-button').click()

    // We expect only 1 argument because the click event from the onClick
    // handler should be omitted as an unused argument.
    await expect
      .poll(
        async () =>
          (await next.get<string>('cliOutput'))
            .slice(cliOutputLength)
            .split('\n')
            .find((line) => line.includes('Action called')),
        { timeout: 3_000 }
      )
      .toBe('Action called with value: 42 (total args: 1)')
  })
})
