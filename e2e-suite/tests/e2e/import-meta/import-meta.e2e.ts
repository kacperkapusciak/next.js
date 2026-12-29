// Ported from test/e2e/import-meta/import-meta.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('import-meta', () => {
  const next = createNextApp({ source: 'test/e2e/import-meta/import-meta.test.ts' })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.describe('import.meta.url', () => {
    test('should work on the server', async () => {
      const $ = cheerio.load(await (await fetch(next.url + '/')).text())
      const testData = $('#test-data').text()
      const data = JSON.parse(testData)

      expect(data.url).toMatch(/^file:\/\/\//)
      expect(data.url).toMatch(/\/pages\/index\.tsx$/)
    })

    test('should work in browser', async ({ browser }) => {
      await openPage(browser, next, '/')
      const testData = await browser.locator('#test-data').textContent()
      const data = JSON.parse(testData!)

      if (next.isTurbopack) {
        expect(data.url).toBe('file:///ROOT/pages/index.tsx')
      } else {
        expect(data.url).toMatch(/^file:\/\/\//)
        expect(data.url).toMatch(/\/pages\/index\.tsx$/)
      }
    })
  })
})
