// Ported from test/e2e/app-dir/app-root-params-getters/use-cache-private.test.ts
import { setTimeout } from 'node:timers/promises'
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

async function waitForNoRedbox(browser: Browser) {
  // The source helper gives the redbox 5 s to appear.
  await setTimeout(5_000)
  expect(
    await browser
      .locator('nextjs-portal [aria-labelledby="nextjs__container_errors_label"]')
      .isVisible(),
    'no visible Redbox'
  ).toBe(false)
}

test.describe('app-root-param-getters - private cache', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/app-root-params-getters/use-cache-private.test.ts',
    setup: { files: fileRef('fixtures/use-cache-private') },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (isNextDev) {
    test('should allow using root params within a "use cache: private" - dev', async ({
      browser,
    }) => {
      await openPage(browser, next, '/en/us/use-cache-private')

      await waitForNoRedbox(browser)
      await expect(browser.locator('#param')).toHaveText('en us')

      // A different set of root params must produce a separate entry. Since
      // private caches are persisted in dev, this confirms the entry is keyed
      // by root params and isn't reused for a different `[lang]/[locale]`.
      await browser.goto(next.url + '/es/es/use-cache-private')
      await waitForNoRedbox(browser)
      await expect(browser.locator('#param')).toHaveText('es es')
    })
  } else {
    test('should allow using root params within a "use cache: private" - start', async ({
      browser,
    }) => {
      await openPage(browser, next, '/en/us/use-cache-private')
      await expect(browser.locator('#param')).toHaveText('en us')
    })
  }
})
