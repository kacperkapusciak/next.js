// Ported from test/e2e/with-router/index.test.ts
// Sandbox: webpack
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev, isTurbopack } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { overlay } from '../../../support/overlay.ts'

test.describe('withRouter', () => {
  const next = createNextApp({ source: 'test/e2e/with-router/index.test.ts' })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.describe(
    'production mode',
    { skip: isTurbopack && isNextDev && 'the source skips Turbopack in dev' },
    () => {
      for (const [title, selector] of [
        ['withRouter', '.active'],
        ['top level Router', '.active-top-level-router'],
        ['top level Router deprecated behavior', '.active-top-level-router-deprecated-behavior'],
      ]) {
        test(`allows observation of navigation events using ${title}`, async ({ browser }) => {
          await openPage(browser, next, '/a')
          await browser.locator('#page-a').waitFor({ timeout: 10_000 })

          const activePage = browser.locator(selector).first()
          await activePage.waitFor({ timeout: 5_000 })
          await expect(activePage).toHaveText('Foo')

          await browser.locator('button').first().click({ timeout: 5_000 })
          await browser.locator('#page-b').waitFor({ timeout: 10_000 })

          await activePage.waitFor({ timeout: 5_000 })
          await expect(activePage).toHaveText('Bar')
        })
      }
    }
  )

  if (isNextDev) {
    test.describe('SSR', () => {
      test('should show an error when trying to use router methods during SSR', async ({
        browser,
      }) => {
        await openPage(browser, next, '/router-method-ssr')
        await overlay(browser).waitForRedbox()
        expect(await overlay(browser).getRedboxHeader()).toContain(
          `No router instance found. you should only use "next/router" inside the client side of your app. https://`
        )
      })
    })
  }
})
