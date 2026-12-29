// Ported from test/e2e/app-dir/parallel-routes-and-interception-from-root/parallel-routes-and-interception-from-root.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'

test.describe('parallel-routes-and-interception-from-root', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/parallel-routes-and-interception-from-root/parallel-routes-and-interception-from-root.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should interpolate [locale] in "/[locale]/example/(...)[locale]/intercepted"', async ({
    browser,
  }) => {
    await openPage(browser, next, '/en/example')

    await expect(browser.locator('h1').first()).toHaveText('Example Page')
    await expect(browser.locator('p').first()).toHaveText('Locale: en')

    if (!isNextDeploy) {
      expect(await next.get<string>('cliOutput')).toContain('RootLayout rendered, locale: en')
    }

    // Referenced by commented out assertion below, see TODO message
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const cliOutputLength = (await next.get<string>('cliOutput')).length

    await browser.locator('a').first().click({ timeout: 5_000 })

    await expect(browser.locator('h2').first()).toHaveText('Page intercepted from root', {
      timeout: 3_000,
    })

    // Ensure that the locale is still correctly rendered in the root layout.
    await expect(browser.locator('p').first()).toHaveText('Locale: en')

    // ...and that the root layout was not rerendered.
    if (!isNextDeploy) {
      // FIXME: This assertion is temporarily disabled. Clicking the link should
      // not re-render the root layout. This is happening because the response
      // includes extra search params in the page segment that shouldn't be
      // there: "__PAGE__?{\"locale":\"en\"}" instead of "__PAGE__". On the
      // surface, it looks like the route params are accidentally being treated
      // as search params.
      //
      // This assertion used to pass despite the mismatch, because client was
      // more permissive about validating the tree when receiving a dynamic
      // response from the server. But now we intentionally compare all the
      // segments, including the search params.
      //
      // Regardless, we need to fix whatever's causing the params to be treated
      // as search params.
      //
      // Correct behavior:
      // expect((await next.get<string>('cliOutput')).slice(cliOutputLength)).not.toContain(
      //   'RootLayout rendered, locale: en'
      // )
    }
  })
})
