// Ported from test/e2e/404-page-app/404-page-app.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

const isNextStart = process.env.NEXT_TEST_MODE === 'start'

test.describe('404 Page Support with _app', () => {
  const next = createNextApp({ source: 'test/e2e/404-page-app/404-page-app.test.ts' })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const gip404Err = /`pages\/404` can not have getInitialProps\/getServerSideProps/

  if (isNextStart) {
    test('should build successfully', async () => {
      const cliOutput = await next.get<string>('cliOutput')
      expect(cliOutput).toContain('Compiled successfully')
      expect(cliOutput).not.toMatch(gip404Err)
      expect(cliOutput).not.toContain('Build error occurred')
    })

    test('should not output static 404 if _app has getInitialProps', async ({ browser }) => {
      await openPage(browser, next, '/404')
      const isAutoExported = await browser.evaluate<boolean>('Boolean(__NEXT_DATA__.autoExport)')
      expect(isAutoExported).toBe(false)
    })

    test('specify to use the 404 page still in the routes-manifest', async () => {
      const manifest = await next.call<{ pages404: boolean }>(
        'readJSON',
        '.next/routes-manifest.json'
      )
      expect(manifest.pages404).toBe(true)
    })
  }

  test('should still use 404 page', async () => {
    const $ = cheerio.load(await (await fetch(next.url + '/abc')).text())
    expect($('#404-title').text()).toBe('Hi There')
    const res = await fetch(next.url + '/abc')
    expect(res.status).toBe(404)
  })

  test('should not show pages/404 GIP error', async () => {
    const res = await fetch(next.url + '/abc')
    expect(res.status).toBe(404)
    const $ = cheerio.load(await (await fetch(next.url + '/abc')).text())
    expect($('#404-title').text()).toBe('Hi There')
    const cliOutput = await next.get<string>('cliOutput')
    expect(cliOutput).not.toMatch(gip404Err)
    expect(cliOutput).not.toContain('Build error occurred')
  })
})
