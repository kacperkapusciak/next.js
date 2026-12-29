// Ported from test/e2e/app-dir/not-found/group-route-root-not-found/index.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'

test.describe('app dir - group routes with root not-found', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/not-found/group-route-root-not-found/index.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should render default 404 with root layout for non-existent page', async ({ browser }) => {
    await openPage(browser, next, '/non-existent')
    await expect(browser.locator('p').first()).toHaveText('Not found placeholder')
    await expect(browser.locator('h1').first()).toHaveText('Root layout')
  })

  test('should render root not found for group routes if hit 404', async ({ browser }) => {
    await openPage(browser, next, '/group-dynamic/123')
    await expect(browser.locator('p').first()).toHaveText('group-dynamic [id]')

    await browser.goto(next.url + '/group-dynamic/404')
    await expect(browser.locator('p').first()).toHaveText('Not found placeholder')
    await expect(browser.locator('h1').first()).toHaveText('Root layout')
  })
})
