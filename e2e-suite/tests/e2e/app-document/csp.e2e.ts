// Ported from test/e2e/app-document/csp.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../support/open.ts'

test.describe('Document and App - With CSP enabled', () => {
  const next = createNextApp({ source: 'test/e2e/app-document/csp.test.ts' })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should load inline script by hash', async ({ browser }) => {
    await openPage(browser, next, '/?withCSP=hash', { recordLogs: true })
    const errLog = await browserLogs(browser)
    expect(errLog.filter((e) => e.source === 'security')).toEqual([])
  })

  test('should load inline script by nonce', async ({ browser }) => {
    await openPage(browser, next, '/?withCSP=nonce', { recordLogs: true })
    const errLog = await browserLogs(browser)
    expect(errLog.filter((e) => e.source === 'security')).toEqual([])
  })
})
