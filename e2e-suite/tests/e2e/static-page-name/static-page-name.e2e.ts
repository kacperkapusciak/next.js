// Ported from test/e2e/static-page-name/static-page-name.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('Static Page Name', () => {
  const next = createNextApp({
    source: 'test/e2e/static-page-name/static-page-name.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should render the page via SSR correctly', async () => {
    const html = await (await fetch(next.url + '/static')).text()
    expect(html).toMatch(/hello from static page/)
  })

  test('should navigate to static page name correctly', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.locator('#to-static').click()
    await browser.locator('#static').waitFor({ timeout: 10_000 })
    const html = await browser.evaluate<string>('document.documentElement.innerHTML')
    expect(html).toMatch(/hello from static page/)
  })
})
