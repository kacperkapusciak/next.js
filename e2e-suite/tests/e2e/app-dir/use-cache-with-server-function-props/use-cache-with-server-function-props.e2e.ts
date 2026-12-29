// Ported from test/e2e/app-dir/use-cache-with-server-function-props/use-cache-with-server-function-props.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

const isoDateRegExp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/
const randomRegExp = /^\d+\.\d+$/

test.describe('use-cache-with-server-function-props', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/use-cache-with-server-function-props/use-cache-with-server-function-props.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should be able to use inline server actions as props', async ({ browser }) => {
    await openPage(browser, next, '/server-action')

    await browser.locator('#submit-button-hi').click()
    await expect(browser.locator('#hi')).toContainText('Hi, World!', { timeout: 3000 })

    await browser.locator('#submit-button-hello').click()
    await expect(browser.locator('#hello')).toContainText('Hello, World!', { timeout: 3000 })
  })

  test('should be able to use nested cache functions as props', async ({ browser }) => {
    await openPage(browser, next, '/nested-cache')

    await browser.locator('#submit-button-date').click()
    await expect(browser.locator('#date')).toHaveText(isoDateRegExp, { timeout: 3000 })

    await browser.locator('#submit-button-random').click()
    await expect(browser.locator('#random')).toHaveText(randomRegExp, { timeout: 3000 })
  })
})
