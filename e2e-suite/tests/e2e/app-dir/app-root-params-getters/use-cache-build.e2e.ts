// Ported from test/e2e/app-dir/app-root-params-getters/use-cache-build.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('app-root-param-getters - cache - at build', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/app-root-params-getters/use-cache-build.test.ts',
    setup: { files: fileRef('fixtures/use-cache-build') },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (isNextDev) {
    // we omit these tests in dev because they are duplicates semantically to the runtime fixture tested above
    test('noop in dev', () => {})
  } else {
    test('should allow using root params within a "use cache" at build time', async ({
      browser,
    }) => {
      await openPage(browser, next, '/en/us/use-cache')
      await expect(browser.locator('#param')).toHaveText('en us')

      await browser.goto(next.url + '/es/es/use-cache')
      await expect(browser.locator('#param')).toHaveText('es es')
    })
  }
})
