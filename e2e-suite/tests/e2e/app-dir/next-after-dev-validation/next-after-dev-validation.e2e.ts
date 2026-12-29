// Ported from test/e2e/app-dir/next-after-dev-validation/next-after-dev-validation.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPageWithResponse } from '../../../../support/open.ts'
import { loadRepoHelper, overlay } from '../../../../support/overlay.ts'

const { waitForValidation } = await loadRepoHelper<
  typeof import('../../../../../test/lib/e2e-utils/instant-validation.ts')
>('test/lib/e2e-utils/instant-validation.ts')

const CALLBACK_LOG = '[next-after-dev-validation] after callback ran'

// Count whole log lines only: a code frame in an error message may quote the
// `console.log` source line.
function countCallbackRuns(output: string): number {
  return output.split('\n').filter((line) => line.trim() === CALLBACK_LOG).length
}

// Only `next dev` rerenders the page for background validation.
test.describe('after() in validation renders', { skip: forceGate('dev') }, () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/next-after-dev-validation/next-after-dev-validation.test.ts',
    setup: { env: { NEXT_TEST_LOG_VALIDATION: '1' } },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('does not run callbacks scheduled by the validation render', async ({ browser }) => {
    for (let i = 0; i < 2; i++) {
      const outputIndex = (await next.get<string>('cliOutput')).length
      const getOutput = () => next.cliOutput.slice(outputIndex)

      const response = await openPageWithResponse(browser, next, '/')
      expect(response.status()).toBe(200)
      await expect(browser.locator('p#content')).toHaveText('Fallback rendered.')

      await waitForValidation('/', getOutput)
      await overlay(browser).waitForNoErrorToast({ waitInMs: 500 })
      await overlay(browser).waitForNoRedbox({ waitInMs: 0 })

      await expect.poll(() => countCallbackRuns(getOutput()), { timeout: 3000 }).toBe(1)
    }
  })
})
