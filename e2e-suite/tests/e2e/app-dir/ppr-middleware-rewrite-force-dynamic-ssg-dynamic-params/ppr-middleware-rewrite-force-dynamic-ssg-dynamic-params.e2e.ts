// Ported from test/e2e/app-dir/ppr-middleware-rewrite-force-dynamic-ssg-dynamic-params/ppr-middleware-rewrite-force-dynamic-ssg-dynamic-params.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { loadRepoHelper } from '../../../../support/overlay.ts'

const { expectedParams: expected } = await loadRepoHelper<{
  expectedParams: { locale: string; rest: string[] }
}>('test/e2e/app-dir/ppr-middleware-rewrite-force-dynamic-ssg-dynamic-params/expected.ts')

// TODO(NAR-423): Migrate to Cache Components.
test.describe(
  'ppr-middleware-rewrite-force-dynamic-generate-static-params',
  { skip: forceGate('FIXME') },
  () => {
    const next = createNextApp({
      source:
        'test/e2e/app-dir/ppr-middleware-rewrite-force-dynamic-ssg-dynamic-params/ppr-middleware-rewrite-force-dynamic-ssg-dynamic-params.test.ts',
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    const expectedParams = JSON.stringify(expected)

    test('should have correct dynamic params', async ({ browser }) => {
      // should be rewritten with /en
      await openPage(browser, next, '/')
      await expect(browser.locator('a').first()).toHaveText('Go to /1/2')

      // navigate to /1/2
      await browser.locator('a').first().click()

      // should be rewritten with /en/1/2 with correct params
      await expect(browser.locator('p').first()).toHaveText(expectedParams)

      // reloading the page should have the same params
      await browser.reload()
      await expect(browser.locator('p').first()).toHaveText(expectedParams)
    })
  }
)
