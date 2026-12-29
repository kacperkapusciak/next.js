// Ported from test/production/query-with-encoding/query-with-encoding.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../support/gate.ts'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { innerText } from '../../../support/page.ts'

// `toHaveText` collapses whitespace, which is what these tests are about.
async function queryContent(browser: Browser, timeout: number) {
  await browser.locator('#query-content').waitFor({ timeout })
  return innerText(browser, '#query-content')
}

const rows = [
  { name: 'new line', encoded: '%0A', escaped: '\\n', page: '/newline', link: '#hello-lf' },
  { name: 'trailing space', encoded: '%20', escaped: ' ', page: '/space', link: '#hello-space' },
  { name: 'percent', encoded: '%25', escaped: '%', page: '/percent', link: '#hello-percent' },
  { name: 'plus', encoded: '%2B', escaped: '+', page: '/plus', link: '#hello-plus' },
]

test.describe('Query String with Encoding', () => {
  // TODO(deploy-test-completion): Re-enable this suite in deploy mode.
  // No deploy-specific incompatibility is documented.
  test.describe('production mode', { skip: forceGate('!deploy') }, () => {
    const next = createNextApp({
      source: 'test/production/query-with-encoding/query-with-encoding.test.ts',
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    for (const { name, encoded, escaped, page, link } of rows) {
      test.describe(name, () => {
        test('should have correct query on SSR', async ({ browser }) => {
          await openPage(browser, next, `/?test=abc${encoded}`)
          expect(await queryContent(browser, 5_000)).toBe(`{"test":"abc${escaped}"}`)
        })

        test('should have correct query on Router#push', async ({ browser }) => {
          await openPage(browser, next, '/')
          await expect
            .poll(() => browser.evaluate('!!window.next.router'), { timeout: 60_000 })
            .toBe(true)
          await browser.evaluate(
            `window.next.router.push({pathname:'/',query:{abc:'def${escaped}'}})`
          )
          expect(await queryContent(browser, 10_000)).toBe(`{"abc":"def${escaped}"}`)
        })

        test('should have correct query on simple client-side <Link>', async ({ browser }) => {
          await openPage(browser, next, page)
          await browser.locator(link).click()
          expect(await queryContent(browser, 10_000)).toBe(`{"another":"hello${escaped}"}`)
        })

        test('should have correct query on complex client-side <Link>', async ({ browser }) => {
          await openPage(browser, next, page)
          await browser.locator('#hello-complex').click()
          expect(await queryContent(browser, 10_000)).toBe(`{"complex":"yes${escaped}"}`)
        })
      })
    }
  })
})
