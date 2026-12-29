// Ported from test/e2e/404-page-router/index.test.ts
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../support/gate.ts'
import { createNextApp, fileRef, isNextDev } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

const sourceDir = path.resolve(import.meta.dirname, '../../../../test/e2e/404-page-router')

const pathnames = {
  '/404': ['/not/a/real/page?with=query', '/not/a/real/page'],
  // Special handling is done for the error cases because these need to be
  // prefixed with the basePath if it's enabled for that test suite. These also
  // should only run when the application is tested in production.
  '/_error': ['/error?with=query', '/error'],
}

const basePath = '/docs'

const table = [
  { basePath: false, i18n: true, middleware: false },
  { basePath: true, i18n: false, middleware: false },
  { basePath: true, i18n: true, middleware: false },
  { basePath: false, i18n: false, middleware: false },

  ...(isNextDev
    ? []
    : [
        // TODO: investigate this failure in development
        { basePath: false, i18n: false, middleware: true },
      ]),
]

const baseNextConfig = `
module.exports = {
  BASE_PATH
  I18N
}
`

const waitForRouter = (browser: Browser) =>
  expect
    .poll(() => browser.evaluate<string>('next.router.isReady ? "yes" : "no"'), {
      timeout: 30_000,
    })
    .toBe('yes')

// TODO(deploy-test-completion): Re-enable this suite in deploy mode.
// It currently avoids creating five deployments rather than documenting an incompatibility.
test.describe('404-page-router', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({
    source: 'test/e2e/404-page-router/index.test.ts',
    setup: {
      files: {
        pages: fileRef('app/pages'),
        components: fileRef('app/components'),
      },
      skipStart: true,
      patchFileDelay: 500,
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  for (const options of table) {
    test.describe(`404-page-router with basePath of ${options.basePath} and i18n of ${options.i18n} and middleware ${options.middleware}`, () => {
      const isDev = isNextDev

      test.beforeAll(async () => {
        // Only add in the middleware if we're testing with middleware enabled.
        if (options.middleware) {
          await next.patchFile(
            'middleware.js',
            await readFile(path.join(sourceDir, 'app', 'middleware.js'), 'utf8')
          )
        }

        const curNextConfig = baseNextConfig
          .replace('BASE_PATH', options.basePath ? "basePath: '/docs'," : '')
          .replace(
            'I18N',
            options.i18n ? "i18n: { defaultLocale: 'en-ca', locales: ['en-ca', 'en-fr'] }," : ''
          )

        await next.patchFile('next.config.js', curNextConfig)
        await next.call('start')
      })
      test.afterAll(async () => {
        await next.call('stop')
        await next.call('deleteFile', 'middleware.js')
      })

      /**
       * translate will iterate over the pathnames and generate the test cases
       * used in the following table test.
       *
       * @param pathname key for the pathname to iterate over
       * @param shouldPrefixPathname true if the url's should be prefixed with the basePath
       * @returns test cases
       */
      function translate(
        pathname: keyof typeof pathnames,
        shouldPrefixPathname: boolean = false
      ): { url: string; pathname: keyof typeof pathnames; asPath: string }[] {
        return pathnames[pathname].map((asPath) => ({
          // Prefix the request URL with the basePath if enabled.
          url: shouldPrefixPathname ? basePath + asPath : asPath,
          // The pathname is not prefixed with the basePath.
          pathname,
          // The asPath is not prefixed with the basePath.
          asPath,
        }))
      }

      // Always include the /404 tests, they'll run the same in development and
      // production environments.
      const urls = translate('/404')

      // Only include the /_error tests in production because in development we
      // have the error overlay.
      if (!isDev) {
        urls.push(...translate('/_error', options.basePath))
      }

      for (const { url, pathname, asPath } of urls) {
        test.describe(`for ${url}`, () => {
          test('should have the correct router parameters after it is ready', async ({
            browser,
          }) => {
            const query = url.split('?', 2)[1] ?? '<empty>'
            await openPage(browser, next, url)

            await waitForRouter(browser)
            await expect(browser.locator('#pathname')).toHaveText(pathname)
            await expect(browser.locator('#asPath')).toHaveText(asPath)
            await expect(browser.locator('#query')).toHaveText(query)
          })
        })
      }

      // It should not throw any errors when re-fetching the route info:
      // https://github.com/vercel/next.js/issues/44293
      test('should not throw any errors when re-fetching the route info', async ({ browser }) => {
        await openPage(browser, next, '/?test=1')
        await waitForRouter(browser)

        await browser.locator('#query').waitFor({ timeout: 5_000 })
        await expect(browser.locator('#query')).toHaveText('test=1', { timeout: 3_000 })
      })
    })
  }
})
