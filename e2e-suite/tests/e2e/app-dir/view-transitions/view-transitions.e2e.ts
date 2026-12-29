// Ported from test/e2e/app-dir/view-transitions/view-transitions.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../../support/open.ts'

async function assertNoConsoleErrors(browser: Browser) {
  const logs = await browserLogs(browser)
  const warningsAndErrors = logs.filter((log) => {
    return log.source === 'warning' || log.source === 'error'
  })

  expect(warningsAndErrors).toEqual([])
}

test.describe('view-transitions', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/view-transitions/view-transitions.test.ts',
    setup: {
      files: fileRef('fixtures/default'),
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('smoketest', async ({ browser }) => {
    await openPage(browser, next, '/basic', { recordLogs: true })

    await assertNoConsoleErrors(browser)
  })

  test('transitionTypes smoketest', async ({ browser }) => {
    await openPage(browser, next, '/transition-types', { recordLogs: true })

    await assertNoConsoleErrors(browser)

    // Click the link to navigate to page two
    // The first link causes a sliding transition
    // The second link causes a default transition (cross-fade)
    await browser.locator('a[href="/transition-types/page-two"]').first().click()

    await assertNoConsoleErrors(browser)
  })
})
