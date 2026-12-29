// Ported from test/e2e/app-dir/global-error/catch-all/index.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'
import { expectInlineSnapshot } from '../../../../../support/overlay.ts'

test.describe('app dir - global error - with catch-all route', () => {
  const next = createNextApp({ source: 'test/e2e/app-dir/global-error/catch-all/index.test.ts' })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should render catch-all route correctly', async () => {
    expect(await (await fetch(next.url + '/en/foo')).text()).toContain('catch-all page')
  })

  test('should render 404 page correctly', async () => {
    expect(await (await fetch(next.url + '/en')).text()).toContain('This page could not be found.')
  })

  test('should render global error correctly', async ({ browser }) => {
    await openPage(browser, next, '/en/error')

    const text = await browser.locator('#global-error').first().textContent()
    await expectInlineSnapshot(text, `"global-error"`)
  })
})
