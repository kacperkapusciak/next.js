// Ported from test/e2e/rewrites-has-condition/rewrites-has-condition.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('rewrites has condition', () => {
  const next = createNextApp({
    source: 'test/e2e/rewrites-has-condition/rewrites-has-condition.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should navigate to a simple rewrite without error', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.evaluate('window.beforeNav = 1')

    await browser.locator('#to-simple').click()
    await browser.locator('#another').waitFor({ timeout: 10_000 })
    await expect(browser.locator('#pathname')).toHaveText('/another')
    expect(JSON.parse((await browser.locator('#query').textContent()) ?? '')).toEqual({})
    expect(await browser.evaluate('window.beforeNav')).toBe(1)
  })

  test('should navigate to a has rewrite without error', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.evaluate('window.beforeNav = 1')

    await browser.locator('#to-has-rewrite').click()
    await browser.locator('#another').waitFor({ timeout: 10_000 })
    await expect(browser.locator('#pathname')).toHaveText('/another')
    expect(JSON.parse((await browser.locator('#query').textContent()) ?? '')).toEqual({
      hasQuery: 'true',
    })
    expect(await browser.evaluate('window.beforeNav')).toBe(1)
  })
})
