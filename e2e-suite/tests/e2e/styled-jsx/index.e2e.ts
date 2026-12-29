// Ported from test/e2e/styled-jsx/index.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

const readButtonColor = (browser: Browser) =>
  browser.evaluate<string>(`getComputedStyle(document.querySelector('button')).color`)

test.describe('styled-jsx', () => {
  const next = createNextApp({
    source: 'test/e2e/styled-jsx/index.test.ts',
    setup: {
      dependencies: {
        'styled-jsx': '5.0.0', // styled-jsx on user side
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should contain styled-jsx styles during SSR', async () => {
    const html = await (await fetch(next.url + '/')).text()
    expect(html).toMatch(/color:.*?red/)
    expect(html).toMatch(/color:.*?cyan/)
  })

  test('should render styles during CSR', async ({ browser }) => {
    await openPage(browser, next, '/')

    await expect.poll(() => readButtonColor(browser)).toMatch('0, 255, 255')
  })

  test('should render styles inside TypeScript', async ({ browser }) => {
    await openPage(browser, next, '/typescript')

    await expect.poll(() => readButtonColor(browser)).toMatch('255, 0, 0')
  })
})
