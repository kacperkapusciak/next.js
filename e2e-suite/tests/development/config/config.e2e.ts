// Ported from test/development/config/config.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('Configuration', () => {
  const next = createNextApp({ source: 'test/development/config/config.test.ts' })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  async function get$(path: string) {
    return cheerio.load(await (await fetch(next.url + path)).text())
  }

  test('should disable X-Powered-By header support', async () => {
    const res = await fetch(next.url + '/')
    const header = res.headers.get('X-Powered-By')
    expect(header).not.toBe('Next.js')
  })

  test('correctly imports a package that defines `module` but no `main` in package.json', async () => {
    const $ = await get$('/module-only-content')
    expect($('#messageInAPackage').text()).toBe('OK')
  })

  test('should have env variables available on the client', async ({ browser }) => {
    await openPage(browser, next, '/next-config')
    await expect(browser.locator('#env')).toHaveText('hello')
  })
})
