// Ported from test/e2e/async-modules/index.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('Async modules', () => {
  const next = createNextApp({
    source: 'test/e2e/async-modules/index.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('ssr async page modules', async () => {
    const $ = cheerio.load(await (await fetch(next.url + '/')).text())
    expect($('#app-value').text()).toBe('hello')
    expect($('#page-value').text()).toBe('42')
  })

  test('csr async page modules', async ({ browser }) => {
    await openPage(browser, next, '/')
    await expect(browser.locator('#app-value')).toHaveText('hello')
    await expect(browser.locator('#page-value')).toHaveText('42')
    await expect(browser.locator('#doc-value')).toHaveText('doc value')
  })

  test('works on async api routes', async () => {
    const res = await fetch(next.url + '/api/hello')
    expect(res.status).toBe(200)
    const result = await res.json()
    expect(result).toHaveProperty('value', 42)
  })

  test('works with getServerSideProps', async ({ browser }) => {
    await openPage(browser, next, '/gssp')
    await expect(browser.locator('#gssp-value')).toHaveText('42')
  })

  test('works with getStaticProps', async ({ browser }) => {
    await openPage(browser, next, '/gsp')
    await expect(browser.locator('#gsp-value')).toHaveText('42')
  })

  test('can render async 404 pages', async ({ browser }) => {
    await openPage(browser, next, '/dhiuhefoiahjeoij')
    await expect(browser.locator('#content-404')).toHaveText("hi y'all")
  })

  test(
    'can render async error page',
    { skip: isNextDev ? 'the source skips this test in dev' : false },
    async ({ browser }) => {
      await openPage(browser, next, '/make-error')
      await expect(browser.locator('#content-error')).toHaveText('hello error')
    }
  )
})
