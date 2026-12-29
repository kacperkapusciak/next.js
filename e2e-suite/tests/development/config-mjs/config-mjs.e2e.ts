// Ported from test/development/config-mjs/config-mjs.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('Configuration with next.config.mjs', () => {
  const next = createNextApp({ source: 'test/development/config-mjs/config-mjs.test.ts' })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should disable X-Powered-By header support', async () => {
    const res = await fetch(next.url + '/')
    expect(res.headers.get('X-Powered-By')).not.toBe('Next.js')
  })

  test('correctly imports a package that defines `module` but no `main` in package.json', async () => {
    const $ = cheerio.load(await (await fetch(next.url + '/module-only-content')).text())
    expect($('#messageInAPackage').text()).toBe('OK')
  })

  test('should have env variables available on the client', async ({ browser }) => {
    await openPage(browser, next, '/next-config')
    await expect(browser.locator('#env')).toHaveText('hello')
  })
})
