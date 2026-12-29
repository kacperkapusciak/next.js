// Ported from test/production/future/future.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('excludeDefaultMomentLocales', () => {
  const next = createNextApp({
    source: 'test/production/future/future.test.ts',
    setup: {
      dependencies: {
        moment: 'latest',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should load momentjs', async ({ browser }) => {
    await openPage(browser, next, '/')
    await expect(browser.locator('h1').first()).toHaveText(/current time/i)
    const locales = await browser.evaluate<string[]>('moment.locales()')
    expect(locales).toEqual(['en'])
    expect(locales.length).toBe(1)
  })
})
