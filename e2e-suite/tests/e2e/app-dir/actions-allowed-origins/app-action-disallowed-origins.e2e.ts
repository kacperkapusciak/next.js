// Ported from test/e2e/app-dir/actions-allowed-origins/app-action-disallowed-origins.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, fileRef } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('app-dir action disallowed origins', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/actions-allowed-origins/app-action-disallowed-origins.test.ts',
    setup: {
      files: fileRef('unsafe-origins'),
      dependencies: {
        'server-only': 'latest',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // Origin should be localhost
  test('should error if x-forwarded-host does not match the origin', async ({ browser }) => {
    await openPage(browser, next, '/')

    await browser.locator('button').first().click()

    // In prod the message is hidden
    await expect(browser.locator('#res')).toHaveText(
      /Invalid Server Actions request\.|https:\/\/react\.dev\/errors\/441/,
      { timeout: 30_000 }
    )
  })
})
