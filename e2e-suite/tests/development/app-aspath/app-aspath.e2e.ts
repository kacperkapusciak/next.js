// Ported from test/development/app-aspath/app-aspath.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('App asPath', () => {
  const next = createNextApp({ source: 'test/development/app-aspath/app-aspath.test.ts' })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should not have any changes in asPath after a bundle rebuild', async ({ browser }) => {
    await openPage(browser, next, '/')

    await expect(browser.locator('body')).toHaveText(
      '{ "url": { "query": {}, "pathname": "/", "asPath": "/" } }'
    )

    const originalContent = await next.call<string>('readFile', 'pages/_app.js')
    const editedContent = originalContent.replace('find this', 'replace with this')

    await next.patchFile('pages/_app.js', editedContent)

    await expect(browser.locator('body')).toHaveText(
      '{ "url": { "query": {}, "pathname": "/", "asPath": "/" } }',
      { timeout: 3000 }
    )
  })
})
