// Ported from test/e2e/app-dir/actions/app-action-progressive-enhancement.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectText } from './app-action.util.ts'

test.describe('app-dir action progressive enhancement', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/actions/app-action-progressive-enhancement.test.ts',
    setup: {
      dependencies: {
        nanoid: '4.0.1',
        'server-only': 'latest',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should support formData and redirect without JS', async ({ browser }) => {
    let responseCode: number | undefined
    await openPage(browser, next, '/server', {
      disableJavaScript: true,
      beforePageLoad(page) {
        page.on('response', (response) => {
          const url = new URL(response.url())
          const status = response.status()
          if (url.pathname.includes('/server')) {
            responseCode = status
          }
        })
      },
    })

    await browser.locator('#name').pressSequentially('test')
    await browser.locator('#submit').click()

    await expect
      .poll(() => browser.url(), { timeout: 3_000 })
      .toBe(`${next.url}/header?name=test&hidden-info=hi`)

    expect(responseCode).toBe(303)
  })

  test('should support actions from client without JS', async ({ browser }) => {
    await openPage(browser, next, '/server', {
      disableJavaScript: true,
    })

    await browser.locator('#client-name').pressSequentially('test')
    await browser.locator('#there').click()

    await expect
      .poll(() => browser.url(), { timeout: 3_000 })
      .toBe(`${next.url}/header?name=test&hidden-info=hi`)
  })

  test.each(['edge', 'node'])(
    'should support headers and cookies without JS (runtime: %s)',
    async (runtime, { browser }) => {
      await openPage(browser, next, `/header/${runtime}/form`, {
        disableJavaScript: true,
      })

      await browser.locator('#get-referer').click()

      await expectText(browser, '#referer', `${next.url}/header/${runtime}/form`)

      await browser.locator('#set-cookie').click()

      await expectText(browser, '#referer', '<null>')

      await browser.locator('#get-cookie').click()

      await expectText(browser, '#cookie', '42')
    }
  )
})
