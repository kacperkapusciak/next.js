// Ported from test/development/empty-object-getInitialProps/empty-object-getInitialProps.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('empty-object-getInitialProps', () => {
  const next = createNextApp({
    source: 'test/development/empty-object-getInitialProps/empty-object-getInitialProps.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should show empty object warning on SSR', async () => {
    await (await fetch(next.url + '/')).text()
    await expect
      .poll(() => next.get<string>('cliOutput'), { timeout: 3_000 })
      .toMatch(/returned an empty object from `getInitialProps`/)
  })

  test('should not show empty object warning for page without `getInitialProps`', async () => {
    const outputIndex = (await next.get<string>('cliOutput')).length
    await (await fetch(next.url + '/static')).text()
    await expect
      .poll(async () => (await next.get<string>('cliOutput')).slice(outputIndex), {
        timeout: 3_000,
      })
      .not.toMatch(/returned an empty object from `getInitialProps`/)
  })

  test('should show empty object warning during client transition', async ({ browser }) => {
    await openPage(browser, next, '/static')
    await browser.evaluate(`(function() {
      window.gotWarn = false
      const origWarn = console.warn
      window.console.warn = function () {
        if (arguments[0].match(/returned an empty object from \`getInitialProps\`/)) {
          window.gotWarn = true
        }
        origWarn.apply(this, arguments)
      }
      window.next.router.replace('/another')
    })()`)
    await expect.poll(() => browser.evaluate(`window.gotWarn`), { timeout: 3_000 }).toBe(true)
  })
})
