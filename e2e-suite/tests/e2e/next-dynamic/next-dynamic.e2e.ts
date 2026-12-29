// Ported from test/e2e/next-dynamic/next-dynamic.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../support/open.ts'

test.describe('next/dynamic', () => {
  const next = createNextApp({ source: 'test/e2e/next-dynamic/next-dynamic.test.ts' })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should render server value', async () => {
    const html = await (await fetch(next.url + '/')).text()
    expect(html).toMatch(/the-server-value/i)
  })

  test('should render dynamic server rendered values on client mount', async ({ browser }) => {
    await openPage(browser, next, '/', { recordLogs: true })
    // Failure case is 'Index<!-- -->3<!-- --><!-- -->'
    await expect(browser.locator('#first-render')).toHaveText(
      /^Index<!--\/?(\$|\s)-->1(<!--\/?(\$|\s)-->)+2(<!--\/?(\$|\s)-->)+3(<!--\/?(\$|\s)-->)+4(<!--\/?(\$|\s)-->)+4$/
    )
    expect(await browser.evaluate('window.caughtErrors')).toBe('')

    // should not print "invalid-dynamic-suspense" warning in browser's console
    const logs = (await browserLogs(browser)).map((log) => log.message).join('\n')
    expect(logs).not.toContain('https://nextjs.org/docs/messages/invalid-dynamic-suspense')
  })
})
