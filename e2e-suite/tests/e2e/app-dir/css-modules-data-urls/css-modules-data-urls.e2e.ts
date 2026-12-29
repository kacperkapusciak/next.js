// Ported from test/e2e/app-dir/css-modules-data-urls/css-modules-data-urls.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

// CSS data urls are only support in Turbopack
const skip = process.env.IS_TURBOPACK_TEST ? false : 'CSS data urls are only supported in Turbopack'

test.describe('css-modules-data-urls', { skip }, () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/css-modules-data-urls/css-modules-data-urls.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should apply rsc class name from data url correctly', async ({ browser }) => {
    await openPage(browser, next, '/')

    const client = browser.locator('#client')
    await client.waitFor({ timeout: 5_000 })
    expect((await client.getAttribute('class')) || '').not.toBe('')
  })

  test('should apply rsc styles from data url correctly', async ({ browser }) => {
    await openPage(browser, next, '/')

    await browser.locator('#rsc').waitFor({ timeout: 5_000 })
    expect(
      await browser.evaluate(() => getComputedStyle(document.querySelector('#rsc')!).fontWeight)
    ).toBe('700')
  })

  test('should apply client class name from data url correctly', async ({ browser }) => {
    await openPage(browser, next, '/')

    const client = browser.locator('#client')
    await client.waitFor({ timeout: 5_000 })
    expect((await client.getAttribute('class')) || '').not.toBe('')
  })

  test('should apply client styles from data url correctly', async ({ browser }) => {
    await openPage(browser, next, '/')

    await browser.locator('#client').waitFor({ timeout: 5_000 })
    expect(
      await browser.evaluate(() => getComputedStyle(document.querySelector('#client')!).fontWeight)
    ).toBe('700')
  })
})
