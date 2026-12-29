// Ported from test/development/app-dir/hmr-move-file/hmr-move-file.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { overlay } from '../../../../support/overlay.ts'

test.describe('HMR Move File', () => {
  const next = createNextApp({
    source: 'test/development/app-dir/hmr-move-file/hmr-move-file.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should work when moving a component to another directory', async ({ browser }) => {
    await openPage(browser, next, '/')
    await expect(browser.locator('#hello-world-button')).toHaveText('hello world')

    await next.call('renameFile', 'app/button.tsx', 'app/button2.tsx')
    await next.patchFile('app/page.tsx', (content) => content!.replace('./button', './button2'))

    await overlay(browser).waitForNoRedbox()

    await expect(browser.locator('#hello-world-button')).toHaveText('hello world')
  })
})
