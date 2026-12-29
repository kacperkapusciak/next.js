// Ported from test/development/app-dir/edge-errors-hmr/index.test.ts
import { test } from '@e2e-dev/web'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { overlay } from '../../../../support/overlay.ts'

test.describe('develop - app-dir - edge errros hmr', () => {
  const next = createNextApp({ source: 'test/development/app-dir/edge-errors-hmr/index.test.ts' })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should recover from build errors when server component error', async ({ browser }) => {
    await openPage(browser, next, '/')
    await next.patchFile(
      'app/comp.server.js',
      (content) => content!.replace('{/* < */}', '<'),
      () => overlay(browser).waitForRedbox()
    )

    await overlay(browser).waitForNoRedbox()
  })

  test('should recover from build errors when client component error', async ({ browser }) => {
    await openPage(browser, next, '/')
    await next.patchFile(
      'app/comp.client.js',
      (content) => content!.replace('{/* < */}', '<'),
      () => overlay(browser).waitForRedbox()
    )

    await overlay(browser).waitForNoRedbox()
  })
})
