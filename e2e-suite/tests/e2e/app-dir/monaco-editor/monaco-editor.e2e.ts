// Ported from test/e2e/app-dir/monaco-editor/monaco-editor.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('monaco-editor', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/monaco-editor/monaco-editor.test.ts',
    setup: {
      dependencies: {
        'monaco-editor': '^0.52.2',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // Recommended for tests that need a full browser
  test('should load monaco-editor', async ({ browser }) => {
    await openPage(browser, next, '/')
    await expect(browser.locator('h1').first()).toHaveText('Editor Page')
    const editor = browser.locator('.monaco-editor').first()
    await editor.waitFor({ timeout: 10_000 })
    await expect(editor).toHaveAttribute('role', 'code')
  })
})
