// Ported from test/development/development-hmr-refresh/development-hmr-refresh.test.ts
import { setTimeout as waitFor } from 'node:timers/promises'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('development HMR refresh', () => {
  const next = createNextApp({
    source: 'test/development/development-hmr-refresh/development-hmr-refresh.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // see issue #22099
  test('page should not reload when the file is not changed', async ({ browser }) => {
    await openPage(browser, next, '/with+Special&Chars=')

    await browser.evaluate('window.doesNotReloadCheck = true')

    await waitFor(10_000)

    expect(await browser.evaluate('window.doesNotReloadCheck === true')).toBe(true)
  })
})
