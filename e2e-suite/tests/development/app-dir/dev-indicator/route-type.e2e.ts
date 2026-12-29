// Ported from test/development/app-dir/dev-indicator/route-type.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { loadRepoHelper, overlayBrowser } from '../../../../support/overlay.ts'

const { waitForStaticIndicator } = await loadRepoHelper<
  typeof import('../../../../../test/lib/next-test-utils.ts')
>('test/lib/next-test-utils.ts')

test.describe('app dir dev indicator - route type', () => {
  const next = createNextApp({
    source: 'test/development/app-dir/dev-indicator/route-type.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should have route type as static by default for static page', async ({ browser }) => {
    await openPage(browser, next, '/')

    await waitForStaticIndicator(overlayBrowser(browser), 'Static')
  })

  test('should have route type as dynamic when changing to dynamic page', async ({ browser }) => {
    await openPage(browser, next, '/')
    const origContent = await next.call<string>('readFile', 'app/page.tsx')

    await next.patchFile('app/page.tsx', origContent.replace('// headers()', 'headers()'))

    try {
      await waitForStaticIndicator(overlayBrowser(browser), 'Dynamic')
    } finally {
      await next.patchFile('app/page.tsx', origContent)
    }
  })

  test('should have route type as dynamic when on load of dynamic page', async ({ browser }) => {
    const origContent = await next.call<string>('readFile', 'app/page.tsx')

    await next.patchFile('app/page.tsx', origContent.replace('// headers()', 'headers()'))

    await openPage(browser, next, '/')

    try {
      await waitForStaticIndicator(overlayBrowser(browser), 'Dynamic')
    } finally {
      await next.patchFile('app/page.tsx', origContent)
    }
  })

  test('should have route type as dynamic when using force-dynamic', async ({ browser }) => {
    await openPage(browser, next, '/force-dynamic')

    await browser.locator('#ready').first().waitFor({ timeout: 10_000 })

    await waitForStaticIndicator(overlayBrowser(browser), 'Dynamic')
  })
})
