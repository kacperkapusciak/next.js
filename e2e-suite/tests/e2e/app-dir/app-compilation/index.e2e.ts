// Ported from test/e2e/app-dir/app-compilation/index.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { overlay } from '../../../../support/overlay.ts'

// Deploy mode exclusion: This suite only defines assertions for local dev or start modes.
// This is skipped when deployed because there are no assertions outside of next start/next dev
test.describe('app dir', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({ source: 'test/e2e/app-dir/app-compilation/index.test.ts' })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.describe('Loading', { skip: forceGate('start') }, () => {
    test('should render loading.js in initial html for slow page', async () => {
      const $ = cheerio.load(await (await fetch(next.url + '/page-with-loading')).text())
      expect($('#loading').text()).toBe('Loading...')
    })
  })

  test.describe('HMR', { skip: forceGate('dev') }, () => {
    test('should not cause error when removing loading.js', async ({ browser }) => {
      await openPage(browser, next, '/page-with-loading')

      const headline = browser.locator('h1').first()
      await headline.waitFor({ timeout: 5_000 })
      await expect(headline).toHaveText('hello from slow page', { timeout: 3_000 })

      const cliOutputLength = (await next.get<string>('cliOutput')).length

      await next.call(
        'renameFile',
        'app/page-with-loading/loading.js',
        'app/page-with-loading/_loading.js'
      )

      await expect
        .poll(async () => (await next.get<string>('cliOutput')).slice(cliOutputLength), {
          timeout: 3_000,
        })
        .toContain('GET /page-with-loading 200')

      // It should not have an error
      await overlay(browser).waitForNoRedbox()

      // HMR should still work
      await next.patchFile(
        'app/page-with-loading/page.js',
        (content) => content!.replace('hello from slow page', 'hello from new page'),
        async () => {
          await headline.waitFor({ timeout: 5_000 })
          await expect(headline).toHaveText('hello from new page', { timeout: 3_000 })
        }
      )
    })
  })
})
