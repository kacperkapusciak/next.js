// Ported from test/e2e/app-dir/actions-allowed-origins/app-action-opaque-origin.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, fileRef, isNextDev } from '../../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../../support/open.ts'

const source = 'test/e2e/app-dir/actions-allowed-origins/app-action-opaque-origin.test.ts'

// Preserve the sibling suite's deploy exclusion previously imposed by skipDeployment's it.only.
test.describe('app-dir action allowed from opaque origins', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({
    source,
    setup: {
      files: fileRef('opaque-origin'),
      env: {
        NEXT_TEST_ALLOW_OPAQUE_ORIGIN: '1',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should succeed on submission', async ({ browser }) => {
    await openPage(browser, next, '/sandboxed')

    await browser.locator('input[type="submit"]').click()

    await browser.locator('output').waitFor({ timeout: 5_000 })
    await expect(browser.locator('output')).toHaveText('Action Invoked', { timeout: 3_000 })
  })
})

test.describe(
  'app-dir action disallowed from opaque origins',
  { skip: forceGate('!deploy') },
  () => {
    const next = createNextApp({
      source,
      setup: {
        files: fileRef('opaque-origin'),
        env: {
          NEXT_TEST_ALLOW_OPAQUE_ORIGIN: '',
        },
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should fail on submission', async ({ browser }) => {
      await openPage(browser, next, '/sandboxed', { recordLogs: true })
      const beforeSubmissionLogOffset = (await browserLogs(browser)).length

      await browser.locator('input[type="submit"]').click()

      await expect
        .poll(async () => (await browserLogs(browser)).slice(beforeSubmissionLogOffset), {
          timeout: 3_000,
        })
        .toEqual(
          expect.arrayContaining([
            {
              source: 'error',
              message:
                'Failed to load resource: the server responded with a status of 500 (Internal Server Error)',
            },
          ])
        )
      if (isNextDev) {
        // page is borked at this point. Nothing interesting to assert on.
      } else {
        await expect(browser.locator('body')).toHaveText('Internal Server Error')
      }
    })
  }
)
