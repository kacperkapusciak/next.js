// Ported from test/production/polyfills/polyfills.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('Polyfills', () => {
  const next = createNextApp({
    source: 'test/production/polyfills/polyfills.test.ts',
    setup: {
      dependencies: {
        unfetch: '4.2.0',
        'isomorphic-unfetch': '3.0.0',
        'whatwg-fetch': '3.0.0',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should alias fetch', async ({ browser }) => {
    await openPage(browser, next, '/fetch')
    await expect(browser.locator('#test-status')).toHaveText('pass')
  })

  test('should allow using process.env when there is an element with `id` of `process`', async ({
    browser,
  }) => {
    await openPage(browser, next, '/process')
    await expect(browser.locator('#process')).toHaveText('Hello, stranger')
  })

  test('should contain generated page count in output', async () => {
    const output = await next.get<string>('cliOutput')
    expect(output).toMatch(/Generating static pages.*\(0\/5\)/g)
    expect(output).toMatch(/Generating static pages.*\(5\/5\)/g)
    expect(output.match(/Generating static pages/g)!.length).toBe(5)
  })
})
