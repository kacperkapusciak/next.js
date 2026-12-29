// Ported from test/production/document-file-dependencies/document-file-dependencies.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../support/gate.ts'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

async function colors(browser: Browser, id: string) {
  await browser.locator(`#${id}`).waitFor({ timeout: 5_000 })
  return browser.evaluate((id: string) => {
    const computed = getComputedStyle(document.getElementById(id) as HTMLElement)
    return {
      color: computed.color,
      backgroundColor: computed.backgroundColor,
    }
  }, id)
}

test.describe('File Dependencies', () => {
  // TODO(deploy-test-completion): Re-enable this suite in deploy mode.
  // No deploy-specific incompatibility is documented.
  test.describe('production mode', { skip: forceGate('!deploy') }, () => {
    const next = createNextApp({
      source: 'test/production/document-file-dependencies/document-file-dependencies.test.ts',
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should apply styles defined in global and module css files in a standard page.', async ({
      browser,
    }) => {
      await openPage(browser, next, '/')

      expect(await colors(browser, 'index')).toEqual({
        color: 'rgb(0, 0, 255)',
        backgroundColor: 'rgb(200, 200, 200)',
      })
    })

    test('should apply styles defined in global and module css files in 404 page', async ({
      browser,
    }) => {
      await openPage(browser, next, '/__not_found__')

      expect(await colors(browser, 'notFound')).toEqual({
        color: 'rgb(0, 255, 0)',
        backgroundColor: 'rgb(200, 200, 200)',
      })
    })

    test('should apply styles defined in global and module css files in error page', async ({
      browser,
    }) => {
      await openPage(browser, next, '/error-trigger')

      expect(await colors(browser, 'error')).toEqual({
        color: 'rgb(255, 0, 0)',
        backgroundColor: 'rgb(200, 200, 200)',
      })
    })
  })
})
