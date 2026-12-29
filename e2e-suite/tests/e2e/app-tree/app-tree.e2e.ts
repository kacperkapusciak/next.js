// Ported from test/e2e/app-tree/app-tree.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('AppTree', () => {
  const next = createNextApp({
    source: 'test/e2e/app-tree/app-tree.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const render = async (path: string) => (await fetch(next.url + path)).text()

  test('should provide router context in AppTree on SSR', async () => {
    let html = await render('/')
    expect(html).toMatch(/page:.*?\//)

    html = await render('/another')
    expect(html).toMatch(/page:.*?\/another/)
  })

  test('should provide router context in AppTree on CSR', async ({ browser }) => {
    const getHtml = () => browser.evaluate(() => document.documentElement.innerHTML)

    await openPage(browser, next, '/')
    expect(await getHtml()).toMatch(/page:.*?\//)

    await browser.locator('#another').click()
    await expect.poll(getHtml, { timeout: 3_000 }).toMatch(/page:.*?\//)

    await browser.locator('#home').click()
    await expect.poll(getHtml, { timeout: 3_000 }).toMatch(/page:.*?\/another/)
  })

  test('should pass AppTree to NextPageContext', async () => {
    const html = await render('/hello')
    expect(html).toMatch(/saved:.*?Hello world/)
  })
})
