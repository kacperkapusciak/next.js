// Ported from test/e2e/app-dir/webpack-loader-conditions/webpack-loader-conditions.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

// Specifically tests turbopack.rules.*.foreign config
test.describe(
  'webpack-loader-conditions',
  { skip: process.env.IS_TURBOPACK_TEST ? false : 'Turbopack only' },
  () => {
    const next = createNextApp({
      source: 'test/e2e/app-dir/webpack-loader-conditions/webpack-loader-conditions.test.ts',
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should render correctly on server site', async () => {
      const res = await fetch(next.url + '/')
      const html = (await res.text()).replaceAll(/<!-- -->/g, '')
      expect(html).toContain(`server: {&quot;default&quot;:true}`)
      expect(html).toContain(`client: {&quot;default&quot;:true}`)
      expect(html).toContain(`foreignClient: {}`)
    })

    test('should render correctly on client side', async ({ browser }) => {
      await openPage(browser, next, '/')
      const body = browser.locator('body')
      await expect(body).toContainText(`server: ${JSON.stringify({ default: true })}`)
      await expect(body).toContainText(`client: ${JSON.stringify({ browser: true })}`)
      await expect(body).toContainText(
        `foreignClient: ${JSON.stringify({ browser: true, foreign: true })}`
      )
    })
  }
)
