// Ported from test/e2e/app-dir/parallel-routes-root-param-dynamic-child/parallel-routes-root-param-dynamic-child.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { isNextDev } from '../../../../support/next-app.ts'
import { retry } from '../../element-reads.util.ts'
import { readText, visible } from '../browser-steps.util.ts'
import {
  registerWithGenerateStaticParams,
  registerWithoutGenerateStaticParams,
  setupDynamicChildTests,
} from './dynamic-child.util.ts'

test.describe('parallel-routes-root-param-dynamic-child', () => {
  const context = setupDynamicChildTests(
    'test/e2e/app-dir/parallel-routes-root-param-dynamic-child/parallel-routes-root-param-dynamic-child.test.ts'
  )
  const { createBrowserActor } = context

  if (!isNextDev) {
    test.describe('Prefetching', () => {
      test('prefetches the 404 pages correctly', async ({ browser }) => {
        await createBrowserActor(browser, '/en', { waitForPrefetch: true })

        // If we got here without errors, the prefetch responses completed successfully
        // without problematic redirects (like 307). Those will throw because
        // it'll hit the net::ERR_TOO_MANY_REDIRECTS error.
      })
    })
  }

  test.describe('Base Routes', () => {
    test.each(['en', 'fr'])(
      'should render a 200 for /%s (in generateStaticParams)',
      async (locale, { browser }) => {
        await createBrowserActor(browser, `/${locale}`)

        await visible(browser, '#locale-page')
        await retry(async () => {
          expect(await readText(browser, '#locale-page')).toBe(`Locale: ${locale}`)
        })
      }
    )

    test('should render a 404 for /es (not in generateStaticParams)', async ({ browser }) => {
      await createBrowserActor(browser, '/es', { errorPage: true })

      expect(await readText(browser, '.next-error-h1')).toBe('404')
    })
  })

  if (!isNextDev) {
    registerWithoutGenerateStaticParams(context)
    registerWithGenerateStaticParams(context)
  }
})
