// Ported from test/development/app-dir/hmr-parallel-routes/hmr-parallel-routes.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { overlay } from '../../../../support/overlay.ts'

test.describe('hmr-parallel-routes', () => {
  const next = createNextApp({
    source: 'test/development/app-dir/hmr-parallel-routes/hmr-parallel-routes.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should update parallel routes via HMR', async ({ browser }) => {
    await openPage(browser, next, '/')
    await expect(browser.locator('#bar')).toHaveText('Bar Page')
    await expect(browser.locator('#foo')).toHaveText('Foo Page')

    await next.patchFile('app/@bar/page.tsx', (content) =>
      content!.replace('Bar Page', 'Bar Page Updated')
    )

    await overlay(browser).waitForNoRedbox()

    await expect(browser.locator('#bar')).toHaveText('Bar Page Updated')

    await next.patchFile('app/@foo/page.tsx', (content) =>
      content!.replace('Foo Page', 'Foo Page Updated')
    )

    await overlay(browser).waitForNoRedbox()

    await expect(browser.locator('#foo')).toHaveText('Foo Page Updated')
  })
})
