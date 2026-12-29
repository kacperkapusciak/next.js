// Ported from test/e2e/app-dir/root-layout-redirect/root-layout-redirect.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../../support/open.ts'
import { element } from '../element.util.ts'

test.describe('root-layout-redirect', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/root-layout-redirect/root-layout-redirect.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should work using browser', async ({ browser }) => {
    await openPage(browser, next, '/', { recordLogs: true })

    await (await element(browser, '#trigger-redirect')).click()
    await expect(await element(browser, '#result', 10_000)).toHaveText('Result Page')

    const logs = await browserLogs(browser)

    let foundErrors = false

    logs.forEach((log) => {
      if (log.source === 'error') {
        foundErrors = true
      }
    })

    expect(foundErrors).toBe(false)
  })
})
